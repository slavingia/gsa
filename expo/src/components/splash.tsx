import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, Extrapolation, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { feel, SPRING, timeline } from '../feel';
import { useFrame, useShort } from '../frame';
import { greetingType, look } from '../look';
import { GREETING, greetingSize, HELLO, helloTop, inks } from '../sun';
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
/** The line about holding goes first: the tab bar is about to stand where it is. */
const HUSH = 110;
const LEAVE = 240;
const PRESS = 500;
const TILE = HELLO.tile;

type Props = {
  /** Home is behind this, and this is on Home's sky: the flag is set down in Home's line to ask on. Otherwise the opening screen fades. */
  settles: boolean;
  /**
   * The welcome is behind this, on the same sky, with its own words where these are. So this is on that sky too, and
   * when it fades the sky and the words stay as they are. Without Home or the welcome behind it the opening is plain.
   */
  welcomes?: boolean;
  /** Home's greeting, when Home is behind this: its first line and who it is to. The words here travel to it and turn into it. */
  greeting?: readonly [string, string];
  /** They are in place: what is behind may start to arrive. */
  onSettled: () => void;
  onDone: () => void;
  onChoose: () => void;
};

/**
 * America's opening screen: “Hello, America” over the flag, on the sky for the hour. The words are set as Home sets
 * its greeting to the person: the serif, in one regular weight, the hello a little softer than who it is to (Sahil,
 * 2026-12-29). For someone signed in it is the sky Home has from edge to edge, and the two part: the flag goes down
 * to the line to ask on, between "Ask" and "anything", and the words go up to the top left, where the one line
 * becomes Home's two and America becomes the person's name. Home is simply there around them. It passes by itself.
 * Holding it chooses a person.
 */
