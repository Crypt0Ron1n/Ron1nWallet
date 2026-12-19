import AsyncStorage from '@react-native-async-storage/async-storage';

const VAULT_LOCK_ENABLED_KEY = 'ron1n_vault_session_lock_enabled_v1';

/**
 * Opt-in (default OFF) so this does not change behavior for anyone who
 * has not explicitly turned it on in Settings. When enabled, returning to
 * the app from the background after longer than the grace period requires
 * biometric/passcode re-authentication before wallet content is shown
 * again - signing itself is already separately gated per-transaction by
 * SigningAuthorizationService/BroadcastAuthorizationService regardless of
 * this setting.
 */
export class VaultSessionLockService {
  static readonly BACKGROUND_GRACE_MS = 30_000;

  static async isEnabled(): Promise<boolean> {
    try {
      return (await AsyncStorage.getItem(VAULT_LOCK_ENABLED_KEY)) === 'true';
    } catch {
      return false;
    }
  }

  static async setEnabled(enabled: boolean): Promise<void> {
    await AsyncStorage.setItem(VAULT_LOCK_ENABLED_KEY, String(enabled));
  }
}
