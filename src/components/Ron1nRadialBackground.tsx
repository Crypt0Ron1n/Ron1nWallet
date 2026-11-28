import React from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Defs, RadialGradient, Stop, Rect } from 'react-native-svg';

import { Ron1nGradients } from '../theme/ron1nTheme';

/**
 * Shared page background: a true radial gradient (center obsidian, edge
 * abyss), matching the reference's `radial-gradient(circle at 50% 0%, ...)`.
 * `expo-linear-gradient` has no radial mode, so this uses `react-native-svg`
 * (already a project dependency) instead of adding a new one. Stops live in
 * Ron1nGradients.sapphireRadialStops - never redefined here.
 */
export default function Ron1nRadialBackground() {
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
      <Defs>
        <RadialGradient id="ron1nRadialBg" cx="50%" cy="0%" r="85%">
          {Ron1nGradients.sapphireRadialStops.map((stop) => (
            <Stop key={stop.offset} offset={stop.offset} stopColor={stop.color} />
          ))}
        </RadialGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" fill="url(#ron1nRadialBg)" />
    </Svg>
  );
}