export function Splash({ settles, welcomes, greeting, onSettled, onDone, onChoose }: Props) {
  const insets = useSafeAreaInsets();
  const { width, height } = useFrame();
  const short = useShort();
  const still = useReducedMotion();
  const sky = useSky();
  const arrive = useSharedValue(0);
  const grown = useSharedValue(still ? 1 : 0);
  const settle = useSharedValue(0);
  const said = useSharedValue(1);
  const leave = useSharedValue(1);
  // How wide "Ask" is drawn on this phone, which is what puts the flag where it is in that line.
  const [word, setWord] = useState(30);
  // How wide the greeting is drawn, and its last word: what centres the two words as one line, and how far each goes.
  const [wide, setWide] = useState({ all: 0, last: 0 });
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
  const measure = (which: 'all' | 'last', to: number) => setWide((was) => (was[which] === to ? was : { ...was, [which]: to }));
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
  // Home's sky, or the welcome's, is behind the words.
  const skied = settles || !!welcomes;
  // Words on the sky are in the ink every colour of it takes: white at night, ink by day.
  const ink = skied && l.night ? '#FFFFFF' : l.title;
  // The greeting, in the type and the two inks Home's has: the hello a little softer than who it is to. It stands over
  // the tile, so when the two part, the words go up and the flag goes down and neither crosses the other.
  const size = greetingSize(width, short);
  const line = size + 6;
  const hello = helloTop(height, line);
  const soft = skied ? inks([skyAt(sky.sky, hello / height), skyAt(sky.sky, (hello + line) / height)], l.night).soft : l.text;
  // Where each word starts, as one centred line, and where Home has its greeting: the first line, and the name a line under it.
  const starts = (width - wide.all) / 2;
  const names = starts + wide.all - wide.last;
  const home = { x: GREETING.left, y: Math.max(insets.top, 10) + GREETING.top };
  const softThere = settles ? inks([skyAt(sky.sky, home.y / height), skyAt(sky.sky, (home.y + line) / height)], l.night).soft : soft;
  const theirs = settles ? greeting : undefined;
  const travels = !!theirs;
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
  const hint = useAnimatedStyle(() => ({ opacity: Math.min(1, arrive.value * 1.6) * said.value }));
  const words = useAnimatedStyle(() => ({ opacity: Math.min(1, arrive.value * 1.6) }));
  // The hello goes up first and sweeps in sideways at the end, as the flag does on its way down.
  const first = useAnimatedStyle(() => ({
    transform: [
      { translateX: travels ? (home.x - starts) * Math.pow(settle.value, 1.5) : 0 },
      { translateY: travels ? (home.y - hello) * settle.value : 0 },
    ],
  }));
  // Who it is to drops a line under the hello before it follows it to the left, so one line becomes two and neither
  // word runs into the other.
  const second = useAnimatedStyle(() => {
    const under = interpolate(settle.value, [0, 0.3], [0, 1], Extrapolation.CLAMP);
    const across = Math.pow(interpolate(settle.value, [0.1, 1], [0, 1], Extrapolation.CLAMP), 1.5);
    return {
      transform: [
        { translateX: travels ? (home.x - names) * across : 0 },
        { translateY: travels ? (home.y - hello) * settle.value + line * under * (2 - under) : 0 },
      ],
    };
  });
  // On the way, the words become Home's: the hello its greeting for the hour, and America the person's name.
  const goes = useAnimatedStyle(() => ({ opacity: travels ? interpolate(settle.value, [0.4, 0.7], [1, 0], Extrapolation.CLAMP) : 1 }));
  const comes = useAnimatedStyle(() => ({ opacity: travels ? interpolate(settle.value, [0.5, 0.85], [0, 1], Extrapolation.CLAMP) : 0 }));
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
        {skied ? (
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
        {/* Never seen either: the greeting as one line, and its last word, which say where each word stands. */}
        <Txt aria-hidden onLayout={(e) => measure('all', e.nativeEvent.layout.width)} style={[greetingType(size, line), styles.measure]}>Hello, America</Txt>
        <Txt aria-hidden onLayout={(e) => measure('last', e.nativeEvent.layout.width)} style={[greetingType(size, line), styles.measure]}>America</Txt>
        {wide.all && wide.last ? (
          <Animated.View aria-hidden style={[StyleSheet.absoluteFill, styles.still, words]}>
            <Animated.View style={[styles.word, { left: starts, top: hello }, first]}>
              <Animated.View style={goes}>
                <Txt numberOfLines={1} style={greetingType(size, line, soft)}>Hello,</Txt>
              </Animated.View>
              {theirs ? (
                <Animated.View style={[styles.word, { left: 0, top: 0, width: width - 2 * GREETING.left }, comes]}>
                  <Txt numberOfLines={1} style={greetingType(size, line, softThere)}>{theirs[0]}</Txt>
                </Animated.View>
              ) : null}
            </Animated.View>
            <Animated.View style={[styles.word, { left: names, top: hello }, second]}>
              <Animated.View style={goes}>
                <Txt numberOfLines={1} style={greetingType(size, line, ink)}>America</Txt>
              </Animated.View>
              {theirs ? (
                <Animated.View style={[styles.word, { left: 0, top: 0, width: width - 2 * GREETING.left }, comes]}>
                  <Txt numberOfLines={1} style={greetingType(size, line, ink)}>{theirs[1]}</Txt>
                </Animated.View>
              ) : null}
            </Animated.View>
          </Animated.View>
        ) : null}
        <View style={{ flex: 1 }} />
        <Animated.View style={[{ alignItems: 'center', paddingBottom: Math.max(insets.bottom, 14) + 8 }, hint]}>
          <Txt style={type(13, 18, 500, skied ? ink : l.quiet)}>Hold to choose a person</Txt>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  middle: { alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' },
  flag: { position: 'absolute', pointerEvents: 'none' },
  measure: { position: 'absolute', left: 0, top: 0, opacity: 0, pointerEvents: 'none' },
  still: { pointerEvents: 'none' },
  word: { position: 'absolute' },
});
