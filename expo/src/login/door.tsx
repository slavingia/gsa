import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { AccessibilityInfo, Keyboard, Platform, StyleSheet, View } from 'react-native';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';

import { feel, SPRING, timeline } from '../feel';
import { useFrame } from '../frame';
import { C } from '../theme';
import { away, BACK, CLEAR, ease, edge, lean, plan, reach, turn, VIEW } from './hinge';
import { Wordmark, WORDMARK } from './marks';
import { Denim } from './ui';

const MARK = 240;
const SHIELD = 26;
const WORD = 32;
const PRESS = 0.14;
const CORNER = 34;
const DIM = 0.5;
const REST = 0.18;
const LIT = 80;
const SHADE = 0.86;
const FALL = 0.3;
const RIM = 2;
const CAST = 0.6;

const sealed = (hidden: boolean) => (hidden && Platform.OS === 'web' ? ({ inert: true } as object) : null);

function Face({ latch }: { latch: SharedValue<number> }) {
  const height = MARK * WORDMARK;
  const press = useAnimatedStyle(() => ({ transform: [{ scale: 1 - PRESS * latch.value }] }));
  return (
    <Denim>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <View accessible accessibilityRole="header" accessibilityLabel="Login.gov" style={{ width: MARK, height }}>
          <Animated.View aria-hidden style={[{ position: 'absolute', left: 0, top: 0, width: SHIELD, height, overflow: 'hidden' }, press]}>
            <View style={{ width: MARK }}>
              <Wordmark width={MARK} />
            </View>
          </Animated.View>
          <View aria-hidden style={{ position: 'absolute', left: WORD, top: 0, width: MARK - WORD, height, overflow: 'hidden' }}>
            <View style={{ width: MARK, marginLeft: -WORD }}>
              <Wordmark width={MARK} />
            </View>
          </View>
        </View>
      </View>
    </Denim>
  );
}

type Props = { open: boolean; from?: 'shut'; onOpened?: () => void; front?: ReactNode; children?: ReactNode };

