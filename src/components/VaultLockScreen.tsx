import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as LocalAuthentication from 'expo-local-authentication';

import Ron1nButton from './Ron1nButton';
import { Ron1nColors } from '../theme/ron1nTheme';

type Props = {
  onUnlock: () => void;
};

/**
 * Shown in place of the wallet's tabs when VaultSessionLockService is
 * enabled and the app has just returned from the background. Does not
 * read or touch vault secrets itself - a successful biometric/passcode
 * check here only flips local screen state back to the already-mounted
 * wallet UI. Allows the device passcode fallback (unlike the stricter
 * broadcast-authorization gate) since this is "is this still the device
 * owner", not "approve this specific fund movement".
 */
export default function VaultLockScreen({ onUnlock }: Props) {
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const attemptUnlock = async () => {
    if (checking) return;
    setChecking(true);
    setError(null);

    try {
      const hasHardware = await LocalAuthentication.hasHardwareAsync();

      if (!hasHardware) {
        // No biometric/passcode hardware to gate on at all - do not trap
        // the owner out of their own already-unlocked device.
        onUnlock();
        return;
      }

      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock Shogun Wallet',
        fallbackLabel: 'Use device passcode',
      });

      if (result.success) {
        onUnlock();
      } else {
        setError('Authentication was not completed. Try again.');
      }
    } catch {
      setError('Unable to authenticate right now. Try again.');
    } finally {
      setChecking(false);
    }
  };

  return (
    <View style={styles.screen}>
      <View style={styles.iconRing}>
        <Ionicons name="lock-closed" size={34} color={Ron1nColors.neonPurple} />
      </View>

      <Text style={styles.title}>WALLET LOCKED</Text>
      <Text style={styles.subtitle}>
        Verify it&apos;s still you before returning to Shogun Wallet.
      </Text>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View style={styles.buttonWrap}>
        <Ron1nButton
          label="UNLOCK"
          icon="finger-print-outline"
          busy={checking}
          disabled={checking}
          onPress={() => void attemptUnlock()}
          accessibilityHint="Authenticates with biometrics or device passcode to resume the wallet"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Ron1nColors.abyss,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  iconRing: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: `${Ron1nColors.neonPurple}18`,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: `${Ron1nColors.neonPurple}55`,
    marginBottom: 20,
  },
  title: {
    color: Ron1nColors.white,
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 2,
  },
  subtitle: {
    color: Ron1nColors.gray,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 8,
    maxWidth: 280,
  },
  error: {
    color: Ron1nColors.danger,
    fontSize: 12,
    marginTop: 16,
    textAlign: 'center',
  },
  buttonWrap: {
    marginTop: 28,
    width: '100%',
  },
});
