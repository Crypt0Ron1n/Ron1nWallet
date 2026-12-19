import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import Ron1nTabIndicator from './Ron1nTabIndicator';

import { Ron1nColors } from '../theme/ron1nTheme';

type Props = {
  state: any;
  descriptors: any;
  navigation: any;
};

const iconMap: Record<
  string,
  {
    active: keyof typeof Ionicons.glyphMap;
    inactive: keyof typeof Ionicons.glyphMap;
  }
> = {
  Syndicate: { active: 'aperture', inactive: 'aperture-outline' },
  Wallet: { active: 'wallet', inactive: 'wallet-outline' },
  Send: { active: 'paper-plane', inactive: 'paper-plane-outline' },
  Assets: { active: 'layers', inactive: 'layers-outline' },
  Security: {
    active: 'shield-checkmark',
    inactive: 'shield-checkmark-outline',
  },
  Activity: { active: 'pulse', inactive: 'pulse-outline' },
  Settings: { active: 'settings', inactive: 'settings-outline' },
  Disclosures: {
    active: 'document-text',
    inactive: 'document-text-outline',
  },
};

// Assets (the supported-chains catalog), AssetProtection, and Disclosures
// (legal/policy text) are still fully navigable - just via a button inside
// Wallet/Security/Settings instead of taking a slot here - since they're
// reference/drill-down screens, not top-level destinations. Syndicate and
// Security used to live in their own bar docked at the top of the app;
// both now live in this one bottom bar instead, alongside Wallet (Shogun's
// own entry point) - see App.tsx for the single flat navigator this bar
// now drives.
const BAR_ROUTE_NAMES = ['Syndicate', 'Wallet', 'Send', 'Activity', 'Settings', 'Security'];

export default function Ron1nTabBar({ state, descriptors, navigation }: Props) {
  const [layout, setLayout] = useState({ width: 0, height: 0 });
  const allRoutes = state.routes as any[];
  const barRoutes = allRoutes.filter((route) => BAR_ROUTE_NAMES.includes(route.name));
  const activeRoute = allRoutes[state.index];
  const selectedIndex = barRoutes.findIndex((route) => route.key === activeRoute?.key);

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.wrap}>
      <View style={styles.bar} onLayout={(event) => { const { width, height } = event.nativeEvent.layout; setLayout({ width, height }); }}>
          <Ron1nTabIndicator index={selectedIndex} itemWidth={Math.max(0, layout.width) / Math.max(1, barRoutes.length)} height={Math.max(0, layout.height - 10)} />
          {barRoutes.map((route: any) => {
            const focused = route.key === activeRoute?.key;
            const options = descriptors[route.key]?.options || {};
            const label = options.tabBarLabel || options.title || route.name;
            const icons = iconMap[route.name] || {
              active: 'ellipse',
              inactive: 'ellipse-outline',
            };

            const onPress = () => {
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });

              if (!focused && !event.defaultPrevented) {
                void Haptics.selectionAsync().catch(() => {});
                navigation.navigate(route.name);
              }
            };

            return (
              <TouchableOpacity
                key={route.key}
                accessibilityRole="tab"
                accessibilityLabel={String(label)}
                accessibilityState={{ selected: focused }}
                onPress={onPress}
                style={styles.item}
                activeOpacity={0.75}
              >
                <Ionicons
                  name={focused ? icons.active : icons.inactive}
                  size={22}
                  color={focused ? Ron1nColors.white : Ron1nColors.muted}
                />

                {focused ? (
                  <Text numberOfLines={1} style={styles.label}>
                    {String(label)}
                  </Text>
                ) : null}
              </TouchableOpacity>
            );
          })}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: Ron1nColors.abyss,
    paddingHorizontal: 8,
    paddingTop: 6,
    paddingBottom: 6,
  },
  bar: {
    minHeight: 58,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.035)',
    flexDirection: 'row',
    alignItems: 'stretch',
    overflow: 'hidden',
  },
  item: {
    flex: 1,
    minWidth: 0,
    minHeight: 56,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
    gap: 3,
  },
  label: {
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '600',
    letterSpacing: 0.1,
    color: Ron1nColors.white,
  },
});
