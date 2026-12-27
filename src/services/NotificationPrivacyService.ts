import AsyncStorage from '@react-native-async-storage/async-storage';

const CONCEAL_KEY = 'shogun_notification_conceal_sensitive_v1';

/**
 * Shogun Wallet sends no push/local notifications of its own today. This
 * service exists so that if/when any notification surface is added, it has
 * a single, already-tested place to ask "should this preview be redacted?"
 * - concealing by default rather than leaving that decision to whichever
 * screen adds notifications first. It does not schedule, request
 * permission for, or display any notification itself.
 */
export class NotificationPrivacyService {
  static async isConcealEnabled(): Promise<boolean> {
    try {
      // Default-on: sensitive content is hidden from notification previews
      // unless the user explicitly opts out.
      return (await AsyncStorage.getItem(CONCEAL_KEY)) !== 'false';
    } catch {
      return true;
    }
  }

  static async setConcealEnabled(enabled: boolean): Promise<void> {
    await AsyncStorage.setItem(CONCEAL_KEY, enabled ? 'true' : 'false');
  }

  /**
   * Redacts amounts, balances and addresses out of a notification body when
   * concealment is on, replacing them with a generic placeholder rather
   * than exposing wallet activity on a lock screen.
   */
  static redact(body: string, concealed: boolean): string {
    if (!concealed) return body;

    return body
      .replace(/0x[a-fA-F0-9]{6,}/g, '[address]')
      .replace(/\b\d[\d,]*\.?\d*\s*(BTC|ETH|LTC|SOL|XRP|XLM|ALGO|USDC|USDG|[A-Z]{2,6})\b/g, '[amount]')
      .replace(/\$\s?\d[\d,]*\.?\d*/g, '[amount]');
  }
}
