import { LinearGradient } from 'expo-linear-gradient';
import { Redirect, router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Rect } from 'react-native-svg';

import { Button } from '../components/glass';
import { Contactless } from '../components/officer';
import { Tap } from '../components/motion';
import { Screen } from '../components/screen';
import { Intro, Seal, Sheet, Txt } from '../components/ui';
import { feel } from '../feel';
import { useShort } from '../frame';
import { closeFlow } from '../navigation';
import { CODE_SECONDS, renewCode, useShowing } from '../store';
import { C, type } from '../theme';

const N = 29;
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
    <Svg aria-hidden width={size} height={size} viewBox={`0 0 ${N} ${N}`}>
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
  const short = useShort();
  const size = short ? 174 : 216;
  const { showing, left } = useShowing();
  const [seed, setSeed] = useState(20261211);
  const still = useReducedMotion();
  const life = useSharedValue(1);
  const fresh = useSharedValue(1);
  const light = useSharedValue(0);
  const swap = useRef<ReturnType<typeof setTimeout> | null>(null);
  const checkpoint = showing?.checkpoint;
  const tap = checkpoint === 'Tap';
  const expiresAt = showing?.expiresAt;
  const renew = useCallback(() => {
    if (swap.current) clearTimeout(swap.current);
    if (!still) fresh.set(withSequence(withTiming(0, { duration: 140 }), withTiming(1, { duration: 280, easing: Easing.out(Easing.cubic) })));
    swap.current = setTimeout(() => setSeed((s) => s + 7919), still ? 0 : 140);
    renewCode();
    feel('tick', 'light');
  }, [fresh, still]);

  useEffect(() => {
    if (expiresAt && !left && !tap) renew();
  }, [expiresAt, left, renew, tap]);
  useEffect(() => {
    if (!expiresAt || still) return;
    const duration = Math.max(0, expiresAt - Date.now());
    life.set(duration / (CODE_SECONDS * 1000));
    life.set(withTiming(0, { duration, easing: Easing.linear }));
  }, [expiresAt, life, still]);
  useEffect(() => {
    if (!still) light.set(withRepeat(withSequence(withDelay(2400, withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.quad) })), withTiming(0, { duration: 0 })), -1));
    return () => {
      if (swap.current) clearTimeout(swap.current);
    };
  }, [light, still]);

  const code = useAnimatedStyle(() => ({ opacity: 0.2 + 0.8 * fresh.value, transform: [{ scale: 0.96 + 0.04 * fresh.value }] }));
  const bar = useAnimatedStyle(() => ({ width: `${(still ? left / CODE_SECONDS : life.value) * 100}%` }));
  const sheen = useAnimatedStyle(() => ({ opacity: light.value === 0 ? 0 : 1, transform: [{ translateX: -160 + light.value * 640 }, { rotate: '20deg' }] }));

  if (!showing) return <Redirect href="/" />;
  const { what, shown, all } = showing;
  return (
    <Screen
      title={tap ? 'Tap complete' : checkpoint ? 'Show at TSA' : 'Show this code'}
      nav="back"
      lead={checkpoint ? 'Only your wallet logs this sample check.' : 'Each showing is logged in Activity.'}
      actions={
        <>
          {checkpoint ? <Button primary label="See the officer’s reader" onPress={() => router.replace('/check')} /> : null}
          <Button primary={!checkpoint} label="Done" onPress={closeFlow} sound="back" />
          {checkpoint ? null : <Button label="See what they see" onPress={() => router.replace('/check')} />}
        </>
      }>
      <Intro>{tap ? 'Sample tap. No NFC signal was sent.' : 'This sample code doesn’t scan. Tap to renew it.'}</Intro>
      <Sheet mt={short ? 10 : 16} style={{ alignItems: 'center', paddingTop: short ? 14 : 20, paddingBottom: short ? 12 : 18, paddingHorizontal: 14 }}>
        {tap ? <Contactless size={size} /> : <Tap sound={null} hap={null} accessibilityRole="button" accessibilityLabel="Sample code. It does not scan. Press for a new one." onPress={renew}>
          <Animated.View style={code}>
            <Placeholder seed={seed} size={size} />
          </Animated.View>
        </Tap>}
        <View style={{ width: size, height: 3, borderRadius: 1.5, backgroundColor: '#E3E8F0', marginTop: 12, overflow: 'hidden' }}>
          <Animated.View style={[{ height: 3, borderRadius: 1.5, backgroundColor: C.blue }, bar]} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 }}>
          <Seal size={22} fill={C.green} />
          <Txt style={type(17, 22, 600)}>{what}</Txt>
        </View>
        <Txt style={[type(14, 19, 400, C.ink2), { marginTop: 2, textAlign: 'center' }]}>{shown}{all ? '' : ' only'}</Txt>
        <Txt style={[type(13, 18, 600, C.blue), { marginTop: 4, fontVariant: ['tabular-nums'] }]}>
          {tap ? (left ? `Check expires in ${left}s` : 'Check expired') : `New code in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}
        </Txt>
        <Animated.View style={[{ position: 'absolute', top: -60, left: 0, width: 70, height: 460, pointerEvents: 'none' }, sheen]}>
          <LinearGradient colors={['rgba(120,170,255,0)', 'rgba(120,170,255,0.16)', 'rgba(120,170,255,0)']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
        </Animated.View>
      </Sheet>
    </Screen>
  );
}
