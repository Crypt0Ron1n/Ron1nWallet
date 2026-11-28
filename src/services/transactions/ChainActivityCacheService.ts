import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ron1nTransaction } from './types';

export type CachedChainActivity = {
  symbol: string;
  transactions: Ron1nTransaction[];
  syncedAt: string;
  status: 'OK' | 'FAILED';
  error?: string;
  archived?: boolean;
};

const CHAIN_ACTIVITY_CACHE_KEY = 'ron1n_chain_activity_cache_v1';

export class ChainActivityCacheService {
  static async saveCache(
    records: Record<string, CachedChainActivity>
  ): Promise<void> {
    await AsyncStorage.setItem(
      CHAIN_ACTIVITY_CACHE_KEY,
      JSON.stringify(records)
    );
  }

  static async mergeCache(
    records: Record<string, CachedChainActivity>
  ): Promise<void> {
    // getAllRaw (not getCache) so archived symbols not part of this sync
    // aren't silently dropped from storage.
    const current = await this.getAllRaw();

    await this.saveCache({
      ...current,
      ...records,
    });
  }

  static async getCache(): Promise<Record<string, CachedChainActivity>> {
    const all = await this.getAllRaw();
    return Object.fromEntries(Object.entries(all).filter(([, v]) => !v.archived));
  }

  static async getArchivedCache(): Promise<Record<string, CachedChainActivity>> {
    const all = await this.getAllRaw();
    return Object.fromEntries(Object.entries(all).filter(([, v]) => v.archived));
  }

  private static async getAllRaw(): Promise<Record<string, CachedChainActivity>> {
    try {
      const raw = await AsyncStorage.getItem(CHAIN_ACTIVITY_CACHE_KEY);

      if (!raw) {
        return {};
      }

      const parsed = JSON.parse(raw);

      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return {};
      }

      return parsed;
    } catch (error) {
      console.warn('Failed to read chain activity cache:', error);
      return {};
    }
  }

  // Used by ActivityScreen's own "archive" action - see ActivityService's
  // archiveAll() for why Settings' deliberate wipe flows keep using
  // clearCache() below instead of this.
  static async archiveAll(): Promise<void> {
    const all = await this.getAllRaw();
    const next = Object.fromEntries(
      Object.entries(all).map(([symbol, record]) => [symbol, { ...record, archived: true }])
    );
    await this.saveCache(next);
  }

  static async unarchive(symbol: string): Promise<void> {
    const all = await this.getAllRaw();
    if (!all[symbol]) return;
    await this.saveCache({ ...all, [symbol]: { ...all[symbol], archived: false } });
  }

  static async clearCache(): Promise<void> {
    await AsyncStorage.removeItem(CHAIN_ACTIVITY_CACHE_KEY);
  }
}