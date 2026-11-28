import { getTokenMetadata } from '../../config/tokenMetadata';
import { EvmProvider } from '../providers/EvmProvider';
import { ProviderFactory } from '../providers/ProviderFactory';
import { AssetAmountService } from '../assets/AssetAmountService';
import type { Ron1nBalance } from '../balances/types';

/**
 * Native ETH swap support (docs/native-eth-swap-plan.md, S9). Reads the
 * WETH ERC-20 balance via its own balanceOf() call - deliberately
 * SEPARATE from native ETH's eth_getBalance (BalanceService/EvmProvider.getBalance),
 * so the two can never collapse into one double-counted figure. Callers
 * (the portfolio total, the asset list) are responsible for treating the
 * two results as two independent line items, summed once each.
 */
export class WethBalanceService {
  static async getWethBalance(address: string): Promise<Ron1nBalance> {
    const metadata = getTokenMetadata('WETH');

    if (!metadata) {
      throw new Error('WETH balance blocked: no trusted token metadata is registered for WETH.');
    }

    const provider = ProviderFactory.getProvider('WETH');

    if (!(provider instanceof EvmProvider)) {
      throw new Error('WETH balance blocked: no EVM provider is configured.');
    }

    const raw = await provider.getErc20TokenBalance(metadata.tokenContract, address);
    const confirmed = AssetAmountService.baseUnitsToDecimal(raw, metadata.decimals);

    return {
      symbol: 'WETH',
      address,
      confirmed,
      status: raw > 0n ? 'ACTIVE' : 'EMPTY',
      updatedAt: new Date().toISOString(),
    };
  }

  /** True only when the address holds a strictly positive WETH balance -
   * the single gate that decides whether WETH is surfaced anywhere in the
   * UI at all (asset list row, portfolio total line), per the plan's
   * "WETH is internal and shown only when nonzero" requirement. */
  static async hasNonzeroWethBalance(address: string): Promise<boolean> {
    try {
      const balance = await this.getWethBalance(address);
      return Number(balance.confirmed) > 0;
    } catch {
      // Fails closed toward "not shown" rather than surfacing an error for
      // what is, for the overwhelming majority of users, an expected-empty
      // balance check.
      return false;
    }
  }
}
