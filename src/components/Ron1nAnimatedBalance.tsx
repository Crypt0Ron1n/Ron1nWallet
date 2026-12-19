import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleProp, Text, TextStyle } from 'react-native';
import { useRon1nReducedMotion } from '../hooks/useRon1nMotion';

type Props = {
  value: number | null;
  formatter: (value: number) => string;
  placeholder?: string;
  style?: StyleProp<TextStyle>;
};

/**
 * Rolls numerically from the previous value to the next over ~500ms rather
 * than snapping - the one place a financial value is animated, and only the
 * digits, never a loading placeholder or an unconfirmed/pending figure.
 * Falls back to an instant snap when reduced motion is requested or there
 * is no previous value to roll from (first load).
 */
export default function Ron1nAnimatedBalance({ value, formatter, placeholder = '— — —', style }: Props) {
  const reduceMotion = useRon1nReducedMotion();
  const animated = useRef(new Animated.Value(value ?? 0)).current;
  const [display, setDisplay] = useState<number | null>(value);
  const hadValue = useRef(value !== null);

  useEffect(() => {
    if (value === null) {
      setDisplay(null);
      hadValue.current = false;
      return;
    }

    if (!hadValue.current || reduceMotion) {
      animated.setValue(value);
      setDisplay(value);
      hadValue.current = true;
      return;
    }

    const id = animated.addListener(({ value: next }) => setDisplay(next));
    const animation = Animated.timing(animated, {
      toValue: value,
      duration: 550,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    animation.start();

    return () => {
      animation.stop();
      animated.removeListener(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, reduceMotion]);

  return <Text style={style}>{display === null ? placeholder : formatter(display)}</Text>;
}
