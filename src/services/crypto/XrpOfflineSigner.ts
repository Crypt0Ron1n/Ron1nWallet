import { Wallet, decode, isValidClassicAddress, verifySignature } from 'xrpl';
import { Buffer } from 'buffer';
import type { SigningEnvelope } from './types';

/** Offline primitive only; no vault access or network submission. */
export class XrpOfflineSigner {
  static sign(envelope: SigningEnvelope, wallet: Wallet): string {
    const { intent, draft, networkState } = envelope;
    if (intent.asset.chain !== 'XRP' || draft.chain !== 'XRP' ||
        draft.kind !== 'XRP_PAYMENT' || intent.amountUnit !== 'NATIVE' ||
        intent.asset.decimals !== 6 || networkState.chain !== 'XRP' ||
        networkState.status !== 'READY' || draft.signable !== false) throw new Error('Invalid XRP envelope');
    if (wallet.classicAddress !== intent.from || draft.from !== intent.from ||
        !isValidClassicAddress(intent.to) || draft.to !== intent.to ||
        draft.amount !== intent.amount || draft.intentId !== intent.intentId ||
        draft.accountId !== intent.accountId || draft.network !== intent.asset.network ||
        networkState.network !== draft.network || intent.memo !== draft.memo) throw new Error('XRP intent mismatch');
    // Destination tags require a separately authorized field; never infer from memo.
    if (intent.metadata?.destinationTag !== undefined || draft.payload.DestinationTag !== undefined) throw new Error('Destination tag authorization not implemented');
    const match = /^(0|[1-9]\d*)(?:\.(\d{1,6}))?$/.exec(intent.amount);
    if (!match) throw new Error('Invalid XRP amount');
    const amount = BigInt(match[1]) * 1000000n + BigInt((match[2] ?? '').padEnd(6, '0'));
    if (amount <= 0n || amount > 100000000000000000n || draft.amountBaseUnits !== amount.toString()) throw new Error('XRP amount mismatch');
    const { sequence, ledgerIndex, baseFeeBaseUnits } = networkState;
    if (sequence === undefined || !Number.isSafeInteger(sequence) || sequence < 0 ||
        ledgerIndex === undefined || !Number.isSafeInteger(ledgerIndex) || ledgerIndex < 1 ||
        !baseFeeBaseUnits || !/^\d+$/.test(baseFeeBaseUnits) || BigInt(baseFeeBaseUnits) <= 0n) throw new Error('Invalid XRP network state');
    const payment = { TransactionType: 'Payment' as const, Account: intent.from,
      Destination: intent.to, Amount: amount.toString(), Fee: baseFeeBaseUnits,
      Sequence: sequence, LastLedgerSequence: ledgerIndex + 4,
      ...(intent.memo ? { Memos: [{ Memo: { MemoData: Buffer.from(intent.memo, 'utf8').toString('hex').toUpperCase() } }] } : {}) };
    for (const field of ['Account', 'Destination', 'Amount', 'Fee', 'Sequence', 'LastLedgerSequence'] as const) {
      if (draft.payload[field] !== payment[field]) throw new Error('XRP draft mismatch: ' + field);
    }
    const signed = wallet.sign(payment);
    if (!verifySignature(signed.tx_blob)) throw new Error('XRP signature verification failed');
    const decoded = decode(signed.tx_blob);
    if (decoded.Account !== payment.Account || decoded.Destination !== payment.Destination ||
        decoded.Amount !== payment.Amount || decoded.Fee !== payment.Fee ||
        decoded.Sequence !== payment.Sequence || decoded.LastLedgerSequence !== payment.LastLedgerSequence) throw new Error('XRP signed payment mismatch');
    return signed.tx_blob;
  }
}
