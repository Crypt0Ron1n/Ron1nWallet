import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { Buffer } from 'buffer';
import type { SupportedChain } from '../crypto/types';

export type IdentityPurpose = 'INGRESS' | 'VAULT' | 'SPEND' | 'RECOVERY';

export type IdentityLifecycle =
  | 'RESERVED'
  | 'ACTIVE'
  | 'USED'
  | 'RETIRED'
  | 'FAILED'
  | 'ABANDONED';

export type ShogunIdentityRecord = {
  identityId: string;
  accountId: string;
  chain: SupportedChain;
  purpose: IdentityPurpose;
  index: number;
  address: string;
  lifecycle: IdentityLifecycle;
  createdAt: string;
  activatedAt?: string;
  retiredAt?: string;
  exposureLevel?: 'FRESH' | 'LOW' | 'ELEVATED' | 'UNKNOWN';
  /**
   * Optional reference to another identity this one relates to - e.g. a
   * VAULT (holding) identity reserved to protect assets originally received
   * at a specific INGRESS identity. Purely descriptive local metadata; it
   * does not imply any on-chain relationship beyond what each address's own
   * transaction history actually shows.
   */
  linkedIdentityId?: string;
  /**
   * Private, user-chosen label for this specific address (e.g. "Exchange
   * deposit"). Encrypted at rest along with the rest of the record - never
   * published anywhere, never sent to any provider, purely local metadata
   * for the owner's own reference.
   */
  label?: string;
};

// Legacy plaintext storage (pre-encryption). Never written to again, and
// never deleted here - it stays as the recoverable source of truth until
// migration has been verified (decrypt-and-compare), tracked by
// MIGRATION_STATUS_KEY below. Deleting it is a deliberate separate step for
// later, not something this service does automatically.
const LEGACY_PLAINTEXT_KEY = '@ron1n/identity-registry/v1';

// Encrypted storage (versioned envelope - see EncryptedEnvelope).
const ENCRYPTED_KEY = '@ron1n/identity-registry/v2-encrypted';
const MIGRATION_STATUS_KEY = '@ron1n/identity-registry/migration-status';

// Independent of the wallet mnemonic/vault key and of any wallet address -
// this is its own randomly generated symmetric key, device-protected via
// SecureStore, used only to encrypt this registry's own metadata.
const REGISTRY_KEY_SECURESTORE_KEY = 'ron1n_identity_registry_key_v1';

const STORAGE_FORMAT_VERSION = 2;

type EncryptedEnvelope = {
  v: number;
  /** base64, 24 random bytes - fresh per write, safe with XChaCha20-Poly1305. */
  nonce: string;
  /** base64 ciphertext, includes the Poly1305 authentication tag. */
  ciphertext: string;
};

const KNOWN_LIFECYCLES: ReadonlySet<IdentityLifecycle> = new Set([
  'RESERVED',
  'ACTIVE',
  'USED',
  'RETIRED',
  'FAILED',
  'ABANDONED',
]);

const KNOWN_PURPOSES: ReadonlySet<IdentityPurpose> = new Set([
  'INGRESS',
  'VAULT',
  'SPEND',
  'RECOVERY',
]);

/**
 * Terminal states (RETIRED/FAILED/ABANDONED) have no further allowed
 * transitions - once an identity leaves active use, its record is kept
 * forever as history, never mutated again.
 */
const ALLOWED_TRANSITIONS: Record<IdentityLifecycle, ReadonlySet<IdentityLifecycle>> = {
  RESERVED: new Set(['ACTIVE', 'ABANDONED', 'FAILED']),
  ACTIVE: new Set(['USED', 'RETIRED', 'FAILED']),
  USED: new Set(['RETIRED']),
  RETIRED: new Set([]),
  FAILED: new Set([]),
  ABANDONED: new Set([]),
};

function bytesToBase64(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64');
}

function base64ToBytes(value: string): Uint8Array {
  return new Uint8Array(Buffer.from(value, 'base64'));
}

let cachedKey: Uint8Array | null = null;

