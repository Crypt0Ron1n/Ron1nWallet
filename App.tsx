import React, { useEffect, useRef, useState } from 'react';
import { Animated, AppState, Image, StyleSheet, Text, View } from 'react-native';
import { NavigationContainer, DarkTheme } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Ron1nMotion, Ron1nMotionProvider, useRon1nReducedMotion } from './src/hooks/useRon1nMotion';
import { ScreenProtectionService } from './src/services/ScreenProtectionService';
import { VaultSessionLockService } from './src/services/security/VaultSessionLockService';
import VaultLockScreen from './src/components/VaultLockScreen';

import ActivityScreen from './src/screens/ActivityScreen';
import AssetsScreen from './src/screens/AssetsScreen';
import DisclosuresScreen from './src/screens/DisclosuresScreen';
import OnboardingScreen from './src/screens/OnboardingScreen';
import SecurityScreen from './src/screens/SecurityScreen';
import SendScreen from './src/screens/SendScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import WalletScreen from './src/screens/WalletScreen';
import AssetProtectionScreen from './src/screens/AssetProtectionScreen';
import ReleaseDiagnosticsScreen from './src/screens/ReleaseDiagnosticsScreen';
import SyndicateScreen from './src/screens/SyndicateScreen';
import SwapScreen from './src/screens/SwapScreen';
import Ron1nTabBar from './src/components/Ron1nTabBar';
import { VaultService } from './src/services/VaultService';
import { BroadcastService } from './src/services/transactions/BroadcastService';
import {
  StartupPreferenceService,
  type StartupDestination,
} from './src/services/StartupPreferenceService';
import { Ron1nColors } from './src/theme/ron1nTheme';
import Ron1nSeoMetadata from './src/components/Ron1nSeoMetadata';

const Tab = createBottomTabNavigator();

// Syndicate, Shogun, and Security used to live in a separate bar docked at
// the TOP of the app (Ron1nShellTabBar), floating above this bar's own
// Wallet/Send/Activity/Settings. Per instruction, all of that now lives in
// ONE bottom bar instead - Shogun's own entry point is the existing
// "Wallet" route (unchanged), so there is no separate "Shogun" route to
// map to; Syndicate and Security simply join the bottom bar directly.
// This also fixes a real bug: SecurityScreen is one single screen, but it
// used to be registered in BOTH navigators (the inner Shogun tabs AND the
// outer shell), so its "AssetProtection" button only worked when reached
// through Wallet - reaching Security via the old top shell tab put it in a
// navigator that had never heard of "AssetProtection". One flat navigator
// means one registration of every screen name, so that's no longer possible.
function destinationToRoute(destination: StartupDestination): string {
  if (destination === 'SHOGUN') return 'Wallet';
  if (destination === 'SECURITY') return 'Security';
  return 'Syndicate';
}

const Ron1nTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: Ron1nColors.abyss,
    card: Ron1nColors.sapphireModal,
    border: '#222222',
    text: Ron1nColors.white,
    primary: Ron1nColors.green,
  },
};

function StartupLoadingScreen() {
  const startupSpin = React.useRef(new Animated.Value(0)).current;
  const reduceMotion = useRon1nReducedMotion();
  React.useEffect(() => {
    startupSpin.setValue(0);
    if (reduceMotion) return;

    const animation = Animated.loop(
      Animated.timing(startupSpin, {
        toValue: 1,
        duration: 1800,
        useNativeDriver: true,
        isInteraction: false,
      })
    );

    animation.start();

    return () => {
      animation.stop();
      startupSpin.setValue(0);
    };
  }, [reduceMotion, startupSpin]);

  const rotate = startupSpin.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  return (
    <View style={startupStyles.screen}>
      <View style={startupStyles.artFrame}>
        <Image
          source={require('./assets/rs-gold.png')}
          style={startupStyles.art}
          resizeMode="contain"
          accessibilityRole="image"
          accessibilityLabel="Ron1n Syndicate startup emblem"
        />

        <Animated.View
          pointerEvents="none"
          accessibilityRole="progressbar"
          accessibilityLabel="Loading secure vault"
          style={[
            startupStyles.loaderRing,
            { transform: [{ rotate }] },
          ]}
        />
      </View>

      <Text style={startupStyles.title}>RON1N SYNDICATE</Text>
      <Text style={startupStyles.subtitle}>SECURE WALLET INITIALIZING</Text>
      <Text style={startupStyles.status}>LOADING SECURE VAULT</Text>
    </View>
  );
}

const startupStyles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Ron1nColors.black,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  artFrame: {
    width: 300,
    height: 300,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 28,
  },
  art: {
    width: 230,
    height: 230,
  },
  loaderRing: {
    position: 'absolute',
    width: 276,
    height: 276,
    borderRadius: 138,
    borderWidth: 2,
    borderColor: Ron1nColors.neonPurple,
    borderTopColor: Ron1nColors.purpleHighlight,
    borderRightColor: 'transparent',
    borderBottomColor: Ron1nColors.purple,
    borderLeftColor: 'transparent',
    shadowColor: Ron1nColors.neonPurple,
    shadowOpacity: 0.28,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 0 },
    elevation: 3,
  },
  title: {
    color: Ron1nColors.gold,
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: 4,
    textAlign: 'center',
  },
  subtitle: {
    color: Ron1nColors.neonPurple,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 2.5,
    marginTop: 8,
    textAlign: 'center',
  },
  status: {
    color: Ron1nColors.neonGreen,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 2,
    marginTop: 22,
    textAlign: 'center',
  },
});

