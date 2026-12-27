import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { Buffer } from 'buffer';
import type { SupportedChain } from '../crypto/types';

/**
 * Encrypted local trusted-recipient contacts, scoped per network so a
 * label saved for one chain never leaks into recipient-similarity checks
 * on an unrelated chain. Same encryption approach as the identity registry
 * (XChaCha20-Poly1305, SecureStore-protected random key, versioned
 * envelope) but with its own independent key - a compromise of one
 * registry's key does not expose the other.
 */
export type TrustedRecipient = {
  id: string;
  chain: SupportedChain;
  address: string;
  label: string;
  createdAt: string;
};

const STORAGE_KEY = '@ron1n/trusted-recipients/v1-encrypted';
const KEY_SECURESTORE_KEY = 'ron1n_trusted_recipients_key_v1';
const STORAGE_FORMAT_VERSION = 1;

type EncryptedEnvelope = { v: number; nonce: string; ciphertext: string };

function bytesToBase64(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64');
}

function base64ToBytes(value: string): Uint8Array {
  return new Uint8Array(Buffer.from(value, 'base64'));
}

let cachedKey: Uint8Array | null = null;

async function getOrCreateEncryptionKey(): Promise<Uint8Array> {
  if (cachedKey) return cachedKey;

  const existing = await SecureStore.getItemAsync(KEY_SECURESTORE_KEY);
  if (existing) {
    cachedKey = base64ToBytes(existing);
    return cachedKey;
  }

  const key = await Crypto.getRandomBytesAsync(32);
  await SecureStore.setItemAsync(KEY_SECURESTORE_KEY, bytesToBase64(key), {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
  cachedKey = key;
  return key;
}

function validateRecords(parsed: unknown): TrustedRecipient[] {
  if (!Array.isArray(parsed)) throw new Error('Invalid trusted recipients registry');

  const validated = parsed.filter((value): value is TrustedRecipient => {
    if (!value || typeof value !== 'object') return false;
    const record = value as TrustedRecipient;
    return (
      typeof record.id === 'string' &&
      typeof record.chain === 'string' &&
      typeof record.address === 'string' &&
      typeof record.label === 'string' &&
      typeof record.createdAt === 'string'
    );
  });

  if (validated.length !== parsed.length) throw new Error('Invalid trusted recipient record');
  return validated;
}

async function readAll(): Promise<TrustedRecipient[]> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) return [];

  let envelope: EncryptedEnvelope;
  try {
    envelope = JSON.parse(raw);
  } catch {
    throw new Error('Trusted recipients registry unreadable; existing data preserved');
  }

  if (
    !envelope ||
    envelope.v !== STORAGE_FORMAT_VERSION ||
    typeof envelope.nonce !== 'string' ||
    typeof envelope.ciphertext !== 'string'
  ) {
    throw new Error('Trusted recipients registry unreadable; existing data preserved');
  }

  const key = await getOrCreateEncryptionKey();
  let plaintextBytes: Uint8Array;
  try {
    plaintextBytes = xchacha20poly1305(key, base64ToBytes(envelope.nonce)).decrypt(
      base64ToBytes(envelope.ciphertext)
    );
  } catch {
    throw new Error('Trusted recipients registry unreadable; existing data preserved');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(plaintextBytes));
  } catch {
    throw new Error('Trusted recipients registry unreadable; existing data preserved');
  }

  return validateRecords(parsed);
}

async function writeAll(records: TrustedRecipient[]): Promise<void> {
  const key = await getOrCreateEncryptionKey();
  const nonce = await Crypto.getRandomBytesAsync(24);
  const plaintext = new TextEncoder().encode(JSON.stringify(records));
  const ciphertext = xchacha20poly1305(key, nonce).encrypt(plaintext);

  const envelope: EncryptedEnvelope = {
    v: STORAGE_FORMAT_VERSION,
    nonce: bytesToBase64(nonce),
    ciphertext: bytesToBase64(ciphertext),
  };
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(envelope));
}

function sameAddress(chain: SupportedChain, a: string, b: string): boolean {
  return chain === 'EVM' ? a.toLowerCase() === b.toLowerCase() : a === b;
}

let mutationTail: Promise<unknown> = Promise.resolve();
function mutate<T>(operation: () => Promise<T>): Promise<T> {
  const result = mutationTail.then(operation);
  mutationTail = result.then(() => undefined, () => undefined);
  return result;
}

export class TrustedRecipientsService {
  static async add(
    chain: SupportedChain,
    address: string,
    label: string
  ): Promise<TrustedRecipient> {
    return mutate(async () => {
      const records = await readAll();

      const existing = records.find(
        (record) => record.chain === chain && sameAddress(chain, record.address, address)
      );

      if (existing) {
        if (existing.label === label.trim()) return existing;
        const updated: TrustedRecipient = { ...existing, label: label.trim() };
        await writeAll(records.map((r) => (r.id === existing.id ? updated : r)));
        return updated;
      }

      const record: TrustedRecipient = {
        id: `trusted-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
        chain,
        address,
        label: label.trim(),
        createdAt: new Date().toISOString(),
      };

      await writeAll([record, ...records]);
      return record;
    });
  }

  static async remove(id: string): Promise<void> {
    return mutate(async () => {
      const records = await readAll();
      await writeAll(records.filter((record) => record.id !== id));
    });
  }

  static async list(chain?: SupportedChain): Promise<TrustedRecipient[]> {
    const records = await readAll();
    return chain ? records.filter((record) => record.chain === chain) : records;
  }

  static async isTrusted(chain: SupportedChain, address: string): Promise<boolean> {
    const records = await readAll();
    return records.some(
      (record) => record.chain === chain && sameAddress(chain, record.address, address)
    );
  }
}
