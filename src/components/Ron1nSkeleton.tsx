import React, { useEffect, useRef } from 'react';
import { Animated, StyleProp, ViewStyle } from 'react-native';

import { Ron1nColors } from '../theme/ron1nTheme';
import { useRon1nReducedMotion } from '../hooks/useRon1nMotion';

type Props = {
  width?: number | `${number}%`;
  height?: number;
  style?: StyleProp<ViewStyle>;
};

/**
 * One loading-placeholder shape for the whole app - a soft pulsing bar
 * standing in for a value that hasn't arrived yet, never a fake number.
 * Pulses only when motion is allowed; otherwise sits at a fixed, still
 * opacity so it still reads as "loading" without animating.
 */
export default function Ron1nSkeleton({ width = 60, height = 14, style }: Props) {
  const reduceMotion = useRon1nReducedMotion();
  const opacity = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    if (reduceMotion) {
      opacity.setValue(0.55);
      return;
    }

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.9, duration: 650, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.45, duration: 650, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [reduceMotion, opacity]);

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        {
          width,
          height,
          borderRadius: height / 2,
          backgroundColor: Ron1nColors.surfaceElevated,
          opacity,
        },
        style,
      ]}
    />
  );
}
