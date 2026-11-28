/**
 * Native ETH swap support (docs/native-eth-swap-plan.md, S7). Converts a
 * live quote + a chosen slippage tolerance into the enforced minimum
 * output - the one value that ends up in the plan
 * (NativeEthSwapIntent.amountOutMinimum) and, from there, in the actual
 * on-chain calldata. Nothing downstream re-derives this differently; it's
 * computed once, here, from the real quote.
 */
export class SlippageService {
  static calculateAmountOutMinimum(quotedAmountOutBaseUnits: bigint, slippageBps: number): bigint {
    if (quotedAmountOutBaseUnits <= 0n) {
      throw new Error('Slippage calculation blocked: quoted output must be positive.');
    }

    if (!Number.isInteger(slippageBps) || slippageBps < 0) {
      throw new Error('Slippage calculation blocked: slippage must be a non-negative integer (basis points).');
    }

    if (slippageBps >= 10000) {
      throw new Error('Slippage calculation blocked: slippage must be less than 100%.');
    }

    const minimum = (quotedAmountOutBaseUnits * BigInt(10000 - slippageBps)) / 10000n;

    if (minimum <= 0n) {
      throw new Error('Slippage calculation blocked: resulting minimum output is not positive.');
    }

    return minimum;
  }
}
