import React from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { Ron1nColors, Ron1nGlass, ron1nGlow } from '../theme/ron1nTheme';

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

// Primary bar keeps only the screens someone reaches for daily. Assets
// (the supported-chains catalog), AssetProtection, and Disclosures
// (legal/policy text) are still fully navigable - just via a button inside
// Wallet/Security/Settings instead of taking a slot here - since they're
// reference/drill-down screens, not top-level destinations. Syndicate and
// Security used to live in their own bar docked at the top of the app;
// both now live in this one bottom bar instead, alongside Wallet (Shogun's
// own entry point) - see App.tsx for the single flat navigator this bar
// now drives.
const BAR_ROUTE_NAMES = ['Syndicate', 'Wallet', 'Send', 'Activity', 'Settings', 'Security'];
const ITEM_WIDTH = 68;

export default function Ron1nTabBar({ state, descriptors, navigation }: Props) {
  const allRoutes = state.routes as any[];
  const barRoutes = allRoutes.filter((route) => BAR_ROUTE_NAMES.includes(route.name));
  const activeRoute = allRoutes[state.index];

  return (
    <View style={styles.wrap}>
      <View style={styles.bar}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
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
                style={[
                  styles.item,
                  focused && styles.itemActive,
                  focused ? ron1nGlow(Ron1nColors.neonPurple, 'sm', { includeElevation: false }) : null,
                ]}
                activeOpacity={0.8}
              >
                <Ionicons
                  name={focused ? icons.active : icons.inactive}
                  size={19}
                  color={focused ? Ron1nColors.neonPurple : Ron1nColors.muted}
                />

                <Text
                  numberOfLines={1}
                  style={[
                    styles.label,
                    { color: focused ? Ron1nColors.white : Ron1nColors.muted },
                  ]}
                >
                  {String(label).toUpperCase()}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 8,
    right: 8,
    bottom: Platform.OS === 'ios' ? 10 : 8,
  },
  bar: {
    height: 60,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Ron1nGlass.borderSkyStrong,
    backgroundColor: `${Ron1nColors.sapphireModal}E0`,
    justifyContent: 'center',
    ...ron1nGlow(Ron1nColors.purple, 'sm'),
  },
  scrollContent: {
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  item: {
    width: ITEM_WIDTH,
    height: 46,
    marginHorizontal: 5,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Ron1nGlass.borderSky,
    backgroundColor: Ron1nColors.sapphireSurface,
  },
  itemActive: {
    backgroundColor: `${Ron1nColors.neonPurple}2E`,
    borderColor: `${Ron1nColors.neonPurple}BF`,
  },
  label: {
    marginTop: 3,
    fontSize: 9,
    lineHeight: 11,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
});
