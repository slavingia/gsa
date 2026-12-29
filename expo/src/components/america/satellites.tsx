// Now and then a line of satellites crosses Home's night sky, small and faint and slow, and always climbing (Sahil,
// 2026-12-29: “very subtle weather effects like Starlink satellites every once in a while”, then “Make satellites go
// up not down too at night they’re human made”). It passes behind everything on the screen, only at night, only with
// the `satellites` flag on, and never with Reduce Motion. Its shape, its ways across and its timing are in
// src/satellites.ts.
import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { APART, BETWEEN, COUNT, DOT, FIRST, LIGHT, PASS, passing } from '../../satellites';

// When the next train may start, on the clock. It is kept outside the screen so that coming back to Home does not
// send one across every time: a pass is something a person happens to catch.
let next = 0;

const DOTS = Array.from({ length: COUNT }, (_, i) => i);

/**
 * `floor` is where the open sky ends on the screen, at the top of the line to ask on. `wait` is how long the first
 * train holds off after Home shows when something else has the sky first, in milliseconds.
 */
export function Satellites({ width, floor, wait }: { width: number; floor: number; wait?: number }) {
  const focused = useIsFocused();
  const t = useSharedValue(0);
  const [way, setWay] = useState(0);
  // Only the first train of a visit waits, so what was asked when Home first showed is what counts.
  const [first] = useState(wait ?? FIRST);
  useEffect(() => {
    if (!focused) return;
    let timer: ReturnType<typeof setTimeout>;
    const pass = () => {
      next = Date.now() + PASS + BETWEEN;
      setWay((n) => n + 1);
      t.set(0);
      t.set(withTiming(1, { duration: PASS, easing: Easing.linear }));
      timer = setTimeout(pass, PASS + BETWEEN);
    };
    const now = Date.now();
    if (!next) next = now + first;
    timer = setTimeout(pass, Math.max(next - now, 900));
    return () => {
      clearTimeout(timer);
      cancelAnimation(t);
      t.set(0);
    };
  }, [focused, first, t]);
  const style = useAnimatedStyle(() => {
    const at = passing(way, t.value, width, floor);
    return { opacity: at.clear, transform: [{ translateX: at.x }, { translateY: at.y }, { rotate: `${at.turn}rad` }] };
  });
  // The train is a point at its head with the rest strung out behind it, so one turn about that point aims it.
  return (
    <Animated.View aria-hidden style={[{ position: 'absolute', left: 0, top: 0, width: 0, height: 0, pointerEvents: 'none' }, style]}>
      {DOTS.map((i) => (
        <View
          key={i}
          style={{ position: 'absolute', left: -i * APART - DOT / 2, top: -DOT / 2, width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: '#F4F1EA', opacity: LIGHT[i], boxShadow: '0px 0px 3px rgba(244,241,234,0.5)' }}
        />
      ))}
    </Animated.View>
  );
}
