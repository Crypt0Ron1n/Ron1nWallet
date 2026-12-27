import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Ron1nBalance } from './balances/types';

export type CachedPortfolio = {
  balances: Record<string, Ron1nBalance>;
  usdPrices: Record<string, number>;
  cachedAt: string;
};

const PORTFOLIO_CACHE_KEY = 'ron1n_portfolio_cache_v1';

/**
 * Display-only cache of the last successfully synced balances and prices.
 * Lets the wallet show something other than a blank screen before the
 * first live sync of a session completes. Never consulted by Send,
 * swap, or any funding-validation path - those always read live balances -
 * and never stores private keys, recovery phrases, or anything beyond
 * public balance/price figures already visible on-chain.
 */
export class PortfolioCacheService {
  static async save(
    balances: Record<string, Ron1nBalance>,
    usdPrices: Record<string, number>
  ): Promise<void> {
    const payload: CachedPortfolio = {
      balances,
      usdPrices,
      cachedAt: new Date().toISOString(),
    };
    await AsyncStorage.setItem(PORTFOLIO_CACHE_KEY, JSON.stringify(payload));
  }

  static async load(): Promise<CachedPortfolio | null> {
    try {
      const raw = await AsyncStorage.getItem(PORTFOLIO_CACHE_KEY);
      if (!raw) return null;

      const parsed = JSON.parse(raw);
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        typeof parsed.cachedAt !== 'string' ||
        typeof parsed.balances !== 'object' ||
        typeof parsed.usdPrices !== 'object'
      ) {
        return null;
      }

      return parsed as CachedPortfolio;
    } catch (error) {
      console.warn('Failed to read portfolio cache:', error);
      return null;
    }
  }

  static async clear(): Promise<void> {
    await AsyncStorage.removeItem(PORTFOLIO_CACHE_KEY);
  }
}
