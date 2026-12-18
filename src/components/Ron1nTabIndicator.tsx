import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet } from 'react-native';
import { Ron1nColors } from '../theme/ron1nTheme';
import { Ron1nMotion, useRon1nReducedMotion } from '../hooks/useRon1nMotion';

/** A purely decorative, native-driven selection indicator. Never intercepts taps. */
export default function Ron1nTabIndicator({
  index, itemWidth, height, inset = 4,
}: {
  index: number;
  itemWidth: number;
  height: number;
  inset?: number;
}) {
  const position = useRef(new Animated.Value(Math.max(0, index) * itemWidth)).current;
  const reduceMotion = useRon1nReducedMotion();

  useEffect(() => {
    if (index < 0 || itemWidth <= 0) return;
    const next = index * itemWidth;
    if (reduceMotion) {
      position.setValue(next);
      return;
    }
    const animation = Animated.timing(position, {
      toValue: next,
      duration: Ron1nMotion.selection,
      easing: Ron1nMotion.easing,
      useNativeDriver: true,
      isInteraction: false,
    });
    animation.start();
    return () => animation.stop();
  }, [index, itemWidth, position, reduceMotion]);

  if (index < 0 || itemWidth <= inset * 2) return null;

  return (
    <Animated.View
      pointerEvents="none"
      accessible={false}
      style={[
        styles.indicator,
        { left: inset, top: inset, width: itemWidth - inset * 2, height, transform: [{ translateX: position }] },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  indicator: {
    position: 'absolute',
    borderRadius: 13,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: `${Ron1nColors.neonPurple}88`,
    backgroundColor: `${Ron1nColors.neonPurple}23`,
  },
});
