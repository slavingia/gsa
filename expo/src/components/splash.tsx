import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { feel, SPRING, timeline } from '../feel';
import { type } from '../theme';
import { UNLOCK } from '../unlock';
import { Mark, PrintedMark, type Emblem } from './marks';
import { DENIM } from './screen';
import { Texture } from './texture';
import { Txt } from './ui';

const HOLD = 950;
const LEAVE = 240;
const PRESS = 500;
const BLUE = '#0A6FC2';
const AGENCIES: Emblem[] = ['ssa', 'va', 'irs', 'state'];

export function Splash({ wait, onDone, onChoose }: { wait: boolean; onDone: () => void; onChoose: () => void }) {
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const arrive = useSharedValue(0);
  const leave = useSharedValue(1);
  const [held, setHeld] = useState(false);
  const press = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const done = useRef(onDone);
  const choose = useRef(onChoose);
  useEffect(() => {
    done.current = onDone;
    choose.current = onChoose;
  });
  useEffect(() => {
    arrive.set(withSpring(1, SPRING.rise));
  }, [arrive]);
  useEffect(() => {
    if (wait || held) return;
    if (still) return timeline([[HOLD, () => done.current()]]);
    return timeline([
      [HOLD, () => leave.set(withTiming(0, { duration: LEAVE }))],
      [HOLD + LEAVE, () => done.current()],
    ]);
  }, [wait, held, leave, still]);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const key = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'p' && !e.metaKey && !e.ctrlKey && !e.altKey) choose.current();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  useEffect(() => () => clearTimeout(press.current), []);
  const pick = () => {
    feel('select', 'medium');
    choose.current();
  };
  const go = () => {
    if (still) return done.current();
    leave.set(withTiming(0, { duration: LEAVE }));
    clearTimeout(press.current);
    press.current = setTimeout(() => done.current(), LEAVE);
  };
  const down = () => {
    setHeld(true);
    clearTimeout(press.current);
    press.current = setTimeout(pick, PRESS);
  };
  const up = () => {
    clearTimeout(press.current);
    setHeld(false);
  };
  const cover = useAnimatedStyle(() => ({ opacity: leave.value }));
  const mark = useAnimatedStyle(() => ({ opacity: Math.min(1, arrive.value * 1.6), transform: [{ scale: 0.94 + 0.06 * arrive.value }] }));
  // Both screens sit on the wallet's denim, darkened so white type and the blue buttons read on it.
  const denim = (
    <Texture source={DENIM} style={StyleSheet.absoluteFill}>
      <LinearGradient colors={['rgba(5,12,34,0.42)', 'rgba(5,12,34,0.54)']} style={StyleSheet.absoluteFill} />
    </Texture>
  );
  if (wait) {
    return (
      <Animated.View accessibilityViewIsModal style={[StyleSheet.absoluteFill, { zIndex: 60 }, cover]}>
        {denim}
        <Animated.View style={[{ flex: 1, justifyContent: 'center', paddingHorizontal: 28 }, mark]}>
          <View accessible accessibilityRole="header" accessibilityLabel="Login.gov" style={{ alignItems: 'center', marginBottom: 40 }}>
            <PrintedMark name="white" width={252} height={34} />
          </View>
          <Choice primary label="Sign in" about={`Use ${UNLOCK} on this phone. No password to type.`} onPress={go} onHold={pick} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, marginVertical: 18 }}>
            <View style={{ flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.28)' }} />
            <Txt style={type(14, 18, 500, 'rgba(255,255,255,0.78)')}>or</Txt>
            <View style={{ flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.28)' }} />
          </View>
          <Choice label="Create an account" about="One account for" onPress={go} onHold={pick} />
          <View accessible accessibilityRole="image" accessibilityLabel="Social Security, Veterans Affairs, the IRS and the State Department" style={{ flexDirection: 'row', justifyContent: 'center', gap: 18, marginTop: 14 }}>
            {AGENCIES.map((name) => (
              <Mark key={name} name={name} size={46} />
            ))}
          </View>
        </Animated.View>
        <View style={{ alignItems: 'center', paddingHorizontal: 28, paddingBottom: Math.max(insets.bottom, 14) + 14 }}>
          <Txt style={[type(13, 18, 500, 'rgba(255,255,255,0.78)'), { textAlign: 'center' }]}>Hold either button to choose a person</Txt>
        </View>
      </Animated.View>
    );
  }
  return (
    <Animated.View accessibilityViewIsModal style={[StyleSheet.absoluteFill, { zIndex: 60 }, cover]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Login.gov"
        accessibilityHint="Hold to choose a person"
        accessibilityActions={[{ name: 'longpress', label: 'Choose a person' }]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'longpress') choose.current();
        }}
        onPressIn={down}
        onPressOut={up}
        style={{ flex: 1 }}>
        {denim}
        {/* The tile sits at the centre of the screen, where the system's own splash drew the same one. */}
        <Animated.View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }, mark]}>
          <View style={{ width: 84, height: 84 }}>
            <View style={{ borderRadius: 19, overflow: 'hidden' }}>
              <PrintedMark name="login" width={84} />
            </View>
            <View style={{ position: 'absolute', top: 84 + 22, left: (84 - 185) / 2 }}>
              <PrintedMark name="white" width={185} height={25} />
            </View>
          </View>
        </Animated.View>
        <View style={{ flex: 1 }} />
        <View style={{ alignItems: 'center', paddingBottom: Math.max(insets.bottom, 14) + 14 }}>
          <Txt style={type(13, 18, 500, 'rgba(255,255,255,0.78)')}>Hold to choose a person</Txt>
        </View>
      </Pressable>
    </Animated.View>
  );
}

function Choice({ primary, label, about, onPress, onHold }: { primary?: boolean; label: string; about: string; onPress: () => void; onHold: () => void }) {
  return (
    <View style={{ gap: 12 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint="Hold to choose a person"
        accessibilityActions={[{ name: 'longpress', label: 'Choose a person' }]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'longpress') onHold();
        }}
        delayLongPress={PRESS}
        onLongPress={onHold}
        onPress={onPress}
        style={({ pressed }) => ({
          height: 56, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
          backgroundColor: primary ? BLUE : 'transparent', borderWidth: primary ? 0 : 2, borderColor: BLUE, opacity: pressed ? 0.82 : 1,
        })}>
        <Txt style={type(18, 24, 700, '#FFFFFF')}>{label}</Txt>
      </Pressable>
      <Txt style={[type(14, 20, 400, 'rgba(255,255,255,0.82)'), { textAlign: 'center' }]}>{about}</Txt>
    </View>
  );
}
