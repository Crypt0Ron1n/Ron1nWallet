import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import Ron1nRadialBackground from './Ron1nRadialBackground';
import { Ron1nColors } from '../theme/ron1nTheme';

/**
 * Shared screen backdrop. Uses the app's own sapphire radial-gradient token
 * for a deep-abyss-to-obsidian depth instead of a flat black fill - a
 * static gradient, not a blur, so it costs nothing on scroll and renders
 * identically on every platform.
 */
export default function Ron1nScreen({ children }: { children: React.ReactNode }) {
  return (
    <View style={styles.container}>
      <Ron1nRadialBackground />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        bounces
        decelerationRate="fast"
        scrollEventThrottle={16}
      >
        {children}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Ron1nColors.abyss,
  },
  content: {
    padding: 20,
    paddingBottom: 120,
  },
});