async function getOrCreateEncryptionKey(): Promise<Uint8Array> {
  if (cachedKey) return cachedKey;

  const existing = await SecureStore.getItemAsync(REGISTRY_KEY_SECURESTORE_KEY);
  if (existing) {
    cachedKey = base64ToBytes(existing);
    return cachedKey;
  }

  const key = await Crypto.getRandomBytesAsync(32);
  await SecureStore.setItemAsync(REGISTRY_KEY_SECURESTORE_KEY, bytesToBase64(key), {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
  cachedKey = key;
  return key;
}

function validateRecords(parsed: unknown): ShogunIdentityRecord[] {
  if (!Array.isArray(parsed)) throw new Error('Invalid identity registry');

  const validated = parsed.filter((value): value is ShogunIdentityRecord => {
    if (!value || typeof value !== 'object') return false;
    const record = value as ShogunIdentityRecord;
    return (
      typeof record.identityId === 'string' &&
      typeof record.accountId === 'string' &&
      typeof record.chain === 'string' &&
      typeof record.purpose === 'string' &&
      KNOWN_PURPOSES.has(record.purpose) &&
      typeof record.address === 'string' &&
      typeof record.index === 'number' &&
      Number.isInteger(record.index) &&
      record.index >= 0 &&
      typeof record.lifecycle === 'string' &&
      KNOWN_LIFECYCLES.has(record.lifecycle) &&
      typeof record.createdAt === 'string'
    );
  });

  if (validated.length !== parsed.length) throw new Error('Invalid identity record');
  return validated;
}

async function encryptRecords(records: ShogunIdentityRecord[]): Promise<string> {
  const key = await getOrCreateEncryptionKey();
  const nonce = await Crypto.getRandomBytesAsync(24);
  const plaintext = new TextEncoder().encode(JSON.stringify(records));
  const ciphertext = xchacha20poly1305(key, nonce).encrypt(plaintext);

  const envelope: EncryptedEnvelope = {
    v: STORAGE_FORMAT_VERSION,
    nonce: bytesToBase64(nonce),
    ciphertext: bytesToBase64(ciphertext),
  };
  return JSON.stringify(envelope);
}

async function decryptRecords(raw: string): Promise<ShogunIdentityRecord[]> {
  let envelope: EncryptedEnvelope;
  try {
    envelope = JSON.parse(raw);
  } catch {
    throw new Error('Identity registry unreadable; existing data preserved');
  }

  if (
    !envelope ||
    envelope.v !== STORAGE_FORMAT_VERSION ||
    typeof envelope.nonce !== 'string' ||
    typeof envelope.ciphertext !== 'string'
  ) {
    throw new Error('Identity registry unreadable; existing data preserved');
  }

  const key = await getOrCreateEncryptionKey();
  let plaintextBytes: Uint8Array;
  try {
    plaintextBytes = xchacha20poly1305(key, base64ToBytes(envelope.nonce)).decrypt(
      base64ToBytes(envelope.ciphertext)
    );
  } catch {
    // Authentication failure or corrupt ciphertext - fail closed, never
    // silently fall back to an empty registry.
    throw new Error('Identity registry unreadable; existing data preserved');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(plaintextBytes));
  } catch {
    throw new Error('Identity registry unreadable; existing data preserved');
  }

  return validateRecords(parsed);
}

function sameAddress(chain: SupportedChain, a: string, b: string): boolean {
  return chain === 'EVM' ? a.toLowerCase() === b.toLowerCase() : a === b;
}

/**
 * Reads the registry, migrating from legacy plaintext storage when needed.
 *
 * The legacy plaintext key is the source of truth until migration is
 * verified (decrypt the freshly-written encrypted blob and deep-compare
 * against the legacy records) and only then is MIGRATION_STATUS_KEY set to
 * 'complete'. If the process was killed between writing the encrypted blob
 * and setting that flag, the legacy key is still present untouched, so this
 * function simply re-migrates from it - safe and idempotent either way.
 */
async function readAll(): Promise<ShogunIdentityRecord[]> {
  const [encryptedRaw, migrationStatus, legacyRaw] = await Promise.all([
    AsyncStorage.getItem(ENCRYPTED_KEY),
    AsyncStorage.getItem(MIGRATION_STATUS_KEY),
    AsyncStorage.getItem(LEGACY_PLAINTEXT_KEY),
  ]);

  if (encryptedRaw && migrationStatus === 'complete' && !legacyRaw) {
    return decryptRecords(encryptedRaw);
  }

  if (legacyRaw) {
    let legacyRecords: ShogunIdentityRecord[];
    try {
      legacyRecords = validateRecords(JSON.parse(legacyRaw));
    } catch {
      throw new Error('Identity registry unreadable; existing data preserved');
    }

    const encrypted = await encryptRecords(legacyRecords);

    // Verify before trusting: decrypt what was just written and compare.
    const verification = await decryptRecords(encrypted);
    if (JSON.stringify(verification) !== JSON.stringify(legacyRecords)) {
      throw new Error(
        'Identity registry migration verification failed; legacy data preserved'
      );
    }

    await AsyncStorage.setItem(ENCRYPTED_KEY, encrypted);
    await AsyncStorage.setItem(MIGRATION_STATUS_KEY, 'complete');
    return legacyRecords;
  }

  if (encryptedRaw) {
    // Encrypted data exists with no legacy key left and no completion flag
    // (e.g. flag write was interrupted) - verify by decrypting before
    // trusting it, then mark complete.
    const records = await decryptRecords(encryptedRaw);
    await AsyncStorage.setItem(MIGRATION_STATUS_KEY, 'complete');
    return records;
  }

  return [];
}

async function writeAll(records: ShogunIdentityRecord[]): Promise<void> {
  const encrypted = await encryptRecords(records);
  await AsyncStorage.setItem(ENCRYPTED_KEY, encrypted);
  await AsyncStorage.setItem(MIGRATION_STATUS_KEY, 'complete');
}

// Serialize read-modify-write operations within this application process.
let mutationTail: Promise<unknown> = Promise.resolve();
function mutate<T>(operation: () => Promise<T>): Promise<T> {
  const result = mutationTail.then(operation);
  mutationTail = result.then(() => undefined, () => undefined);
  return result;
}

export class IdentityRegistryService {
  static async reserve(
    input: Omit<
      ShogunIdentityRecord,
      'identityId' | 'lifecycle' | 'createdAt'
    >
  ): Promise<ShogunIdentityRecord> {
    return mutate(async () => {
      const records = await readAll();

      const duplicate = records.find(
        (record) =>
          record.accountId === input.accountId &&
          record.chain === input.chain &&
          sameAddress(input.chain, record.address, input.address)
      );

      if (duplicate) return duplicate;

      // Same (account, chain, purpose, index) slot must never resolve to two
      // different addresses - that would make address lookups by index
      // ambiguous and could point signing at the wrong derivation.
      const indexCollision = records.find(
        (record) =>
          record.accountId === input.accountId &&
          record.chain === input.chain &&
          record.purpose === input.purpose &&
          record.index === input.index &&
          !sameAddress(input.chain, record.address, input.address)
      );

      if (indexCollision) {
        throw new Error(
          `Identity registry: index ${input.index} is already assigned to a different address for ${input.chain}/${input.purpose}.`
        );
      }

      const record: ShogunIdentityRecord = {
        ...input,
        identityId: `identity-${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 10)}`,
        lifecycle: 'RESERVED',
        createdAt: new Date().toISOString(),
      };

      await writeAll([record, ...records]);
      return record;
    });
  }

  static async activate(
    identityId: string
  ): Promise<ShogunIdentityRecord | null> {
    return this.transition(identityId, 'ACTIVE', (current) => ({
      activatedAt: current.activatedAt ?? new Date().toISOString(),
    }));
  }

  static async markUsed(
    identityId: string
  ): Promise<ShogunIdentityRecord | null> {
    return this.transition(identityId, 'USED');
  }

  static async retire(
    identityId: string
  ): Promise<ShogunIdentityRecord | null> {
    return this.transition(identityId, 'RETIRED', () => ({
      retiredAt: new Date().toISOString(),
    }));
  }

  /**
   * Validates the transition against ALLOWED_TRANSITIONS before applying it
   * (a no-op transition to the same state is always allowed). Throws on any
   * other disallowed transition rather than silently overwriting lifecycle -
   * e.g. a RETIRED identity can never be moved back to ACTIVE.
   */
  static async transition(
    identityId: string,
    lifecycle: IdentityLifecycle,
    extra?: (current: ShogunIdentityRecord) => Partial<ShogunIdentityRecord>
  ): Promise<ShogunIdentityRecord | null> {
    return mutate(async () => {
      const records = await readAll();
      const index = records.findIndex((record) => record.identityId === identityId);
      if (index < 0) return null;

      const current = records[index];

      if (current.lifecycle !== lifecycle && !ALLOWED_TRANSITIONS[current.lifecycle].has(lifecycle)) {
        throw new Error(
          `Identity registry: invalid lifecycle transition ${current.lifecycle} -> ${lifecycle} for ${identityId}.`
        );
      }

      const updated: ShogunIdentityRecord = {
        ...current,
        ...(extra ? extra(current) : null),
        lifecycle,
      };

      records[index] = updated;
      await writeAll(records);
      return updated;
    });
  }

  /**
   * Sets or clears this address's private label. Empty/whitespace-only
   * input clears the label rather than storing an empty string.
   */
  static async setLabel(
    identityId: string,
    label: string
  ): Promise<ShogunIdentityRecord | null> {
    return mutate(async () => {
      const records = await readAll();
      const index = records.findIndex((record) => record.identityId === identityId);
      if (index < 0) return null;

      const trimmed = label.trim();
      const updated: ShogunIdentityRecord = { ...records[index] };
      if (trimmed) {
        updated.label = trimmed;
      } else {
        delete updated.label;
      }

      records[index] = updated;
      await writeAll(records);
      return updated;
    });
  }

  static async updateExposure(
    identityId: string,
    exposureLevel: ShogunIdentityRecord['exposureLevel']
  ): Promise<ShogunIdentityRecord | null> {
    return mutate(async () => {
      const records = await readAll();
      const index = records.findIndex((record) => record.identityId === identityId);
      if (index < 0) return null;

      records[index] = {
        ...records[index],
        exposureLevel,
      };

      await writeAll(records);
      return records[index];
    });
  }

  static async get(identityId: string): Promise<ShogunIdentityRecord | null> {
    const records = await readAll();
    return records.find((record) => record.identityId === identityId) ?? null;
  }

  static async list(
    accountId: string,
    chain?: SupportedChain
  ): Promise<ShogunIdentityRecord[]> {
    const records = await readAll();

    return records.filter(
      (record) =>
        record.accountId === accountId &&
        (!chain || record.chain === chain)
    );
  }

  static async findActive(
    accountId: string,
    chain: SupportedChain,
    purpose: IdentityPurpose
  ): Promise<ShogunIdentityRecord | null> {
    const records = await readAll();

    return (
      records.find(
        (record) =>
          record.accountId === accountId &&
          record.chain === chain &&
          record.purpose === purpose &&
          record.lifecycle === 'ACTIVE'
      ) ?? null
    );
  }
}
