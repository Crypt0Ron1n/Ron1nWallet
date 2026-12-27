import { beforeEach, describe, expect, it, vi } from 'vitest';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { NotificationPrivacyService } from './NotificationPrivacyService';

vi.mock('@react-native-async-storage/async-storage', () => {
  const values = new Map<string, string>();
  return {
    default: {
      getItem: async (key: string) => values.get(key) ?? null,
      setItem: async (key: string, value: string) => { values.set(key, value); },
      clear: async () => { values.clear(); },
    },
  };
});

describe('NotificationPrivacyService', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('defaults to concealed before any preference is set', async () => {
    expect(await NotificationPrivacyService.isConcealEnabled()).toBe(true);
  });

  it('persists an explicit opt-out', async () => {
    await NotificationPrivacyService.setConcealEnabled(false);
    expect(await NotificationPrivacyService.isConcealEnabled()).toBe(false);
  });

  it('redacts addresses and amounts when concealed', () => {
    const redacted = NotificationPrivacyService.redact(
      'Received 0.5 BTC at 0x1234567890abcdef1234567890abcdef12345678',
      true
    );
    expect(redacted).not.toContain('0x1234567890abcdef1234567890abcdef12345678');
    expect(redacted).not.toContain('0.5 BTC');
  });

  it('leaves the body untouched when not concealed', () => {
    const body = 'Received 0.5 BTC at 0x1234567890abcdef1234567890abcdef12345678';
    expect(NotificationPrivacyService.redact(body, false)).toBe(body);
  });
});
