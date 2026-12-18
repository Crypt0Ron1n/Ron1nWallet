import React, { useEffect, useRef } from 'react';
import { Animated } from 'react-native';
import { Ron1nMotion, useRon1nReducedMotion } from '../hooks/useRon1nMotion';

/** Only the real chart fades in; price labels and chart data are never interpolated. */
export default function Ron1nChartTransition({ children }: { children: React.ReactNode }) {
  const reduced = useRon1nReducedMotion();
  const opacity = useRef(new Animated.Value(reduced ? 1 : 0.55)).current;

  useEffect(() => {
    if (reduced) {
      opacity.setValue(1);
      return;
    }
    const animation = Animated.timing(opacity, {
      toValue: 1,
      duration: Ron1nMotion.chart,
      easing: Ron1nMotion.easing,
      useNativeDriver: true,
      isInteraction: false,
    });
    animation.start();
    return () => animation.stop();
  }, [opacity, reduced]);

  return <Animated.View pointerEvents="none" style={{ opacity }}>{children}</Animated.View>;
}
