import algosdk from 'algosdk';
import nacl from 'tweetnacl';
import { Buffer } from 'buffer';
import type { SigningEnvelope } from './types';

/** Offline only. Production authorization and derivation are separate gates. */
export class AlgorandOfflineSigner {
  static sign(envelope: SigningEnvelope, secretKey: Uint8Array): string {
    const { intent, draft, networkState } = envelope;
    if (intent.asset.chain !== 'ALGORAND' || draft.chain !== 'ALGORAND' ||
        draft.kind !== 'ALGORAND_PAYMENT' || intent.amountUnit !== 'NATIVE' ||
        intent.asset.decimals !== 6 || networkState.chain !== 'ALGORAND' ||
        networkState.status !== 'READY' || draft.signable !== false) throw new Error('Invalid Algorand envelope');
    const keypair = nacl.sign.keyPair.fromSecretKey(secretKey);
    const sender = algosdk.encodeAddress(keypair.publicKey);
    if (sender !== intent.from || draft.from !== sender || draft.to !== intent.to ||
        !algosdk.isValidAddress(intent.to) || draft.amount !== intent.amount ||
        draft.intentId !== intent.intentId || draft.accountId !== intent.accountId ||
        draft.network !== intent.asset.network || networkState.network !== draft.network ||
        intent.memo !== draft.memo) throw new Error('Algorand intent mismatch');
    if (intent.memo) throw new Error('Algorand note authorization not implemented');
    const match = /^(0|[1-9]\d*)(?:\.(\d{1,6}))?$/.exec(intent.amount);
    if (!match) throw new Error('Invalid Algorand amount');
    const amount = BigInt(match[1]) * 1000000n + BigInt((match[2] ?? '').padEnd(6, '0'));
    if (amount <= 0n || amount > 18446744073709551615n || draft.amountBaseUnits !== amount.toString()) throw new Error('Algorand amount mismatch');
    const { firstValidRound, lastValidRound, genesisHash, genesisId, feeBaseUnits } = networkState;
    if (firstValidRound === undefined || lastValidRound === undefined ||
        !Number.isSafeInteger(firstValidRound) || !Number.isSafeInteger(lastValidRound) ||
        firstValidRound < 1 || lastValidRound < firstValidRound || lastValidRound - firstValidRound > 1000 ||
        !genesisHash || !genesisId || !feeBaseUnits || !/^\d+$/.test(feeBaseUnits) ||
        BigInt(feeBaseUnits) < 1000n) throw new Error('Invalid Algorand network state');
    const hash = Buffer.from(genesisHash, 'base64');
    if (hash.length !== 32 || hash.toString('base64') !== genesisHash ||
        draft.payload.genesisHash !== genesisHash || draft.payload.genesisId !== genesisId ||
        draft.payload.firstRound !== firstValidRound || draft.payload.lastRound !== lastValidRound ||
        draft.payload.feeMicroAlgos !== feeBaseUnits || draft.payload.amountMicroAlgos !== amount.toString() ||
        draft.payload.sender !== sender || draft.payload.receiver !== intent.to) throw new Error('Algorand draft mismatch');
    const tx = algosdk.makePaymentTxnWithSuggestedParamsFromObject({
      sender, receiver: intent.to, amount,
      suggestedParams: { flatFee: true, fee: BigInt(feeBaseUnits), minFee: 1000n,
        firstValid: BigInt(firstValidRound), lastValid: BigInt(lastValidRound),
        genesisHash: new Uint8Array(hash), genesisID: genesisId }
    });
    const signed = tx.signTxn(secretKey);
    const decoded = algosdk.decodeSignedTransaction(signed);
    if (!decoded.sig || !nacl.sign.detached.verify(tx.bytesToSign(), decoded.sig, keypair.publicKey)) throw new Error('Algorand signature verification failed');
    return Buffer.from(signed).toString('base64');
  }
}
