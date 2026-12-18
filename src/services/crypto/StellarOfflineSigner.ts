import { Account, Asset, Keypair, Memo, Operation, TransactionBuilder } from '@stellar/stellar-base';
import type { SigningEnvelope } from './types';

/** Offline only; caller must enforce authorization and verified derivation. */
export class StellarOfflineSigner {
  static sign(envelope: SigningEnvelope, keypair: Keypair, expiresAt: number): string {
    const { intent, draft, networkState } = envelope;
    if (intent.asset.chain !== 'STELLAR' || draft.chain !== 'STELLAR' ||
        draft.kind !== 'STELLAR_PAYMENT' || intent.amountUnit !== 'NATIVE' ||
        intent.asset.decimals !== 7 || networkState.chain !== 'STELLAR' ||
        networkState.status !== 'READY' || draft.signable !== false) throw new Error('Invalid Stellar envelope');
    if (keypair.publicKey() !== intent.from || draft.from !== intent.from ||
        draft.to !== intent.to || draft.amount !== intent.amount ||
        draft.intentId !== intent.intentId || draft.accountId !== intent.accountId ||
        draft.network !== intent.asset.network || networkState.network !== draft.network) throw new Error('Stellar intent mismatch');
    const match = /^(0|[1-9]\d*)(?:\.(\d{1,7}))?$/.exec(intent.amount);
    if (!match) throw new Error('Invalid Stellar amount');
    const units = BigInt(match[1]) * 10000000n + BigInt((match[2] ?? '').padEnd(7, '0'));
    if (units <= 0n || units > 9223372036854775807n || draft.amountBaseUnits !== units.toString()) throw new Error('Stellar amount mismatch');
    const { sequence, baseFeeBaseUnits, networkPassphrase } = networkState;
    if (sequence === undefined || !Number.isSafeInteger(sequence) || sequence < 0 ||
        draft.payload.sequence !== sequence || !baseFeeBaseUnits || !/^\d+$/.test(baseFeeBaseUnits) ||
        BigInt(baseFeeBaseUnits) <= 0n || draft.payload.feeBaseUnits !== baseFeeBaseUnits ||
        !networkPassphrase || draft.payload.networkPassphrase !== networkPassphrase) throw new Error('Invalid Stellar network state');
    if (!Number.isSafeInteger(expiresAt) || expiresAt <= Math.floor(Date.now()/1000) ||
        expiresAt > Math.floor(Date.now()/1000) + 300) throw new Error('Invalid Stellar expiry');
    if (intent.memo !== draft.memo) throw new Error('Stellar memo mismatch');
    const builder = new TransactionBuilder(new Account(intent.from, String(sequence)), {
      fee: baseFeeBaseUnits, networkPassphrase, timebounds: { minTime: 0, maxTime: expiresAt }
    }).addOperation(Operation.payment({ destination: intent.to, asset: Asset.native(), amount: intent.amount }));
    if (intent.memo) builder.addMemo(Memo.text(intent.memo));
    const tx = builder.build();
    tx.sign(keypair);
    if (!tx.signatures.length || !keypair.verify(tx.hash(), tx.signatures[0].signature())) throw new Error('Stellar signature verification failed');
    return tx.toXDR();
  }
}
