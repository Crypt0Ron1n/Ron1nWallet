import { describe, expect, it, vi } from 'vitest';
import { ConsolidatedBalanceService } from './ConsolidatedBalanceService';

const retiredIdentity = (overrides: Partial<Record<string, unknown>> = {}) => ({
  identityId: 'id-1',
  accountId: 'primary',
  chain: 'EVM',
  purpose: 'SPEND',
  index: 1,
  address: '0xretired',
  lifecycle: 'RETIRED',
  createdAt: new Date().toISOString(),
  ...overrides,
});

const activeIdentity = (overrides: Partial<Record<string, unknown>> = {}) => ({
  identityId: 'id-2',
  accountId: 'primary',
  chain: 'EVM',
  purpose: 'SPEND',
  index: 2,
  address: '0xactive',
  lifecycle: 'ACTIVE',
  createdAt: new Date().toISOString(),
  ...overrides,
});

vi.mock('../identity/IdentityRegistryService', () => ({
  IdentityRegistryService: {
    list: vi.fn(),
  },
}));

vi.mock('../providers/ProviderFactory', () => ({
  ProviderFactory: {
    getProvider: vi.fn(),
  },
}));

vi.mock('../WalletService', () => ({
  EVM_FAMILY_SYMBOLS: ['ETH', 'AVAX', 'CRO', 'BERA', 'BASE', 'POL', 'ARB'],
}));

import { IdentityRegistryService } from '../identity/IdentityRegistryService';
import { ProviderFactory } from '../providers/ProviderFactory';

describe('ConsolidatedBalanceService', () => {
  it('returns nothing when there are no retired identities', async () => {
    (IdentityRegistryService.list as any).mockResolvedValue([activeIdentity()]);
    const result = await ConsolidatedBalanceService.getRetiredEvmBalances('primary');
    expect(result.found).toEqual([]);
    expect(result.failures).toEqual([]);
    expect(ProviderFactory.getProvider).not.toHaveBeenCalled();
  });

  it('only checks retired identities, never the active one, across every EVM-family network', async () => {
    (IdentityRegistryService.list as any).mockResolvedValue([
      retiredIdentity(),
      activeIdentity(),
    ]);
    const getBalance = vi.fn().mockResolvedValue({ confirmed: '0' });
    (ProviderFactory.getProvider as any).mockReturnValue({ getBalance });

    await ConsolidatedBalanceService.getRetiredEvmBalances('primary');

    expect(getBalance).toHaveBeenCalledTimes(7);
    for (const call of getBalance.mock.calls) {
      expect(call[0]).toBe('0xretired');
    }
  });

  it('reports a nonzero balance found on a retired address', async () => {
    (IdentityRegistryService.list as any).mockResolvedValue([retiredIdentity()]);
    (ProviderFactory.getProvider as any).mockImplementation((symbol: string) => ({
      getBalance: vi.fn().mockResolvedValue({ confirmed: symbol === 'ARB' ? '1.5' : '0' }),
    }));

    const result = await ConsolidatedBalanceService.getRetiredEvmBalances('primary');

    expect(result.found).toEqual([
      { identityId: 'id-1', address: '0xretired', symbol: 'ARB', confirmed: '1.5' },
    ]);
    expect(result.failures).toEqual([]);
  });

  it('reports a provider failure as its own finding instead of treating it as zero', async () => {
    (IdentityRegistryService.list as any).mockResolvedValue([retiredIdentity()]);
    (ProviderFactory.getProvider as any).mockImplementation((symbol: string) => ({
      getBalance:
        symbol === 'BASE'
          ? vi.fn().mockRejectedValue(new Error('RPC unavailable'))
          : vi.fn().mockResolvedValue({ confirmed: '0' }),
    }));

    const result = await ConsolidatedBalanceService.getRetiredEvmBalances('primary');

    expect(result.found).toEqual([]);
    expect(result.failures).toEqual([
      { identityId: 'id-1', address: '0xretired', symbol: 'BASE', error: 'RPC unavailable' },
    ]);
  });
});