export function Door({ open, from, onOpened, front, children }: Props) {
  const frame = useFrame();
  const still = useReducedMotion();
  const [width, setWidth] = useState(frame.width);
  const [run, setRun] = useState(() => ({ open, stage: open && from !== 'shut' ? 2 : 0, shut: !open || from === 'shut' }));
  if (run.open !== open) setRun({ open, stage: 0, shut: true });
  const stage = run.open === open ? run.stage : 0;
  const shut = run.shut;
  const live = stage > 0;

  const swing = useSharedValue(shut ? 0 : 1);
  const rise = useSharedValue(shut ? 0 : 1);
  const latch = useSharedValue(0);
  const veil = useSharedValue(1);
  const home = useRef<ComponentRef<typeof View>>(null);
  const told = useRef(onOpened);

  useEffect(() => {
    told.current = onOpened;
  }, [onOpened]);

  useEffect(() => {
    if (!open) {
      swing.set(0);
      rise.set(0);
      latch.set(0);
      veil.set(1);
      return;
    }
    if (!shut) return;
    const step = plan(still);
    Keyboard.dismiss();
    feel('cardOut', 'rigid');
    if (still) {
      rise.set(1);
      veil.set(withTiming(0, { duration: step.fade, easing: Easing.linear, reduceMotion: ReduceMotion.Never }));
    } else {
      latch.set(withSequence(withTiming(1, { duration: step.latch, easing: Easing.out(Easing.cubic) }), withSpring(0, SPRING.release)));
      swing.set(withDelay(step.latch, withTiming(1, { duration: step.swing, easing: ease })));
      rise.set(withDelay(step.rise, withSpring(1, SPRING.card)));
    }
    return timeline([
      [step.gone, () => setRun((now) => (now.stage < 1 ? { ...now, stage: 1 } : now))],
      [
        step.open,
        () => {
          setRun((now) => ({ ...now, stage: 2 }));
          told.current?.();
        },
      ],
    ]);
  }, [open, shut, still, swing, rise, latch, veil]);

  useEffect(() => {
    const node = home.current;
    if (!live || !shut || !node) return;
    if (Platform.OS !== 'web') AccessibilityInfo.sendAccessibilityEvent(node, 'focus');
    else if (node instanceof HTMLElement) node.focus({ preventScroll: true });
  }, [live, shut]);

  const leaf = useAnimatedStyle(() => {
    const angle = turn(swing.value);
    return {
      opacity: swing.value >= 1 ? 0 : veil.value,
      transform: [{ perspective: VIEW * width }, { rotateY: `${lean(angle)}deg` }, { scaleX: reach(angle) }],
    };
  });
  const shade = useAnimatedStyle(() => ({ opacity: SHADE * Math.pow(away(turn(swing.value)), 1.5) }));
  const fall = useAnimatedStyle(() => ({ opacity: FALL * Math.sin((Math.min(90, turn(swing.value)) * Math.PI) / 180) }));
  const rim = useAnimatedStyle(() => ({ opacity: Math.min(1, turn(swing.value) / 10) }));
  const cast = useAnimatedStyle(() => {
    const angle = turn(swing.value);
    return { opacity: CAST * Math.sin((Math.PI * angle) / CLEAR), transform: [{ translateX: edge(angle) * width }] };
  });
  const forward = useAnimatedStyle(() => ({
    borderRadius: CORNER * Math.min(1, Math.max(0, 1 - rise.value)),
    transform: [{ scale: BACK + (1 - BACK) * rise.value }],
  }));
  const dim = useAnimatedStyle(() => {
    const lit = Math.min(1, turn(swing.value) / LIT);
    return { opacity: (DIM * (1 - lit) + REST * lit) * Math.min(1, Math.max(0, 1 - rise.value)) };
  });

  return (
    <View collapsable={false} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ flex: 1, backgroundColor: stage < 2 ? C.stage : undefined, overflow: stage < 2 ? 'hidden' : 'visible' }}>
      <Animated.View ref={home} tabIndex={-1} aria-hidden={live ? undefined : true} {...sealed(!live)} style={[StyleSheet.absoluteFill, { overflow: stage < 2 ? 'hidden' : 'visible', outlineWidth: 0, pointerEvents: live ? 'auto' : 'none' }, forward]}>
        {children}
        {stage < 2 ? <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: C.stage, pointerEvents: 'none' }, dim]} /> : null}
      </Animated.View>
      {live ? null : (
        <Animated.View style={[{ position: 'absolute', left: 0, top: 0, bottom: 0, width: '30%', pointerEvents: 'none' }, cast]}>
          <LinearGradient colors={['rgba(2,6,20,1)', 'rgba(2,6,20,0.45)', 'rgba(2,6,20,0)']} locations={[0, 0.35, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
        </Animated.View>
      )}
      {live ? null : (
        <View collapsable={false} aria-hidden={open ? true : undefined} {...sealed(open)} style={[StyleSheet.absoluteFill, { pointerEvents: open ? 'none' : 'box-none' }]}>
          <Animated.View style={[{ position: 'absolute', left: '-100%', top: 0, bottom: 0, width: '200%', pointerEvents: 'box-none' }, leaf]}>
            <View style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: '50%', backgroundColor: C.navy, overflow: 'hidden' }}>
              {front ?? <Face latch={latch} />}
              <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: C.stage, pointerEvents: 'none' }, shade]} />
              <Animated.View style={[StyleSheet.absoluteFill, { pointerEvents: 'none' }, fall]}>
                <LinearGradient colors={['rgba(2,8,26,0)', 'rgba(2,8,26,1)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
              </Animated.View>
              <Animated.View style={[{ position: 'absolute', right: 0, top: 0, bottom: 0, width: RIM, backgroundColor: 'rgba(255,255,255,0.2)', pointerEvents: 'none' }, rim]} />
            </View>
          </Animated.View>
        </View>
      )}
    </View>
  );
}
