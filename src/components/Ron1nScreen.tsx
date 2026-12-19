import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Ron1nColors, Ron1nGradients, Ron1nSpacing } from '../theme/ron1nTheme';

/** Exactly one vertical scroll owner. The shell owns its top safe area. */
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
      <LinearGradient
        pointerEvents="none"
        colors={Ron1nGradients.sapphireApp}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: Ron1nSpacing.md + (standalone ? insets.top : 0),
            paddingBottom: Ron1nSpacing.xl + insets.bottom,
            paddingLeft: Ron1nSpacing.lg + insets.left,
            paddingRight: Ron1nSpacing.lg + insets.right },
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
