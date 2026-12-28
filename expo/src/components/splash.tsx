import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { thisApp } from '../apps/which';
import { feel, SPRING, timeline } from '../feel';
import { look } from '../look';
import { type } from '../theme';
import { AmericaName, AmericaTile } from './america/mark';
import { PrintedMark } from './marks';
import { DENIM } from './screen';
import { Texture } from './texture';
import { Txt } from './ui';

const HOLD = 950;
const LEAVE = 240;
const PRESS = 500;

/** An app’s opening screen: its own tile on its own ground. It passes by itself. Holding it chooses a person. */
export function Splash({ onDone, onChoose }: { onDone: () => void; onChoose: () => void }) {
  const app = thisApp();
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
    if (held) return;
    if (still) return timeline([[HOLD, () => done.current()]]);
    return timeline([
      [HOLD, () => leave.set(withTiming(0, { duration: LEAVE }))],
      [HOLD + LEAVE, () => done.current()],
    ]);
  }, [held, leave, still]);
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
  const l = look();
  const ground = l.paper ? <View style={[StyleSheet.absoluteFill, { backgroundColor: l.page }]} /> : (
    <Texture source={DENIM} style={StyleSheet.absoluteFill}>
      <LinearGradient colors={['rgba(5,12,34,0.42)', 'rgba(5,12,34,0.54)']} style={StyleSheet.absoluteFill} />
    </Texture>
  );
  return (
    <Animated.View accessibilityViewIsModal style={[StyleSheet.absoluteFill, { zIndex: 60 }, cover]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={app === 'login' ? 'Login.gov' : 'America'}
        accessibilityHint="Hold to choose a person"
        accessibilityActions={[{ name: 'longpress', label: 'Choose a person' }]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'longpress') choose.current();
        }}
        onPressIn={down}
        onPressOut={up}
        style={{ flex: 1 }}>
        {ground}
        {/* The tile sits at the centre of the screen, where the system's own splash drew the same one. */}
        <Animated.View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }, mark]}>
          <View style={{ width: 84, height: 84 }}>
            {app === 'login' ? <>
              <View style={{ borderRadius: 19, overflow: 'hidden' }}>
                <PrintedMark name="login" width={84} />
              </View>
              <View style={{ position: 'absolute', top: 84 + 22, left: (84 - 185) / 2 }}>
                <PrintedMark name="white" width={185} height={25} />
              </View>
            </> : <>
              <View style={{ borderRadius: 19, boxShadow: '0px 2px 4px rgba(13,20,36,0.10), 0px 12px 28px rgba(13,20,36,0.16)' }}>
                <AmericaTile size={84} />
              </View>
              <View style={{ position: 'absolute', top: 84 + 18, left: (84 - 200) / 2, width: 200, alignItems: 'center' }}>
                <AmericaName size={33} />
              </View>
            </>}
          </View>
        </Animated.View>
        <View style={{ flex: 1 }} />
        <View style={{ alignItems: 'center', paddingBottom: Math.max(insets.bottom, 14) + 14 }}>
          <Txt style={type(13, 18, 500, l.paper ? l.quiet : 'rgba(255,255,255,0.78)')}>Hold to choose a person</Txt>
        </View>
      </Pressable>
    </Animated.View>
  );
}
