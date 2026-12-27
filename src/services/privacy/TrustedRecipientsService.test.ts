import { beforeEach, describe, expect, it, vi } from 'vitest';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { TrustedRecipientsService } from './TrustedRecipientsService';

vi.mock('@react-native-async-storage/async-storage', () => {
  const values = new Map<string, string>();
  return { default: {
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => { values.set(key, value); },
    clear: async () => { values.clear(); },
  } };
});

vi.mock('expo-secure-store', () => {
  const values = new Map<string, string>();
  return {
    WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'WHEN_UNLOCKED_THIS_DEVICE_ONLY',
    getItemAsync: vi.fn(async (key: string) => values.get(key) ?? null),
    setItemAsync: vi.fn(async (key: string, value: string) => { values.set(key, value); }),
    deleteItemAsync: vi.fn(async (key: string) => { values.delete(key); }),
    __clear: () => values.clear(),
  };
});

vi.mock('expo-crypto', () => ({
  getRandomBytesAsync: vi.fn(async (byteCount: number) => {
    const bytes = new Uint8Array(byteCount);
    for (let i = 0; i < byteCount; i++) bytes[i] = Math.floor(Math.random() * 256);
    return bytes;
  }),
}));

const storageKey = '@ron1n/trusted-recipients/v1-encrypted';

describe('TrustedRecipientsService (synthetic fixtures only)', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    (SecureStore as any).__clear();
  });

  it('stores contacts encrypted, not as readable plaintext', async () => {
    await TrustedRecipientsService.add('EVM', '0x' + '1'.repeat(40), 'Test Exchange');
    const raw = await AsyncStorage.getItem(storageKey);
    expect(raw).toBeTruthy();
    expect(raw).not.toContain('Test Exchange');
    expect(raw).not.toContain('0x' + '1'.repeat(40));
  });

  it('lists a saved contact scoped to its network', async () => {
    await TrustedRecipientsService.add('EVM', '0x' + '1'.repeat(40), 'Alice');
    await TrustedRecipientsService.add('BITCOIN', 'bc1qxyz', 'Bob');

    expect(await TrustedRecipientsService.list('EVM')).toHaveLength(1);
    expect(await TrustedRecipientsService.list('BITCOIN')).toHaveLength(1);
    expect(await TrustedRecipientsService.list()).toHaveLength(2);
  });

  it('EVM address comparison is case-insensitive; other chains are exact', async () => {
    await TrustedRecipientsService.add('EVM', '0xABCDEF0000000000000000000000000000000012', 'Alice');
    expect(await TrustedRecipientsService.isTrusted('EVM', '0xabcdef0000000000000000000000000000000012')).toBe(true);

    await TrustedRecipientsService.add('BITCOIN', 'bc1qExactCase', 'Bob');
    expect(await TrustedRecipientsService.isTrusted('BITCOIN', 'bc1qexactcase')).toBe(false);
  });

  it('re-adding the same address updates the label instead of duplicating', async () => {
    const first = await TrustedRecipientsService.add('EVM', '0x' + '2'.repeat(40), 'Old Label');
    const second = await TrustedRecipientsService.add('EVM', '0x' + '2'.repeat(40), 'New Label');

    expect(second.id).toBe(first.id);
    expect(second.label).toBe('New Label');
    expect(await TrustedRecipientsService.list('EVM')).toHaveLength(1);
  });

  it('removes a contact by id', async () => {
    const entry = await TrustedRecipientsService.add('EVM', '0x' + '3'.repeat(40), 'Carol');
    await TrustedRecipientsService.remove(entry.id);
    expect(await TrustedRecipientsService.list('EVM')).toHaveLength(0);
  });

  it('fails closed on corrupted storage rather than silently returning an empty list', async () => {
    await AsyncStorage.setItem(storageKey, '{not valid json');
    await expect(TrustedRecipientsService.list()).rejects.toThrow();
  });
});
