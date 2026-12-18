import { Buffer } from 'buffer';
import { Keypair, PublicKey, SystemProgram, Transaction } from '@solana/web3.js';
import nacl from 'tweetnacl';
import type { SigningEnvelope } from './types';

/**
 * Offline signing primitive. Not wired to vault or broadcast.
 * Caller must enforce authorization and verified derivation before integration.
 */
export class SolanaOfflineSigner {
  static sign(envelope: SigningEnvelope, keypair: Keypair): string {
    const { intent, draft, networkState } = envelope;
    if (intent.asset.chain !== 'SOLANA' || draft.chain !== 'SOLANA' ||
        draft.kind !== 'SOLANA_TRANSFER' || intent.amountUnit !== 'NATIVE' ||
        networkState.chain !== 'SOLANA' || networkState.status !== 'READY' ||
        draft.signable !== false || intent.asset.decimals !== 9) {
      throw new Error('Solana signing: invalid envelope');
    }
    const source = keypair.publicKey.toBase58();
    if (source !== intent.from || source !== draft.from || intent.to !== draft.to ||
        intent.amount !== draft.amount || intent.intentId !== draft.intentId ||
        intent.accountId !== draft.accountId || intent.asset.network !== draft.network ||
        networkState.network !== draft.network) {
      throw new Error('Solana signing: intent mismatch');
    }
    const match = /^(0|[1-9]\d*)(?:\.(\d{1,9}))?$/.exec(intent.amount);
    if (!match) throw new Error('Solana signing: invalid amount');
    const amount = BigInt(match[1]) * 1000000000n + BigInt((match[2] ?? '').padEnd(9, '0'));
    if (amount <= 0n || amount > BigInt(Number.MAX_SAFE_INTEGER) ||
        draft.amountBaseUnits !== amount.toString()) throw new Error('Solana signing: amount mismatch');
    const blockhash = networkState.latestBlockhash;
    if (!blockhash || draft.payload.recentBlockhash !== blockhash ||
        !Number.isSafeInteger(networkState.lastValidBlockHeight) ||
        draft.payload.lastValidBlockHeight !== networkState.lastValidBlockHeight) {
      throw new Error('Solana signing: blockhash mismatch');
    }
    const transaction = new Transaction({ recentBlockhash: blockhash, feePayer: keypair.publicKey });
    transaction.add(SystemProgram.transfer({ fromPubkey: keypair.publicKey,
      toPubkey: new PublicKey(intent.to), lamports: Number(amount) }));
    const message = transaction.serializeMessage();
    if (Buffer.from(message).toString('base64') !== draft.payload.compiledMessageBase64) {
      throw new Error('Solana signing: serialized message mismatch');
    }
    transaction.sign(keypair);
    if (!transaction.signature || !nacl.sign.detached.verify(message, transaction.signature, keypair.publicKey.toBytes())) {
      throw new Error('Solana signing: signature verification failed');
    }
    return Buffer.from(transaction.serialize({ requireAllSignatures: true, verifySignatures: true })).toString('base64');
  }
}
