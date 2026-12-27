import { beforeEach, describe, expect, it, vi } from 'vitest';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PortfolioCacheService } from './PortfolioCacheService';

vi.mock('@react-native-async-storage/async-storage', () => {
  const values = new Map<string, string>();
  return {
    default: {
      getItem: async (key: string) => values.get(key) ?? null,
      setItem: async (key: string, value: string) => { values.set(key, value); },
      removeItem: async (key: string) => { values.delete(key); },
      clear: async () => { values.clear(); },
    },
  };
});

describe('PortfolioCacheService', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('returns null when nothing has been cached yet', async () => {
    expect(await PortfolioCacheService.load()).toBeNull();
  });

  it('round-trips balances and prices with a cachedAt timestamp', async () => {
    const balances = {
      BTC: { symbol: 'BTC', address: 'bc1q...', confirmed: '0.5', status: 'ACTIVE' as const, updatedAt: '2026-01-01' },
    };
    await PortfolioCacheService.save(balances, { BTC: 65000 });

    const loaded = await PortfolioCacheService.load();
    expect(loaded?.balances).toEqual(balances);
    expect(loaded?.usdPrices).toEqual({ BTC: 65000 });
    expect(typeof loaded?.cachedAt).toBe('string');
  });

  it('clears the cache', async () => {
    await PortfolioCacheService.save({}, {});
    await PortfolioCacheService.clear();
    expect(await PortfolioCacheService.load()).toBeNull();
  });

  it('ignores corrupted cache contents rather than throwing', async () => {
    await AsyncStorage.setItem('ron1n_portfolio_cache_v1', '{not valid json');
    expect(await PortfolioCacheService.load()).toBeNull();
  });
});
