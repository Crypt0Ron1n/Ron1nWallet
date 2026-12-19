import { createContext, createElement, useContext, useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Easing } from 'react-native';

/** Central motion vocabulary; financial values and security state are never animated. */
export const Ron1nMotion = {
  pressIn: 100,
  pressOut: 180,
  selection: 220,
  screen: 220,
  chart: 180,
  easing: Easing.bezier(0.22, 1, 0.36, 1),
} as const;

/** Start conservatively until the platform preference is known. */
const ReducedMotionContext = createContext(true);

export function Ron1nMotionProvider({ children }: { children: ReactNode }) {
  const [reduceMotion, setReduceMotion] = useState(true);

  useEffect(() => {
    let active = true;
    let receivedEvent = false;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (value) => {
      receivedEvent = true;
      if (active) setReduceMotion(value);
    });
    AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (active && !receivedEvent) setReduceMotion(value);
    }).catch(() => {
      // If the preference cannot be read, keep motion disabled.
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  return createElement(ReducedMotionContext.Provider, { value: reduceMotion }, children);
}

export function useRon1nReducedMotion() {
  return useContext(ReducedMotionContext);
}
