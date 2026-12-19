import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { Ron1nColors, Ron1nTypography, Ron1nSpacing } from '../theme/ron1nTheme';

type Accent = 'gold' | 'green' | 'purple' | 'blue';

type Props = {
  title: string;
  subtitle?: string;
  accent?: Accent;
  /** Right-aligned slot (icon buttons, toggles) for screens that need quick actions. */
  rightActions?: React.ReactNode;
};

const ACCENT_COLORS: Record<Accent, string> = {
  gold: Ron1nColors.gold,
  green: Ron1nColors.green,
  purple: Ron1nColors.purple,
  blue: Ron1nColors.blue,
};

/**
 * Shared header used at the top of every screen so title/subtitle scale,
 * spacing, and logo size stay identical app-wide instead of each screen
 * rolling its own hero block. The title is always neutral white now - a
 * different accent color per screen was reading as visual inconsistency
 * rather than brand expression, so `accent` now only tints a small
 * indicator dot next to the subtitle, not the headline itself.
 */
export default function Ron1nScreenHeader({
  title,
  subtitle,
  accent = 'gold',
  rightActions,
}: Props) {
  const accentColor = ACCENT_COLORS[accent];

  return (
    <View style={styles.row}>
      <Image source={require('../../assets/rs-gold.png')} style={styles.logo} accessible={false} />

      <View style={styles.textBlock}>
        <Text accessibilityRole="header" style={styles.title}>{title}</Text>
        {subtitle ? (
          <View style={styles.subtitleRow}>
            <View style={[styles.accentDot, { backgroundColor: accentColor }]} />
            <Text style={styles.subtitle}>{subtitle}</Text>
          </View>
        ) : null}
      </View>

      {rightActions ? <View style={styles.actions}>{rightActions}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Ron1nSpacing.xl,
    gap: Ron1nSpacing.md,
  },
  logo: {
    width: 38,
    height: 38,
    borderRadius: 12,
    resizeMode: 'contain',
  },
  textBlock: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    ...Ron1nTypography.screenTitle,
    color: Ron1nColors.white,
  },
  subtitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 3,
  },
  accentDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  subtitle: {
    color: Ron1nColors.muted,
    ...Ron1nTypography.caption,
  },
  actions: {
    flexDirection: 'row',
    gap: 6,
    flexShrink: 0,
  },
});
