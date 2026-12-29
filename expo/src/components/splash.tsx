import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, Extrapolation, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { feel, SPRING, timeline } from '../feel';
import { useFrame, useShort } from '../frame';
import { headline, look } from '../look';
import { useFeature } from '../store';
import { greetingSize, inks } from '../sun';
import { type } from '../theme';
import { AmericaTile, Flag } from './america/mark';
import { Sky, skyAt, useSky } from './america/sky';
import { ASK, askFlag } from './ask-dock';
import { Txt } from './ui';

const HOLD = 850;
/**
 * The flag's flight to where Home keeps it, between the words of the line to ask on. It lifts off gently and is set
 * down softly, and it is exactly in its place when the time is up, so Home's own flag can take over from it there.
 */
const FLIGHT = 440;
const GLIDE = Easing.bezier(0.3, 0, 0.1, 1);
/**
 * Home comes up around the flag as it is set down. The last fiftieth of the flight is two points long and takes a
 * twentieth of a second, so this screen starts to clear then, while its flag and Home's are as good as one. Home is
 * told a moment before that, while it is still covered, so its content can start from nothing.
 */
const REVEAL = 220;
const EARLY = 50;
const READY = 50;
/** The words under the tile go first, so the tile does not travel through them. */
const HUSH = 110;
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
 * America's opening screen: the flag, on the sky for the hour, and “Hello, America” under it, set as Home sets its
 * greeting to the person, which is what it turns into (Sahil, 2026-12-28). For someone signed in it is the sky Home
 * has from edge to edge, so the flag goes down to the line to ask on, between "Ask" and "anything", and Home is
 * simply there around it. It passes by itself. Holding it chooses a person.
 */
export function Splash({ settles, onSettled, onDone, onChoose }: Props) {
  const insets = useSafeAreaInsets();
  const { width, height } = useFrame();
  const short = useShort();
  const america = useFeature('americaFont');
  const still = useReducedMotion();
  const sky = useSky();
  const arrive = useSharedValue(0);
  const grown = useSharedValue(still ? 1 : 0);
  const settle = useSharedValue(0);
  const said = useSharedValue(1);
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
    // A press that came just as the words were going, and then let go: they are back while the tile waits again.
    if (settle.get() === 0) said.set(1);
    let end = () => {};
    const start = timeline([[HOLD - HUSH, () => {
      if (calls.current.settles) said.set(withTiming(0, { duration: HUSH }));
    }], [HOLD, () => {
      if (calls.current.settles) {
        settle.set(withTiming(1, { duration: FLIGHT, easing: GLIDE }));
        // Just before the flag is down, what is behind is told to arrive again, while it is still covered. Then, as the
        // flag lands, this screen clears from over it and Home comes up around the flag.
        const clear = FLIGHT - EARLY;
        end = timeline([[clear - READY, settled], [clear, () => leave.set(withTiming(0, { duration: REVEAL }))], [clear + REVEAL + 10, done]]);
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
  }, [held, leave, said, settle, still]);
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
  // The greeting, in the type and the two inks Home's has: the hello a little softer than who it is to.
  const size = greetingSize(width, short);
  const hello = height / 2 + TILE / 2 + 18;
  const soft = settles ? inks([skyAt(sky.sky, hello / height), skyAt(sky.sky, (hello + size + 6) / height)], l.night).soft : l.text;
  const to = askFlag(height, insets.bottom, word);
  // One thing makes the trip: the tile, which turns into the flag on the way. It comes down first and sweeps in
  // sideways at the end, so its path is a shallow curve and not a ruled line.
  const mover = useAnimatedStyle(() => ({
    opacity: Math.min(1, arrive.value * 1.6),
    transform: [
      { translateX: (to.x - width / 2) * Math.pow(settle.value, 1.5) },
      { translateY: (to.y - height / 2) * settle.value },
      { scale: (0.94 + 0.06 * arrive.value) * (1 + (ASK.flag / TILE - 1) * settle.value) },
    ],
  }));
  const tile = useAnimatedStyle(() => ({ opacity: interpolate(settle.value, [0.2, 0.62], [1, 0], Extrapolation.CLAMP) }));
  const flag = useAnimatedStyle(() => ({ opacity: interpolate(settle.value, [0.2, 0.62], [0, 1], Extrapolation.CLAMP) }));
  const words = useAnimatedStyle(() => ({ opacity: Math.min(1, arrive.value * 1.6) * said.value }));
  return (
    <Animated.View accessibilityViewIsModal style={[StyleSheet.absoluteFill, { zIndex: 60 }, cover]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Hello, America"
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
        <Animated.View style={[StyleSheet.absoluteFill, styles.middle, mover]}>
          <Animated.View style={[{ borderRadius: 19, boxShadow: '0px 2px 4px rgba(13,20,36,0.10), 0px 12px 28px rgba(13,20,36,0.16)' }, tile]}>
            <AmericaTile size={TILE} />
          </Animated.View>
          {/* The flag as the line to ask on has it, drawn at the tile's width so it is that flag exactly when it lands. */}
          <Animated.View style={[styles.flag, { left: width / 2 - TILE / 2, top: height / 2 - TILE / 3 }, flag]}>
            <Flag width={TILE} light={l.night} />
          </Animated.View>
        </Animated.View>
        {/* Never seen: it measures the word that stands before the flag in the line to ask on. */}
        <Txt aria-hidden onLayout={(e) => setWord(e.nativeEvent.layout.width)} style={[type(ASK.size, ASK.line, 400), styles.measure]}>Ask</Txt>
        <Animated.View style={[styles.words, { top: hello }, words]}>
          <Txt aria-hidden numberOfLines={1} style={[headline(size, size + 6, america), { color: ink }]}>
            <Txt style={{ color: soft, fontWeight: '600' }}>Hello, </Txt>
            America
          </Txt>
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
