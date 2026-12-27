import { IdentityRegistryService } from '../identity/IdentityRegistryService';
import { ProviderFactory } from '../providers/ProviderFactory';
import { EVM_FAMILY_SYMBOLS } from '../WalletService';

export type RetiredAddressBalance = {
  identityId: string;
  address: string;
  symbol: string;
  confirmed: string;
};

/**
 * Rotation only ever sweeps the ETH-mainnet balance of a retired EVM
 * identity - every other EVM-family network (AVAX/CRO/BERA/BASE/POL/ARB)
 * shares that same address but is never swept, since only ETH broadcast is
 * currently authorized. This service makes sure that leftover balance is
 * never silently lost from view: it checks every retired EVM identity's
 * address, on every EVM-family network, for a remaining balance.
 *
 * Read-only and manual - never called automatically on sync, never used to
 * authorize spending, and performs no derivation or signing of its own.
 * A provider failure for one (symbol, address) pair is reported as its own
 * finding rather than silently treated as zero, so a transient RPC error
 * can never be mistaken for "nothing here".
 */
export type RetiredBalanceCheckFailure = {
  identityId: string;
  address: string;
  symbol: string;
  error: string;
};

export type RetiredBalanceCheckResult = {
  found: RetiredAddressBalance[];
  failures: RetiredBalanceCheckFailure[];
};

export class ConsolidatedBalanceService {
  static async getRetiredEvmBalances(
    accountId: string
  ): Promise<RetiredBalanceCheckResult> {
    const identities = await IdentityRegistryService.list(accountId, 'EVM');
    const retired = identities.filter((identity) => identity.lifecycle === 'RETIRED');

    const found: RetiredAddressBalance[] = [];
    const failures: RetiredBalanceCheckFailure[] = [];

    for (const identity of retired) {
      for (const symbol of EVM_FAMILY_SYMBOLS) {
        try {
          const provider = ProviderFactory.getProvider(symbol);
          const balance = await provider.getBalance(identity.address);
          const confirmed = Number(balance.confirmed);

          if (Number.isFinite(confirmed) && confirmed > 0) {
            found.push({
              identityId: identity.identityId,
              address: identity.address,
              symbol,
              confirmed: balance.confirmed,
            });
          }
        } catch (error) {
          failures.push({
            identityId: identity.identityId,
            address: identity.address,
            symbol,
            error: error instanceof Error ? error.message : 'Balance check failed.',
          });
        }
      }
    }

    return { found, failures };
  }
}