/**
 * One flat bottom-tab navigator for the whole app. Syndicate, Wallet,
 * Send, Activity, Settings, and Security are the visible bottom-bar slots
 * (see Ron1nTabBar's BAR_ROUTE_NAMES); Assets, AssetProtection, and
 * Disclosures stay registered but reachable only via in-screen buttons,
 * same as before.
 */
function AppTabs({ initialRouteName }: { initialRouteName: string }) {
  const reduceMotion = useRon1nReducedMotion();
  return (
    <Tab.Navigator
      initialRouteName={initialRouteName}
      tabBar={(props) => <Ron1nTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        lazy: true,
        animation: reduceMotion ? 'none' : 'fade',
        transitionSpec: { animation: 'timing', config: { duration: Ron1nMotion.screen } },
      }}
    >
      <Tab.Screen name="Syndicate" component={SyndicateScreen} />
      <Tab.Screen name="Wallet" component={WalletScreen} />
      <Tab.Screen name="Send" component={SendScreen} options={{ animation: 'none' }} />
      <Tab.Screen name="Swap" component={SwapScreen} />
      <Tab.Screen name="Assets" component={AssetsScreen} />
      <Tab.Screen name="Security" component={SecurityScreen} />
      <Tab.Screen name="AssetProtection" component={AssetProtectionScreen} />
      <Tab.Screen name="ReleaseDiagnostics" component={ReleaseDiagnosticsScreen} />
      <Tab.Screen name="Activity" component={ActivityScreen} />
      <Tab.Screen name="Settings" component={SettingsScreen} options={{ animation: 'none' }} />
      <Tab.Screen name="Disclosures" component={DisclosuresScreen} />
    </Tab.Navigator>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <Ron1nMotionProvider>
        <AppContent />
      </Ron1nMotionProvider>
    </SafeAreaProvider>
  );
}

function AppContent() {
  const [checkingVault, setCheckingVault] = useState(true);
  const [hasVault, setHasVault] = useState(false);
  const [initialRoute, setInitialRoute] = useState('Syndicate');
  const [vaultLockEnabled, setVaultLockEnabled] = useState(false);
  const [locked, setLocked] = useState(false);
  const backgroundedAtRef = useRef<number | null>(null);

  const checkVault = async () => {
    try {
      const [mnemonic, startupDestination, lockEnabled] = await Promise.all([
        VaultService.getMnemonic(),
        StartupPreferenceService.getStartupDestination(),
        VaultSessionLockService.isEnabled(),
      ]);

      setHasVault(Boolean(mnemonic));
      setInitialRoute(destinationToRoute(startupDestination));
      setVaultLockEnabled(lockEnabled);
      setLocked(Boolean(mnemonic) && lockEnabled);

      if (mnemonic) {
        // Fire-and-forget: recovers any transaction left in a non-terminal
        // state (interrupted broadcast, app killed mid-reconciliation,
        // network loss) without blocking wallet access on it, and without
        // any biometric prompt - this only reads public chain state for
        // already-signed transactions, it never touches vault secrets or
        // signs/broadcasts anything. BroadcastService.reconcileRecoverable()
        // is single-flight internally, so this is safe even if checkVault()
        // ever runs more than once.
        void BroadcastService.reconcileRecoverable().catch(() => {
          // Recovery failures must never surface as an app-breaking error -
          // the Activity screen's manual Reconcile action remains available.
        });
      }
    } catch (error) {
      setHasVault(false);
    } finally {
      setCheckingVault(false);
    }
  };

  useEffect(() => {
    ScreenProtectionService.applySavedPreference();
    checkVault();
  }, []);

  // Opt-in vault session lock (VaultSessionLockService, default OFF): once
  // enabled, returning from the background after longer than the grace
  // period re-shows VaultLockScreen in place of the wallet tabs until the
  // user re-authenticates. Does not touch vault secrets or signing - those
  // remain separately gated per-transaction regardless of this setting.
  useEffect(() => {
    if (!hasVault || !vaultLockEnabled) {
      return;
    }

    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background' || state === 'inactive') {
        backgroundedAtRef.current = Date.now();
        return;
      }

      if (state === 'active' && backgroundedAtRef.current !== null) {
        const elapsed = Date.now() - backgroundedAtRef.current;
        backgroundedAtRef.current = null;

        if (elapsed >= VaultSessionLockService.BACKGROUND_GRACE_MS) {
          setLocked(true);
        }
      }
    });

    return () => subscription.remove();
  }, [hasVault, vaultLockEnabled]);

  if (checkingVault) {
    return <StartupLoadingScreen />;
  }

  return (
    <>
      <Ron1nSeoMetadata />
      <NavigationContainer theme={Ron1nTheme}>
        {hasVault ? (
          locked ? (
            <VaultLockScreen onUnlock={() => setLocked(false)} />
          ) : (
            <AppTabs initialRouteName={initialRoute} />
          )
        ) : (
          <OnboardingScreen onComplete={() => setHasVault(true)} />
        )}
      </NavigationContainer>
    </>
  );
}
