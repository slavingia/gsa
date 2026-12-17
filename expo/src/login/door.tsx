import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { AccessibilityInfo, Keyboard, Platform, StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { feel } from '../feel';
import { useFrame } from '../frame';
import { C } from '../theme';
import { away, ease, edge, gone, hinge, lean, near, plan, reach, sight, SQUARE, turn, walk, wide } from './hinge';
import { Denim } from './ui';

const DIM = 0.5;
const SHADE = 0.88;
const RIM = 2;
const CAST = 0.6;
const KEYS = 400;
const NET = 500;

const sealed = (hidden: boolean) => (hidden && Platform.OS === 'web' ? ({ inert: true } as object) : null);
const lifted = (moving: boolean) => (moving && Platform.OS === 'web' ? ({ willChange: 'transform, opacity' } as object) : null);

type Props = { open: boolean; cut?: boolean; onOpened?: () => void; front?: ReactNode; children?: ReactNode };

function Hung({ open, onOpened, front, children }: Props) {
  const frame = useFrame();
  const still = useReducedMotion();
  const [width, setWidth] = useState(frame.width);
  const [shut] = useState(!open);
  const [done, setDone] = useState(open);

  const swing = useSharedValue(open ? 1 : 0);
  const veil = useSharedValue(1);
  const home = useRef<ComponentRef<typeof View>>(null);
  const told = useRef(onOpened);

  useEffect(() => {
    told.current = onOpened;
  }, [onOpened]);

  useEffect(() => {
    if (!open || done) return;
    const step = plan(still);
    let begun = false;
    let ended = false;
    let net: ReturnType<typeof setTimeout> | undefined;
    const finish = () => {
      if (ended) return;
      ended = true;
      swing.set(1);
      setDone(true);
      told.current?.();
    };
    const over = (whole?: boolean) => {
      'worklet';
      if (whole) scheduleOnRN(finish);
    };
    const begin = () => {
      if (begun) return;
      begun = true;
      feel('cardOut', 'rigid');
      if (still) veil.set(withTiming(0, { duration: step.fade, easing: Easing.linear, reduceMotion: ReduceMotion.Never }, over));
      else swing.set(withDelay(step.settle, withTiming(1, { duration: step.swing, easing: ease }, over)));
      net = setTimeout(finish, step.open + NET);
    };
    const typing = Platform.OS !== 'web' && Keyboard.isVisible();
    const hidden = typing ? Keyboard.addListener('keyboardDidHide', begin) : null;
    const late = typing ? setTimeout(begin, KEYS) : undefined;
    Keyboard.dismiss();
    if (!typing) begin();
    return () => {
      hidden?.remove();
      clearTimeout(late);
      clearTimeout(net);
      cancelAnimation(swing);
      cancelAnimation(veil);
    };
  }, [open, done, still, swing, veil]);

  useEffect(() => {
    const node = home.current;
    if (!done || !shut || !node) return;
    if (Platform.OS !== 'web') AccessibilityInfo.sendAccessibilityEvent(node, 'focus');
    else if (node instanceof HTMLElement) node.focus({ preventScroll: true });
  }, [done, shut]);

  const leaf = useAnimatedStyle(() => {
    const at = swing.value;
    if (at <= 0) return { opacity: veil.value };
    const angle = turn(at);
    const step = walk(at);
    return {
      opacity: at >= 1 ? 0 : veil.value * gone(angle),
      transform: [{ translateX: hinge(step) * width }, { scale: wide(step) }, { perspective: sight(step) * width }, { rotateY: `${lean(angle, step)}deg` }, { scaleX: reach(angle, step) }],
    };
  });
  const shade = useAnimatedStyle(() => ({ opacity: SHADE * Math.pow(away(turn(swing.value)), 1.5) }));
  const rim = useAnimatedStyle(() => ({ opacity: Math.min(1, turn(swing.value) / 10) }));
  const cast = useAnimatedStyle(() => {
    const angle = turn(swing.value);
    return { opacity: CAST * Math.sin((angle * Math.PI) / SQUARE) * gone(angle), transform: [{ translateX: edge(angle, walk(swing.value)) * width }] };
  });
  const forward = useAnimatedStyle(() => ({ transform: [{ scale: still ? 1 : near(walk(swing.value)) }] }));
  const dim = useAnimatedStyle(() => ({ opacity: still ? 0 : DIM * (1 - swing.value) }));

  return (
    <View collapsable={false} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ flex: 1, backgroundColor: done ? undefined : C.stage, overflow: done ? 'visible' : 'hidden' }}>
      {open && !done ? (
        <View style={[StyleSheet.absoluteFill, { pointerEvents: 'none' }]}>
          <Denim />
        </View>
      ) : null}
      {open ? (
        <Animated.View ref={home} tabIndex={-1} aria-hidden={done ? undefined : true} {...sealed(!done)} style={[StyleSheet.absoluteFill, { outlineWidth: 0, pointerEvents: done ? 'auto' : 'none' }, lifted(!done), forward]}>
          {children}
        </Animated.View>
      ) : null}
      {open && !done ? <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: C.stage, pointerEvents: 'none' }, lifted(true), dim]} /> : null}
      {open && !done ? (
        <Animated.View style={[{ position: 'absolute', left: 0, top: 0, bottom: 0, width: '30%', pointerEvents: 'none' }, lifted(true), cast]}>
          <LinearGradient colors={['rgba(2,6,20,1)', 'rgba(2,6,20,0.45)', 'rgba(2,6,20,0)']} locations={[0, 0.35, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
        </Animated.View>
      ) : null}
      {done ? null : (
        <View collapsable={false} aria-hidden={open ? true : undefined} {...sealed(open)} style={[StyleSheet.absoluteFill, { pointerEvents: open ? 'none' : 'box-none' }]}>
          <Animated.View style={[{ position: 'absolute', left: '-100%', top: 0, bottom: 0, width: '200%', pointerEvents: 'box-none' }, lifted(open), leaf]}>
            <View style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: '50%', backgroundColor: C.navy, overflow: 'hidden' }}>
              {front}
              {open ? (
                <Animated.View style={[StyleSheet.absoluteFill, { pointerEvents: 'none' }, lifted(true), shade]}>
                  <LinearGradient colors={['rgba(6,11,26,0.78)', 'rgba(6,11,26,1)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
                </Animated.View>
              ) : null}
              {open ? <Animated.View style={[{ position: 'absolute', right: 0, top: 0, bottom: 0, width: RIM, backgroundColor: 'rgba(255,255,255,0.2)', pointerEvents: 'none' }, lifted(true), rim]} /> : null}
            </View>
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
