import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { Extrapolation, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { feel, SPRING, timeline } from '../feel';
import { useFrame } from '../frame';
import { look } from '../look';
import { type } from '../theme';
import { AmericaName, AmericaTile, Flag } from './america/mark';
import { Sky, useSky } from './america/sky';
import { ASK, askFlag } from './ask-dock';
import { Txt } from './ui';

const HOLD = 1050;
/** The flag on its way to where Home keeps it: between the words of the line to ask on. */
const SETTLE = 340;
const LEAVE = 240;
const PRESS = 500;
const TILE = 84;

type Props = {
  /** Home is behind this, and this is on Home's sky: the flag is set down in Home's line to ask on. Otherwise the opening screen is plain, and fades. */
  settles: boolean;
  /** They are in place: what is behind may start to arrive. */
  onSettled: () => void;
  onDone: () => void;
  onChoose: () => void;
};

/**
 * America's opening screen: the flag, on the sky for the hour. For someone signed in it is the sky Home has from
 * edge to edge, so the flag goes down to the line to ask on, between "Ask" and "anything", and Home is simply
 * there around it. It passes by itself. Holding it chooses a person.
 */
export function Splash({ settles, onSettled, onDone, onChoose }: Props) {
  const insets = useSafeAreaInsets();
  const { width, height } = useFrame();
  const still = useReducedMotion();
  const sky = useSky();
  const arrive = useSharedValue(0);
  const grown = useSharedValue(still ? 1 : 0);
  const settle = useSharedValue(0);
  const leave = useSharedValue(1);
  // How wide "Ask" is drawn on this phone, which is what puts the flag where it is in that line.
  const [word, setWord] = useState(30);
  const [held, setHeld] = useState(false);
  const press = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const calls = useRef({ settles, onSettled, onDone, onChoose });
  useEffect(() => {
    calls.current = { settles, onSettled, onDone, onChoose };
  });
  useEffect(() => {
    arrive.set(withSpring(1, SPRING.rise));
    if (!still) grown.set(withSpring(1, SPRING.sky));
  }, [arrive, grown, still]);
  useEffect(() => {
    if (held) return;
    const settled = () => calls.current.onSettled();
    const done = () => calls.current.onDone();
    if (still) return timeline([[HOLD, settled], [HOLD, done]]);
    let end = () => {};
    const start = timeline([[HOLD, () => {
      if (calls.current.settles) {
        settle.set(withSpring(1, SPRING.rise));
        end = timeline([[SETTLE, settled], [SETTLE + 60, () => leave.set(withTiming(0, { duration: 120 }))], [SETTLE + 190, done]]);
      } else {
        settled();
        leave.set(withTiming(0, { duration: LEAVE }));
        end = timeline([[LEAVE, done]]);
      }
    }]]);
    return () => {
      start();
      end();
    };
  }, [held, leave, settle, still]);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const key = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'p' && !e.metaKey && !e.ctrlKey && !e.altKey) calls.current.onChoose();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  useEffect(() => () => clearTimeout(press.current), []);
  const pick = () => {
    feel('select', 'medium');
    calls.current.onChoose();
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

  const l = look();
  const cover = useAnimatedStyle(() => ({ opacity: leave.value }));
  // Home's own sky, where Home has it.
  const above = useAnimatedStyle(() => ({ opacity: Math.min(1, grown.value * 1.4) }));
  // Words on the sky are in the ink every colour of it takes: white at night, ink by day.
  const ink = settles && l.night ? '#FFFFFF' : l.title;
  const to = askFlag(height, insets.bottom, word);
  const tile = useAnimatedStyle(() => ({
    opacity: Math.min(1, arrive.value * 1.6) * interpolate(settle.value, [0.6, 0.92], [1, 0], Extrapolation.CLAMP),
    transform: [
      { translateX: (to.x - width / 2) * settle.value },
      { translateY: (to.y - height / 2) * settle.value },
      { scale: (0.94 + 0.06 * arrive.value) * (1 + (ASK.flag / TILE - 1) * settle.value) },
    ],
  }));
  const flag = useAnimatedStyle(() => ({ opacity: interpolate(settle.value, [0.6, 0.92], [0, 1], Extrapolation.CLAMP) }));
  const words = useAnimatedStyle(() => ({ opacity: Math.min(1, arrive.value * 1.6) * interpolate(settle.value, [0, 0.3], [1, 0], Extrapolation.CLAMP) }));
  return (
    <Animated.View accessibilityViewIsModal style={[StyleSheet.absoluteFill, { zIndex: 60 }, cover]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="America"
        accessibilityHint="Hold to choose a person"
        accessibilityActions={[{ name: 'longpress', label: 'Choose a person' }]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'longpress') calls.current.onChoose();
        }}
        onPressIn={down}
        onPressOut={up}
        style={{ flex: 1, overflow: 'hidden', backgroundColor: l.page }}>
        {settles ? (
          <Animated.View style={[StyleSheet.absoluteFill, above]}>
            <Sky sky={sky.sky} />
          </Animated.View>
        ) : null}
        {/* The tile starts at the centre of the screen, where the system's own splash drew the same one. */}
        <Animated.View style={[StyleSheet.absoluteFill, styles.middle, tile]}>
          <View style={{ borderRadius: 19, boxShadow: '0px 2px 4px rgba(13,20,36,0.10), 0px 12px 28px rgba(13,20,36,0.16)' }}>
            <AmericaTile size={TILE} />
          </View>
        </Animated.View>
        <Animated.View style={[styles.flag, { left: to.x - ASK.flag / 2, top: to.y - ASK.flag / 3 }, flag]}>
          <Flag width={ASK.flag} light={l.night} />
        </Animated.View>
        {/* Never seen: it measures the word that stands before the flag in the line to ask on. */}
        <Txt aria-hidden onLayout={(e) => setWord(e.nativeEvent.layout.width)} style={[type(ASK.size, ASK.line, 400), styles.measure]}>Ask</Txt>
        <Animated.View style={[styles.words, { top: height / 2 + TILE / 2 + 18 }, words]}>
          <AmericaName size={33} color={ink} />
        </Animated.View>
        <View style={{ flex: 1 }} />
        <Animated.View style={[{ alignItems: 'center', paddingBottom: Math.max(insets.bottom, 14) + 8 }, words]}>
          <Txt style={type(13, 18, 500, settles ? ink : l.quiet)}>Hold to choose a person</Txt>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  middle: { alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' },
  flag: { position: 'absolute', pointerEvents: 'none' },
  measure: { position: 'absolute', left: 0, top: 0, opacity: 0, pointerEvents: 'none' },
  words: { position: 'absolute', left: 0, right: 0, alignItems: 'center', pointerEvents: 'none' },
});
