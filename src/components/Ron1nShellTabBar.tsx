import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { Ron1nColors, Ron1nGlass } from '../theme/ron1nTheme';
import Ron1nTabIndicator from './Ron1nTabIndicator';

export type ShellRouteName = 'Syndicate' | 'Shogun' | 'Security';

type Props = {
  active: ShellRouteName | null;
  onSelect: (route: ShellRouteName) => void;
};

const SHELL_ROUTES: ShellRouteName[] = ['Syndicate', 'Shogun', 'Security'];

const iconMap: Record<
  ShellRouteName,
  { active: keyof typeof Ionicons.glyphMap; inactive: keyof typeof Ionicons.glyphMap }
> = {
  Syndicate: { active: 'aperture', inactive: 'aperture-outline' },
  Shogun: { active: 'wallet', inactive: 'wallet-outline' },
  Security: { active: 'shield-checkmark', inactive: 'shield-checkmark-outline' },
};

/**
 * Top-level product shell: SYNDICATE / SHOGUN / SECURITY.
 *
 * This renders in normal document flow above the active section, not as a
 * React Navigation `tabBar` (which always docks to the bottom of its own
 * navigator) - that would collide with Shogun's existing bottom tab bar.
 * Navigation itself happens through the `onSelect` callback, which the
 * caller wires to a navigation ref.
 */
export default function Ron1nShellTabBar({ active, onSelect }: Props) {
  const [layout, setLayout] = useState({ width: 0, height: 0 });
  const index = active ? SHELL_ROUTES.indexOf(active) : -1;

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
      <View style={styles.bar} onLayout={(event) => { const { width, height } = event.nativeEvent.layout; setLayout({ width, height }); }}>
        <Ron1nTabIndicator index={index} itemWidth={Math.max(0, layout.width - 2 * StyleSheet.hairlineWidth) / Math.max(1, SHELL_ROUTES.length)} height={Math.max(0, layout.height - 8 - 2 * StyleSheet.hairlineWidth)} />
        {SHELL_ROUTES.map((route) => {
          const focused = route === active;
          const icons = iconMap[route];

          return (
            <TouchableOpacity
              key={route}
              accessibilityRole="tab"
              accessibilityLabel={route.toUpperCase()}
              accessibilityState={{ selected: focused }}
              onPress={() => onSelect(route)}
              style={[styles.item, focused && layout.width === 0 && styles.initialActive]}
              activeOpacity={0.85}
            >
              <Ionicons
                name={focused ? icons.active : icons.inactive}
                size={18}
                color={focused ? Ron1nColors.neonPurple : Ron1nColors.gray}
              />
              <Text style={[styles.label, { color: focused ? Ron1nColors.white : Ron1nColors.gray }]}>
                {route.toUpperCase()}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    backgroundColor: Ron1nColors.abyss,
  },
  bar: {
    flexDirection: 'row',
    minHeight: 54,
    marginHorizontal: 14,
    marginBottom: 2,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Ron1nGlass.borderSkyStrong,
    backgroundColor: Ron1nColors.sapphireModal,
    overflow: 'hidden',
  },
  item: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minHeight: 52,
    paddingHorizontal: 2,
  },
  initialActive: { backgroundColor: `${Ron1nColors.neonPurple}23` },
  label: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
});
