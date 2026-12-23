import { beforeEach, describe, expect, it, vi } from 'vitest';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { IdentityRegistryService } from './IdentityRegistryService';

vi.mock('@react-native-async-storage/async-storage', () => {
  const values = new Map<string, string>();
  return { default: {
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => { values.set(key, value); },
    clear: async () => { values.clear(); },
  } };
});

const key = '@ron1n/identity-registry/v1';
const record = (index: number) => ({
  accountId: 'fixture', chain: 'EVM' as const, purpose: 'INGRESS' as const,
  index, address: '0x' + index.toString(16).padStart(40, '0'),
});

describe('IdentityRegistryService', () => {
  beforeEach(async () => { await AsyncStorage.clear(); });
  it('preserves all concurrent reservations', async () => {
    await Promise.all(Array.from({ length: 20 }, (_, i) =>
      IdentityRegistryService.reserve(record(i))));
    expect(await IdentityRegistryService.list('fixture')).toHaveLength(20);
  });
  it('deduplicates concurrent identical reservations', async () => {
    const results = await Promise.all(Array.from({ length: 10 }, () =>
      IdentityRegistryService.reserve(record(1))));
    expect(new Set(results.map(r => r.identityId)).size).toBe(1);
    expect(await IdentityRegistryService.list('fixture')).toHaveLength(1);
  });
  it.each(['{broken', '{}', '[null]'])('preserves unreadable storage: %s', async raw => {
    await AsyncStorage.setItem(key, raw);
    await expect(IdentityRegistryService.reserve(record(1))).rejects.toThrow();
    expect(await AsyncStorage.getItem(key)).toBe(raw);
  });
  it('continues processing after a failed mutation once storage is repaired', async () => {
    await AsyncStorage.setItem(key, '{broken');
    await expect(IdentityRegistryService.reserve(record(1))).rejects.toThrow();
    await AsyncStorage.setItem(key, '[]');
    await expect(IdentityRegistryService.reserve(record(1))).resolves.toMatchObject({ index: 1 });
  });
  it('retains historical addresses after retirement', async () => {
    const entry = await IdentityRegistryService.reserve(record(1));
    await IdentityRegistryService.activate(entry.identityId);
    await IdentityRegistryService.retire(entry.identityId);
    expect(await IdentityRegistryService.list('fixture')).toEqual([
      expect.objectContaining({ address: entry.address, lifecycle: 'RETIRED' }),
    ]);
  });
});
