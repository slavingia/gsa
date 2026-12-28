import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, Extrapolation, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { feel, timeline } from '../feel';
import { useArrival } from './motion';
import { Seal } from './ui';

type StampProps = { size?: number; fill: string; check: string; foil?: string; delay?: number; /** No sound or haptic, for moments nobody asked for. */ quiet?: boolean };

/** The seal landing on a card: it drops in oversized, hits, and sends out a ring. */
export function Stamp({ size = 50, fill, check, foil, delay = 0, quiet }: StampProps) {
  const still = useReducedMotion();
  const hit = useArrival('stamp', delay);
  const ring = useSharedValue(0);
  useEffect(() => {
    if (!still) ring.set(withDelay(delay + 90, withTiming(1, { duration: 560, easing: Easing.out(Easing.cubic) })));
    if (!quiet) return timeline([[delay + 100, () => feel('stamp', 'medium')]]);
  }, [ring, delay, quiet, still]);
  const seal = useAnimatedStyle(() => ({
    opacity: interpolate(hit.value, [0, 0.1], [0, 1], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(hit.value, [0, 1], [2.3, 1]) }, { rotate: `${interpolate(hit.value, [0, 1], [-22, 0])}deg` }],
  }));
  const wave = useAnimatedStyle(() => ({
    opacity: ring.value === 0 ? 0 : (1 - ring.value) * 0.6,
    transform: [{ scale: 0.7 + ring.value * 1.25 }],
  }));
  return (
    <View style={{ width: size, height: size }}>
      <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: fill }, wave]} />
      <Animated.View style={seal}>
        <Seal size={size} fill={fill} check={check} foil={foil} />
      </Animated.View>
    </View>
  );
}
