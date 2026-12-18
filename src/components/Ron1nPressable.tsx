import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, type PressableProps } from 'react-native';
import { Ron1nMotion, useRon1nReducedMotion } from '../hooks/useRon1nMotion';

type Props = PressableProps & {
  children: React.ReactNode;
};

export default function Ron1nPressable({
  children,
  style,
  onPressIn,
  onPressOut,
  disabled,
  ...props
}: Props) {
  const scale = useRef(new Animated.Value(1)).current;
  const reduceMotion = useRon1nReducedMotion();

  useEffect(() => {
    if (disabled || reduceMotion) {
      scale.stopAnimation();
      scale.setValue(1);
    }
    return () => scale.stopAnimation();
  }, [disabled, reduceMotion, scale]);

  const animate = (value: number, duration: number) => {
    if (reduceMotion || disabled) return;
    Animated.timing(scale, {
      toValue: value,
      duration,
      easing: Ron1nMotion.easing,
      useNativeDriver: true,
      isInteraction: false,
    }).start();
  };

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        {...props}
        disabled={disabled}
        onPressIn={(event) => {
          animate(0.985, Ron1nMotion.pressIn);
          onPressIn?.(event);
        }}
        onPressOut={(event) => {
          animate(1, Ron1nMotion.pressOut);
          onPressOut?.(event);
        }}
        style={style}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}
