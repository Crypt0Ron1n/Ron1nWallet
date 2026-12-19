import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ron1nColors, Ron1nRadii, Ron1nSpacing, ron1nLift } from '../theme/ron1nTheme';

export type Ron1nCardVariant = 'flat' | 'glass' | 'elevated';
export type Ron1nCardGlow = 'purple' | 'green' | 'cyan' | 'amber' | 'danger' | 'none';

type Props = {
  children: React.ReactNode;
  /** 'flat' (default) is almost invisible as a "box" - a faint fill, no
   * border, no shadow. It groups content without drawing a frame around
   * it. 'glass' adds a hairline edge for the rare case a boundary needs to
   * register at all. 'elevated' is reserved for the one truly important
   * surface on a screen (a hero balance, a confirmation sheet) and is the
   * only variant that lifts with a soft shadow. */
  variant?: Ron1nCardVariant;
  /** Edge illumination - omit for the default. Reserve for the single
   * primary action or verified state per screen, never routine content. */
  glow?: Ron1nCardGlow;
};

const GLOW_COLOR: Record<Exclude<Ron1nCardGlow, 'none'>, string> = {
  purple: Ron1nColors.neonPurple,
  green: Ron1nColors.green,
  cyan: Ron1nColors.cyan,
  amber: Ron1nColors.amber,
  danger: Ron1nColors.danger,
};

export default function Ron1nCard({ children, variant = 'flat', glow = 'none' }: Props) {
  return (
    <View
      style={[
        styles.card,
        variant === 'flat' ? styles.flat : variant === 'elevated' ? styles.elevated : styles.glass,
        variant === 'elevated' ? ron1nLift('sm') : null,
        glow !== 'none'
          ? {
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: `${GLOW_COLOR[glow]}40`,
            }
          : null,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: Ron1nSpacing.lg,
    marginBottom: Ron1nSpacing.md,
    borderRadius: Ron1nRadii.card,
  },
  flat: {
    backgroundColor: 'rgba(255,255,255,0.025)',
  },
  glass: {
    backgroundColor: Ron1nColors.sapphireSurface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  elevated: {
    borderRadius: Ron1nRadii.cardLarge,
    backgroundColor: Ron1nColors.sapphireSurfaceLight,
  },
});
