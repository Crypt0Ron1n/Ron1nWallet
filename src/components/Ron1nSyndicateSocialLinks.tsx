import React from 'react';
import { Alert, Linking, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import Ron1nPressable from './Ron1nPressable';
import { SYNDICATE_SOCIAL_LINKS } from '../config/syndicateSocialLinks';
import { Ron1nColors, Ron1nSpacing, Ron1nTypography } from '../theme/ron1nTheme';

/**
 * Renders only the social links that have a verified, non-null URL in
 * syndicateSocialLinks.ts - today that's none, so this renders nothing.
 * Opens straight to the external site/app via the OS; never touches
 * wallet state, never shares an address, never requests a connection.
 */
export default function Ron1nSyndicateSocialLinks() {
  const activeLinks = SYNDICATE_SOCIAL_LINKS.filter((link) => !!link.url);

  if (activeLinks.length === 0) return null;

  const open = async (url: string, label: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert('Unavailable', `Could not open ${label}.`);
    }
  };

  return (
    <View style={styles.row}>
      {activeLinks.map((link) => (
        <Ron1nPressable
          key={link.id}
          style={styles.button}
          onPress={() => void open(link.url as string, link.label)}
          accessibilityRole="link"
          accessibilityLabel={`Open RON1N Syndicate on ${link.label}`}
          accessibilityHint="Opens outside the app - never shares your wallet address"
        >
          <Ionicons name={link.icon} size={18} color={Ron1nColors.muted} />
          <Text style={styles.label}>{link.label}</Text>
        </Ron1nPressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Ron1nSpacing.sm,
    marginTop: Ron1nSpacing.md,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.04)',
    minHeight: 36,
  },
  label: {
    ...Ron1nTypography.caption,
    color: Ron1nColors.muted,
  },
});
