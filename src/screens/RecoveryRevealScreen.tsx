import React, { useEffect, useRef, useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  Alert,
  AppState,
} from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';

import Ron1nScreen from '../components/Ron1nScreen';
import Ron1nCard from '../components/Ron1nCard';
import { CryptoCore } from '../services/crypto/CryptoCore';
import { ActivityService } from '../services/transactions/ActivityService';
import { Ron1nColors, Ron1nGlass } from '../theme/ron1nTheme';

interface Props {
  onBack: () => void;
}

export default function RecoveryRevealScreen({ onBack }: Props) {
  const [mnemonic, setMnemonic] = useState<string[] | null>(null);
  const [isRevealed, setIsRevealed] = useState(false);
  const [loading, setLoading] = useState(false);

  const generation = useRef(0);
  const busy = useRef(false);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        generation.current += 1;
        setMnemonic(null);
        setIsRevealed(false);
        setLoading(false);
      }
    });
    return () => { generation.current += 1; subscription.remove(); };
  }, []);

  const handleAuthenticateAndReveal = async () => {
    if (busy.current) return;
    busy.current = true;
    const attempt = ++generation.current;
    try {
      setLoading(true);
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      if (!hasHardware) {
        Alert.alert('Error', 'Biometric security hardware not available.');
        return;
      }

      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Authenticate to view recovery phrase',
        fallbackLabel: 'Use device passcode',
      });

      if (!result.success) {
        Alert.alert('Access Denied', 'Biometric verification failed.');
        return;
      }

      const storedMnemonic = await CryptoCore.revealRecoveryPhrase();

      if (generation.current !== attempt || AppState.currentState !== 'active') return;
      setMnemonic(storedMnemonic.split(' '));
      setIsRevealed(true);

      await ActivityService.addActivity(
        'SECURITY',
        'Recovery Phrase Viewed',
        'User successfully authenticated and viewed master recovery phrase'
      );
    } catch (error) {
      // Never log errors from secret retrieval.
      Alert.alert('Error', 'Could not retrieve recovery phrase.');
    } finally {
      busy.current = false;
      if (generation.current === attempt) setLoading(false);
      else if (AppState.currentState === 'active') setLoading(false);
    }
  };

  const handleHide = () => {
    generation.current += 1;
    setMnemonic(null);
    setIsRevealed(false);
  };

  return (
    <Ron1nScreen>
          <Text style={styles.title}>VAULT BACKUP</Text>
          <Text style={styles.subtitle}>
            BIOMETRIC-GATED RECOVERY ACCESS // ZERO-KNOWLEDGE LAYER
          </Text>

          <Ron1nCard>
            <Text style={styles.warningTitle}>SECURITY PROTOCOL ACTIVE</Text>
            <Text style={styles.warningText}>
              Your master phrase controls every asset across all integrated chains. Revealing this phrase exposes your vault to anyone with physical or visual access to your screen.
            </Text>
          </Ron1nCard>

          {!isRevealed ? (
            <View style={styles.authContainer}>
              <TouchableOpacity
                style={styles.revealButton}
                disabled={loading}
                onPress={handleAuthenticateAndReveal}
              >
                <Text style={styles.revealButtonText}>
                  {loading ? 'VERIFYING...' : 'AUTHENTICATE TO REVEAL'}
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.phraseContainer}>
              <Text style={styles.sectionLabel}>MASTER PHRASE UNLOCKED</Text>
              <View style={styles.wordGrid}>
                {mnemonic?.map((word, index) => (
                  <View key={index} style={styles.wordBox}>
                    <Text style={styles.wordIndex}>{index + 1}</Text>
                    <Text style={styles.wordText}>{word}</Text>
                  </View>
                ))}
              </View>

              <TouchableOpacity style={styles.hideButton} onPress={handleHide}>
                <Text style={styles.hideButtonText}>HIDE PHRASE IMMEDIATELY</Text>
              </TouchableOpacity>
            </View>
          )}

          <TouchableOpacity style={styles.backButton} onPress={() => { handleHide(); onBack(); }}>
            <Text style={styles.backButtonText}>RETURN TO SETTINGS</Text>
          </TouchableOpacity>
    </Ron1nScreen>
  );
}

const styles = StyleSheet.create({
  title: {
    color: Ron1nColors.gold,
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 3,
    textAlign: 'center',
  },
  subtitle: {
    color: Ron1nColors.green,
    fontSize: 10,
    letterSpacing: 2,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 20,
  },
  warningTitle: {
    color: Ron1nColors.danger,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 2,
    marginBottom: 8,
  },
  warningText: {
    color: Ron1nColors.gray,
    fontSize: 12,
    lineHeight: 18,
  },
  authContainer: {
    marginVertical: 30,
    alignItems: 'center',
  },
  revealButton: {
    backgroundColor: `${Ron1nColors.gold}15`,
    borderColor: 'rgba(255,255,255,0.08)',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 24,
    alignItems: 'center',
    width: '100%',
  },
  revealButtonText: {
    color: Ron1nColors.gold,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 2,
  },
  phraseContainer: { marginVertical: 16 },
  sectionLabel: {
    color: Ron1nColors.white,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 2,
    marginBottom: 10,
  },
  wordGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  wordBox: {
    width: '30%',
    backgroundColor: Ron1nColors.surface,
    borderColor: Ron1nGlass.borderSky,
    borderWidth: 1,
    borderRadius: 8,
    padding: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  wordIndex: {
    color: Ron1nColors.gray,
    fontSize: 9,
    fontWeight: '700',
  },
  wordText: {
    color: Ron1nColors.white,
    fontSize: 12,
    fontWeight: '700',
  },
  hideButton: {
    backgroundColor: `${Ron1nColors.danger}22`,
    borderColor: `${Ron1nColors.danger}66`,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 20,
  },
  hideButtonText: {
    color: Ron1nColors.danger,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 2,
  },
  backButton: {
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 12,
  },
  backButtonText: {
    color: Ron1nColors.gray,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 2,
  },
});
