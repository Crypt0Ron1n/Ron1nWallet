import { DEFAULT_GAS_RESERVE_MARGIN_BPS } from '../../config/swapContracts';

export type GasReserveParams = {
  /** Real eth_estimateGas result for the exact calldata being sent - never
   * a fixed constant, same discipline as EvmProvider's own gas estimation. */
  estimatedGas: bigint;
  /** Live eth_gasPrice (wei), never cached. */
  feePerGasWei: bigint;
  /** Configurable safety margin, in basis points. Defaults to the same
   * 20% margin already used for ERC-20 gas estimation elsewhere. */
  marginBps?: number;
};

/**
 * Native ETH swap support (docs/native-eth-swap-plan.md, S6). Computes how
 * much native ETH must stay untouched to cover the gas cost of the
 * transaction about to be sent, so a "MAX" send/swap never leaves the user
 * unable to pay for the transaction that spends it.
 *
 * reserve = estimatedGas x feePerGasWei x (1 + marginBps / 10000)
 */
export class GasReserveService {
  static calculateReserve({ estimatedGas, feePerGasWei, marginBps = DEFAULT_GAS_RESERVE_MARGIN_BPS }: GasReserveParams): bigint {
    if (estimatedGas <= 0n) {
      throw new Error('Gas reserve blocked: estimated gas must be positive.');
    }

    if (feePerGasWei <= 0n) {
      throw new Error('Gas reserve blocked: fee per gas must be positive.');
    }

    if (!Number.isInteger(marginBps) || marginBps < 0) {
      throw new Error('Gas reserve blocked: margin must be a non-negative integer (basis points).');
    }

    const base = estimatedGas * feePerGasWei;
    const margin = (base * BigInt(marginBps)) / 10000n;
    return base + margin;
  }

  /**
   * MAX = nativeBalance - reserve, floored at 0. Never negative, never
   * throws on an insufficient balance - a zero-balance or
   * reserve-exceeds-balance wallet simply has nothing sendable, which is a
   * normal (not exceptional) state for this calculation to report.
   */
  static calculateMaxSendable(nativeBalanceWei: bigint, reserveWei: bigint): bigint {
    if (nativeBalanceWei <= reserveWei) return 0n;
    return nativeBalanceWei - reserveWei;
  }
}
