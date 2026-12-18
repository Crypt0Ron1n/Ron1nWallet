export type FundingInput = {
  assetBalance: bigint;
  feeBalance: bigint;
  amount: bigint;
  fee: bigint;
  assetReserve: bigint;
  feeReserve: bigint;
  sameFeeAsset: boolean;
};

/** Pure arithmetic only. Balances, reserves and fees must come from verified chain state. */
export class OfflineFundingValidationService {
  static evaluate(input: FundingInput) {
    const { assetBalance, feeBalance, amount, fee, assetReserve, feeReserve, sameFeeAsset } = input;
    if ([assetBalance, feeBalance, amount, fee, assetReserve, feeReserve].some(v => typeof v !== 'bigint' || v < 0n)) {
      throw new Error('Invalid funding quantities');
    }
    if (sameFeeAsset && (assetBalance !== feeBalance || assetReserve !== feeReserve)) {
      throw new Error('Inconsistent native funding state');
    }
    const feeAvailable = feeBalance > feeReserve ? feeBalance - feeReserve : 0n;
    const assetAvailable = assetBalance > assetReserve ? assetBalance - assetReserve : 0n;
    const feeFunded = feeAvailable >= fee;
    const maxSend = !feeFunded ? 0n : sameFeeAsset ? assetAvailable - fee : assetAvailable;
    return { feeFunded, maxSend, funded: feeFunded && amount > 0n && amount <= maxSend };
  }
}
