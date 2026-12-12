import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Rect } from 'react-native-svg';

import { Button } from '../components/glass';
import { Screen } from '../components/screen';
import { Intro, Seal, Sheet, Txt } from '../components/ui';
import { feel } from '../feel';
import { useShowing } from '../store';
import { C, type } from '../theme';

const N = 29;
/** Seconds a code lasts. */
const LIFE = 60;

/** A code-shaped placeholder. It is drawn from random squares and does not scan. */
function Placeholder({ seed, size = 216 }: { seed: number; size?: number }) {
  const cells = useMemo(() => {
    let s = seed;
    const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    const inFinder = (x: number, y: number) => (x < 8 && y < 8) || (x >= N - 8 && y < 8) || (x < 8 && y >= N - 8);
    const out: [number, number][] = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!inFinder(x, y) && rnd() > 0.52) out.push([x, y]);
    return out;
  }, [seed]);
  const finder = (x: number, y: number) => (
    <>
      <Rect x={x} y={y} width={7} height={7} fill={C.ink} />
      <Rect x={x + 1} y={y + 1} width={5} height={5} fill="#FFFFFF" />
      <Rect x={x + 2} y={y + 2} width={3} height={3} fill={C.ink} />
    </>
  );
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${N} ${N}`}>
      {cells.map(([x, y]) => (
        <Rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill={C.ink} />
      ))}
      {finder(0, 0)}
      {finder(N - 7, 0)}
      {finder(0, N - 7)}
    </Svg>
  );
}

export default function Present() {
  const { what, shown, all } = useShowing();
  const [seed, setSeed] = useState(20261211);
  const [left, setLeft] = useState(LIFE - 2);
  const life = useSharedValue((LIFE - 2) / LIFE);
  const fresh = useSharedValue(1);
  const light = useSharedValue(0);
  const swap = useRef<ReturnType<typeof setTimeout> | null>(null);
  const remaining = useRef(LIFE - 2);

  // The bar is information, not decoration, so it keeps moving for people who have asked for less motion.
  const drain = useCallback(
    (from: number) => {
      life.set(from);
      life.set(withTiming(0, { duration: from * LIFE * 1000, easing: Easing.linear, reduceMotion: ReduceMotion.Never }));
    },
    [life],
  );

  /** Swaps in a new code: the old one dips out, the new one comes up. */
  const renew = useCallback(() => {
    fresh.set(withSequence(withTiming(0, { duration: 140 }), withTiming(1, { duration: 280, easing: Easing.out(Easing.cubic) })));
    swap.current = setTimeout(() => setSeed((s) => s + 7919), 140);
    remaining.current = LIFE;
    setLeft(LIFE);
    drain(1);
    feel('tick', 'light');
  }, [fresh, drain]);

  useEffect(() => {
    drain((LIFE - 2) / LIFE);
    // A band of light crosses the code every few seconds: a live code moves, a screenshot of one cannot.
    light.set(withRepeat(withSequence(withDelay(2400, withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.quad) })), withTiming(0, { duration: 0 })), -1));
    // Once a second the count goes down, and at zero the code renews itself.
    const tick = setInterval(() => {
      remaining.current -= 1;
      if (remaining.current <= 0) renew();
      else setLeft(remaining.current);
    }, 1000);
    return () => {
      clearInterval(tick);
      if (swap.current) clearTimeout(swap.current);
    };
  }, [drain, light, renew]);

  const code = useAnimatedStyle(() => ({ opacity: 0.2 + 0.8 * fresh.value, transform: [{ scale: 0.96 + 0.04 * fresh.value }] }));
  const bar = useAnimatedStyle(() => ({ width: `${life.value * 100}%` }));
  const sheen = useAnimatedStyle(() => ({ opacity: light.value === 0 ? 0 : 1, transform: [{ translateX: -160 + light.value * 640 }, { rotate: '20deg' }] }));

  return (
    <Screen
      title="Show this code"
      nav="back"
      lead="Each showing is logged in Activity."
      actions={
        <>
          <Button primary label="Done" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} sound="back" />
          <Button label="See what they see" onPress={() => router.push('/check')} />
        </>
      }>
      <Intro>Any phone camera can scan it.</Intro>
      <Sheet mt={16} style={{ alignItems: 'center', paddingTop: 20, paddingBottom: 18 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Sample code. It does not scan. Press for a new one." onPress={renew}>
          <Animated.View style={code}>
            <Placeholder seed={seed} />
          </Animated.View>
        </Pressable>
        <View style={{ width: 216, height: 3, borderRadius: 1.5, backgroundColor: '#E3E8F0', marginTop: 12, overflow: 'hidden' }}>
          <Animated.View style={[{ height: 3, borderRadius: 1.5, backgroundColor: C.blue }, bar]} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 }}>
          <Seal size={22} fill={C.green} />
          <Txt style={type(17, 22, 600)}>{what}</Txt>
        </View>
        <Txt style={[type(13.5, 18, 400, C.ink2), { marginTop: 2, fontVariant: ['tabular-nums'] }]}>
          {shown}
          {all ? '' : ' only'} · new code in {Math.floor(Math.max(0, left) / 60)}:{String(Math.max(0, left) % 60).padStart(2, '0')}
        </Txt>
        <Animated.View style={[{ position: 'absolute', top: -60, left: 0, width: 70, height: 460, pointerEvents: 'none' }, sheen]}>
          <LinearGradient colors={['rgba(120,170,255,0)', 'rgba(120,170,255,0.16)', 'rgba(120,170,255,0)']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
        </Animated.View>
      </Sheet>
    </Screen>
  );
}
