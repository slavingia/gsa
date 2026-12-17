import { LinearGradient } from 'expo-linear-gradient';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { AccessibilityInfo, Keyboard, Platform, StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { feel } from '../feel';
import { useFrame } from '../frame';
import { C } from '../theme';
import { away, CAST, cleared, DIM, edge, gloom, gone, hinge, latch, lean, near, plan, REACH, ready, shadow, SHADE, SIGHT, TOTAL, wide } from './hinge';
import { Denim, Latch } from './ui';

const RIM = 2;
const NET = 500;

const sealed = (hidden: boolean) => (hidden && Platform.OS === 'web' ? ({ inert: true } as object) : null);
const lifted = (moving: boolean) => (moving && Platform.OS === 'web' ? ({ willChange: 'transform, opacity' } as object) : null);

type Way = { clock: SharedValue<number>; moving: boolean };

const Through = createContext<Way | null>(null);

export function Hall({ children }: { children?: ReactNode }) {
  const way = useContext(Through);
  const clock = way?.clock;
  const forward = useAnimatedStyle(() => ({ transform: [{ scale: clock ? near(clock.value) : 1 }] }));
  return (
    <Denim>
      <Animated.View style={[{ flex: 1 }, lifted(!!way?.moving), clock ? forward : null]}>{children}</Animated.View>
    </Denim>
  );
}

type Props = { open: boolean; cut?: boolean; onOpened?: () => void; front?: ReactNode; children?: ReactNode };

function Hung({ open, onOpened, front, children }: Props) {
  const frame = useFrame();
  const still = useReducedMotion();
  const [width, setWidth] = useState(frame.width);
  const [shut] = useState(!open);
  const [done, setDone] = useState(open);

  const clock = useSharedValue(open ? TOTAL : 0);
  const veil = useSharedValue(1);
  const home = useRef<ComponentRef<typeof View>>(null);
  const laid = useRef(false);
  const told = useRef(onOpened);
  const way = useMemo(() => (still || !shut ? null : { clock, moving: !done }), [still, shut, clock, done]);
  const settle = () => {
    laid.current = true;
  };

  useEffect(() => {
    told.current = onOpened;
  }, [onOpened]);

  useEffect(() => {
    if (!open || done) return;
    const step = plan(still);
    const from = Date.now();
    let drawn = 0;
    let next = 0;
    let ended = false;
    let net: ReturnType<typeof setTimeout> | undefined;
    let slid: ReturnType<typeof setTimeout> | undefined;
    let typing = Platform.OS !== 'web' && Keyboard.isVisible();
    const finish = () => {
      if (ended) return;
      ended = true;
      clock.set(step.move);
      setDone(true);
      told.current?.();
    };
    const over = (whole?: boolean) => {
      'worklet';
      if (whole) scheduleOnRN(finish);
    };
    const begin = () => {
      feel('cardOut', 'rigid');
      if (still) veil.set(withTiming(0, { duration: step.fade, easing: Easing.linear, reduceMotion: ReduceMotion.Never }, over));
      else clock.set(withTiming(step.move, { duration: step.move, easing: Easing.linear }, over));
      net = setTimeout(finish, step.open + NET);
    };
    const look = () => {
      if (laid.current) drawn += 1;
      if (ready({ laid: laid.current, drawn, typing, waited: Date.now() - from })) return begin();
      next = requestAnimationFrame(look);
    };
    const free = () => {
      typing = false;
    };
    const going = typing
      ? Keyboard.addListener('keyboardWillHide', (event) => {
          slid = setTimeout(free, cleared(event.duration));
        })
      : null;
    const hidden = typing ? Keyboard.addListener('keyboardDidHide', free) : null;
    Keyboard.dismiss();
    next = requestAnimationFrame(look);
    return () => {
      going?.remove();
      hidden?.remove();
      cancelAnimationFrame(next);
      clearTimeout(net);
      clearTimeout(slid);
      cancelAnimation(clock);
      cancelAnimation(veil);
    };
  }, [open, done, still, clock, veil]);

  useEffect(() => {
    const node = home.current;
    if (!done || !shut || !node) return;
    if (Platform.OS !== 'web') AccessibilityInfo.sendAccessibilityEvent(node, 'focus');
    else if (node instanceof HTMLElement) node.focus({ preventScroll: true });
  }, [done, shut]);

  const stride = useAnimatedStyle(() => {
    const at = clock.value;
    if (at <= 0) return {};
    return { transform: [{ translateX: (hinge(at) * width) / 2 }, { scale: wide(at) }] };
  });
  const leaf = useAnimatedStyle(() => {
    const at = clock.value;
    if (at <= 0) return { opacity: veil.value };
    return { opacity: gone(at) ? 0 : veil.value, transform: [{ perspective: SIGHT * width }, { rotateY: `${lean(at)}deg` }] };
  });
  const shade = useAnimatedStyle(() => ({ opacity: SHADE * away(clock.value) }));
  const rim = useAnimatedStyle(() => ({ opacity: latch(clock.value) }));
  const cast = useAnimatedStyle(() => ({ opacity: CAST * shadow(clock.value), transform: [{ translateX: Math.max(0, edge(clock.value)) * width }] }));
  const dim = useAnimatedStyle(() => ({ opacity: still ? 0 : DIM * gloom(clock.value) }));

  return (
    <View collapsable={false} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ flex: 1, backgroundColor: done ? undefined : C.stage, overflow: done ? 'visible' : 'hidden' }}>
      {open ? (
        <View ref={home} collapsable={false} tabIndex={-1} aria-hidden={done ? undefined : true} {...sealed(!done)} onLayout={settle} style={[StyleSheet.absoluteFill, { outlineWidth: 0, pointerEvents: done ? 'auto' : 'none' }]}>
          <Through.Provider value={way}>{children}</Through.Provider>
        </View>
      ) : null}
      {open && !done ? <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: C.stage, pointerEvents: 'none' }, lifted(true), dim]} /> : null}
      {open && !done ? (
        <Animated.View style={[{ position: 'absolute', left: '-100%', top: 0, bottom: 0, width: `${(1 + REACH) * 100}%`, pointerEvents: 'none' }, lifted(true), cast]}>
          <LinearGradient colors={['rgba(2,6,20,1)', 'rgba(2,6,20,1)', 'rgba(2,6,20,0.45)', 'rgba(2,6,20,0)']} locations={[0, 1 / (1 + REACH), (1 + REACH * 0.35) / (1 + REACH), 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
        </Animated.View>
      ) : null}
      {done ? null : (
        <View collapsable={false} aria-hidden={open ? true : undefined} {...sealed(open)} style={[StyleSheet.absoluteFill, { pointerEvents: open ? 'none' : 'box-none' }]}>
          <Animated.View style={[StyleSheet.absoluteFill, { pointerEvents: 'box-none' }, lifted(open), stride]}>
            <Animated.View style={[{ position: 'absolute', left: '-100%', top: 0, bottom: 0, width: '200%', pointerEvents: 'box-none' }, lifted(open), leaf]}>
              <View collapsable={false} shouldRasterizeIOS={open} renderToHardwareTextureAndroid={open} style={{ position: 'absolute', left: '50%', right: 0, top: 0, bottom: 0, margin: -1, padding: 1 }}>
                <View style={{ flex: 1, backgroundColor: C.navy, overflow: 'hidden' }}>
                  <Latch.Provider value={open && !still ? clock : null}>{front}</Latch.Provider>
                </View>
              </View>
              {open ? (
                <Animated.View style={[{ position: 'absolute', left: '50%', right: 0, top: 0, bottom: 0, pointerEvents: 'none' }, lifted(true), shade]}>
                  <LinearGradient colors={['rgba(6,11,26,0.78)', 'rgba(6,11,26,1)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
                </Animated.View>
              ) : null}
              {open ? <Animated.View style={[{ position: 'absolute', right: 0, top: 0, bottom: 0, width: RIM, backgroundColor: 'rgba(255,255,255,0.22)', pointerEvents: 'none' }, lifted(true), rim]} /> : null}
            </Animated.View>
          </Animated.View>
        </View>
      )}
    </View>
  );
}

export function Door({ open, cut, onOpened, front, children }: Props) {
  const [hung, setHung] = useState({ open, take: 0 });
  const take = hung.open === open ? hung.take : hung.take + (open && !cut ? 0 : 1);
  if (hung.open !== open) setHung({ open, take });
  return (
    <Hung key={take} open={open} onOpened={onOpened} front={front}>
      {children}
    </Hung>
  );
}
