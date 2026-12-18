import { AccountId, Hbar, PrivateKey, TransactionId, TransferTransaction } from '@hashgraph/sdk';

export type HederaOfflinePayment = {
  sender: string;
  recipient: string;
  tinybars: bigint;
  maxFeeTinybars: bigint;
  transactionId: string;
  nodeAccountIds: readonly string[];
};

/** Offline preparation only. Account/key association must be independently verified.
 * No client, network lookup, submission or vault access is performed here.
 */
export class HederaOfflineSigner {
  static async sign(payment: HederaOfflinePayment, key: PrivateKey): Promise<Uint8Array> {
    const { sender, recipient, tinybars, maxFeeTinybars, transactionId, nodeAccountIds } = payment;
    if (!/^\d+\.\d+\.\d+$/.test(sender) || !/^\d+\.\d+\.\d+$/.test(recipient) ||
        sender === recipient || tinybars <= 0n || tinybars > 9223372036854775807n ||
        maxFeeTinybars <= 0n || maxFeeTinybars > 9223372036854775807n ||
        nodeAccountIds.length === 0 || nodeAccountIds.some(id => !/^\d+\.\d+\.\d+$/.test(id))) {
      throw new Error('Invalid Hedera payment');
    }
    const id = TransactionId.fromString(transactionId);
    if (id.accountId?.toString() !== sender) throw new Error('Hedera payer mismatch');
    const tx = new TransferTransaction()
      .setTransactionId(id)
      .setNodeAccountIds(nodeAccountIds.map(value => AccountId.fromString(value)))
      .setMaxTransactionFee(Hbar.fromTinybars(maxFeeTinybars.toString()))
      .addHbarTransfer(AccountId.fromString(sender), Hbar.fromTinybars((-tinybars).toString()))
      .addHbarTransfer(AccountId.fromString(recipient), Hbar.fromTinybars(tinybars.toString()))
      .freeze();
    await tx.sign(key);
    return tx.toBytes();
  }
}
