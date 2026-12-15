import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SPRING, timeline } from '../feel';
import { type } from '../theme';
import { Mark } from './marks';
import { DENIM } from './screen';
import { Texture } from './texture';
import { Txt } from './ui';

const HOLD = 950;
const LEAVE = 240;

/** What the app shows while it opens, whether the person opened it or another app did. */
export function Splash({ onDone }: { onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const arrive = useSharedValue(0);
  const leave = useSharedValue(1);
  useEffect(() => {
    arrive.set(withSpring(1, SPRING.rise));
    if (still) return timeline([[HOLD, onDone]]);
    return timeline([
      [HOLD, () => leave.set(withTiming(0, { duration: LEAVE }))],
      [HOLD + LEAVE, onDone],
    ]);
    // onDone is left out on purpose: it changes every render and must not restart the splash.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arrive, leave, still]);
  const cover = useAnimatedStyle(() => ({ opacity: leave.value }));
  const mark = useAnimatedStyle(() => ({ opacity: Math.min(1, arrive.value * 1.6), transform: [{ scale: 0.9 + 0.1 * arrive.value }] }));
  return (
    <Animated.View accessibilityViewIsModal style={[StyleSheet.absoluteFill, { zIndex: 60 }, cover]}>
      <Texture source={DENIM} style={{ flex: 1 }}>
        <LinearGradient colors={['rgba(5,12,34,0.42)', 'rgba(5,12,34,0.54)']} style={StyleSheet.absoluteFill} />
        <View style={{ paddingTop: Math.max(insets.top, 10), alignItems: 'center' }}>
          <View style={{ height: 26, paddingHorizontal: 13, borderRadius: 13, backgroundColor: 'rgba(6,11,26,0.78)', justifyContent: 'center' }}>
            <Txt style={type(11.5, 16, 600, '#FFFFFF')}>Concept, sample data</Txt>
          </View>
        </View>
        <Animated.View accessible accessibilityRole="image" accessibilityLabel="Login.gov" style={[{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 22, paddingBottom: 40 }, mark]}>
          <View style={{ borderRadius: 19, overflow: 'hidden' }}>
            <Mark name="login" width={84} />
          </View>
          <Mark name="loginWhite" width={185} height={25} />
        </Animated.View>
      </Texture>
    </Animated.View>
  );
}
