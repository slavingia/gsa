// A shooting star over Home, once in a while, in the dark of the night (Sahil, 2026-12-29: “maybe have shooting
// stars too every once in a while”). A thin streak that falls across a corner of the sky and is gone in under a
// second. It passes behind everything on the screen, only on Home, only with the `shootingStars` flag on, and never
// with Reduce Motion. Its ways down, its shape and its timing are in src/shooting.ts.
import { useIsFocused } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { falling, FALLS, FIRST, LASTS, LONG, TAIL, THIN, WAITS } from '../../shooting';

// When the next one may fall, on the clock, and how many have. They are kept outside the screen so that coming
// back to Home does not bring one every time, and so that each takes the next way down.
let next = 0;
let fallen = 0;

const TAILS = Array.from({ length: TAIL }, (_, i) => i);
const HEAD = 2.5;

/**
 * `floor` is where the open sky ends on the screen, at the top of the line to ask on, and `top` is the top of its
 * safe area. `on` says the sky is dark enough to see one.
 */
export function ShootingStars({ width, floor, top, on }: { width: number; floor: number; top: number; on: boolean }) {
  const focused = useIsFocused();
  const t = useSharedValue(0);
  const way = useSharedValue(0);
  useEffect(() => {
    if (!focused || !on) return;
    let timer: ReturnType<typeof setTimeout>;
    const fall = () => {
      const wait = WAITS[fallen % WAITS.length];
      way.set(fallen % FALLS.length);
      fallen += 1;
      next = Date.now() + wait;
      t.set(0);
      t.set(withTiming(1, { duration: LASTS, easing: Easing.linear }));
      timer = setTimeout(fall, wait);
    };
    const now = Date.now();
    if (!next) next = now + FIRST;
    timer = setTimeout(fall, Math.max(next - now, 900));
    return () => {
      clearTimeout(timer);
      cancelAnimation(t);
      t.set(0);
    };
  }, [focused, on, t, way]);
  const star = useAnimatedStyle(() => {
    const at = falling(way.value, t.value, width, floor, top);
    return { opacity: at.clear, transform: [{ translateX: at.x }, { translateY: at.y }, { rotate: `${at.turn}rad` }] };
  });
  const streak = useAnimatedStyle(() => {
    const part = Math.max(falling(way.value, t.value, width, floor, top).long / LONG, 0.001);
    // It is drawn at its longest and scaled from the head's end, so it grows and shrinks behind the head.
    return { transform: [{ translateX: (LONG * (1 - part)) / 2 }, { scaleX: part }] };
  });
  // The star is a point at its head with the streak behind it, so one turn about that point aims it down its way.
  return (
    <Animated.View aria-hidden style={[{ position: 'absolute', left: 0, top: 0, width: 0, height: 0, opacity: 0, pointerEvents: 'none' }, star]}>
      <Animated.View style={[{ position: 'absolute', left: -LONG, top: -THIN / 2, width: LONG, height: THIN }, streak]}>
        {TAILS.map((k) => (
          // Each piece of the streak is fainter than the one nearer the head.
          <View key={k} style={{ position: 'absolute', right: (k * LONG) / TAIL, top: 0, width: LONG / TAIL + 0.5, height: THIN, backgroundColor: '#F4F1EA', opacity: 0.9 * Math.pow(1 - k / TAIL, 1.8) }} />
        ))}
      </Animated.View>
      <View style={{ position: 'absolute', left: -HEAD / 2, top: -HEAD / 2, width: HEAD, height: HEAD, borderRadius: HEAD / 2, backgroundColor: '#FFFFFF', boxShadow: '0px 0px 4px 1px rgba(244,241,234,0.8)' }} />
    </Animated.View>
  );
}
