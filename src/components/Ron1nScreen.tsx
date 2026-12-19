import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Ron1nColors, Ron1nSpacing } from '../theme/ron1nTheme';

/**
 * Exactly one vertical scroll owner. The shell owns its top safe area.
 * Flat canvas background on purpose - no decorative gradient behind
 * scrolling content. Depth on this screen comes from the one hero surface
 * each screen is allowed, not from the page backdrop.
 */
export default function Ron1nScreen({
  children,
  standalone = false,
}: {
  children: React.ReactNode;
  standalone?: boolean;
}) {
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: Ron1nSpacing.lg + (standalone ? insets.top : 0),
            paddingBottom: Ron1nSpacing.xxl + insets.bottom,
            paddingLeft: Ron1nSpacing.xl + insets.left,
            paddingRight: Ron1nSpacing.xl + insets.right },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        bounces
        decelerationRate="normal"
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
    flexGrow: 1,
  },
});
