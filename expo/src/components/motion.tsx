// The moving parts every screen shares: press feedback, content that settles in, a shake for "not yet".
import { useCallback, useEffect, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { feel, SPRING, type Haptic, type Sfx } from '../feel';
import { useWebInput } from './keys';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type TapProps = Omit<PressableProps, 'style' | 'children' | 'onPress' | 'disabled'> & {
  onPress?: () => void;
  accessibilityLabel: string;
  accessibilityRole: NonNullable<PressableProps['accessibilityRole']>;
  controls?: string;
  /** Called when it is pressed while disabled, so the screen can say why. */
  onDisabledPress?: () => void;
  disabled?: boolean;
  /** Sound and haptic for a press. Pass null for none. */
  sound?: Sfx | null;
  hap?: Haptic | null;
  /** How far it shrinks under the finger. 1 turns shrinking off. */
  scale?: number;
  /** A colour washed over it while pressed, for rows. */
  highlight?: string;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
};

/** Anything you can press. It gives under the finger, springs back, and answers with a sound and a tick. */
export function Tap({ onPress, onDisabledPress, onPressIn, onPressOut, controls, disabled, sound = 'tap', hap = 'light', scale = 0.97, highlight, style, children, ...rest }: TapProps) {
  const still = useReducedMotion();
  const busy = !!rest.accessibilityState?.busy;
  const unavailable = !!disabled || busy;
  const input = useWebInput(unavailable, controls);
  const pressed = useSharedValue(0);
  const squish = useAnimatedStyle(() => ({ transform: [{ scale: still ? 1 : 1 - (1 - scale) * pressed.value }] }));
  const wash = useAnimatedStyle(() => ({ opacity: Math.max(0, Math.min(1, pressed.value)) }));
  return (
    <AnimatedPressable
      {...rest}
      {...input}
      disabled={(busy && Platform.OS !== 'web') || (!!disabled && !onDisabledPress)}
      accessibilityState={{ ...rest.accessibilityState, disabled: unavailable }}
      aria-checked={rest.accessibilityState?.checked}
      aria-selected={rest.accessibilityState?.selected}
      aria-busy={rest.accessibilityState?.busy}
      onPressIn={(event) => {
        if (unavailable) return;
        pressed.set(withSpring(1, SPRING.press));
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        pressed.set(withSpring(0, SPRING.release));
        onPressOut?.(event);
      }}
      onPress={() => {
        if (busy) return;
        if (disabled) {
          feel('nope', 'warning');
          onDisabledPress?.();
          return;
        }
        feel(sound, hap);
        onPress?.();
      }}
      style={[style, squish]}>
      {highlight ? <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: highlight, pointerEvents: 'none' }, wash]} /> : null}
      {children}
    </AnimatedPressable>
  );
}

export function useArrival(preset: 'rise' | 'card' | 'pop' | 'stamp', delay: number) {
  const still = useReducedMotion();
  const t = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (!still) t.set(withDelay(delay, withSpring(1, SPRING[preset])));
  }, [t, delay, preset, still]);
  return t;
}

type RiseProps = {
  visible?: boolean;
  /** Place in the sequence. Later items start a beat later. */
  index?: number;
  delay?: number;
  /** How far below its resting place it starts. */
  from?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

/** Content that fades up into place when a screen opens. */
export function Rise({ index = 0, delay = 0, from = 14, visible = false, style, children }: RiseProps) {
  const t = useArrival('rise', visible ? 0 : delay + 30 + index * 55);
  const settle = useAnimatedStyle(() => ({ opacity: visible ? 1 : Math.max(0, Math.min(1, t.value * 1.7)), transform: [{ translateY: (1 - t.value) * (visible ? 5 : from) }] }));
  return <Animated.View style={[style, settle]}>{children}</Animated.View>;
}

/** A quick side-to-side shake: the polite way to say "not yet". */
export function useShake() {
  const still = useReducedMotion();
  const x = useSharedValue(0);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const shake = useCallback(() => {
    if (still) return;
    x.set(withSequence(withTiming(-7, { duration: 50 }), withTiming(6, { duration: 70 }), withTiming(-4, { duration: 70 }), withTiming(3, { duration: 60 }), withTiming(0, { duration: 60 })));
  }, [still, x]);
  return [style, shake] as const;
}

/** Something that pops in with a little overshoot when `show` turns true, and slips away when it turns false. */
export function Pop({ show, style, children }: { show: boolean; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const t = useSharedValue(show ? 1 : 0);
  useEffect(() => {
    t.set(show ? withSpring(1, SPRING.pop) : withTiming(0, { duration: 120 }));
  }, [t, show]);
  const pop = useAnimatedStyle(() => ({ opacity: Math.max(0, Math.min(1, t.value * 2)), transform: [{ scale: 0.4 + 0.6 * t.value }] }));
  return <Animated.View style={[style, pop]}>{children}</Animated.View>;
}

/** A soft colour wash that fades out, to point at something that just changed. */
export function Flash({ on, color = 'rgba(11,99,168,0.14)' }: { on: boolean; color?: string }) {
  const t = useSharedValue(0);
  useEffect(() => {
    if (on) t.set(withSequence(withTiming(1, { duration: 160 }), withDelay(500, withTiming(0, { duration: 900 }))));
  }, [t, on]);
  const wash = useAnimatedStyle(() => ({ opacity: t.value }));
  return <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: color, pointerEvents: 'none' }, wash]} />;
}

/** Pops in once when it appears. Used when a value changes and the new one should catch the eye. */
export function PopIn({ delay = 0, children }: { delay?: number; children: ReactNode }) {
  const t = useArrival('pop', delay);
  const pop = useAnimatedStyle(() => ({ opacity: Math.max(0, Math.min(1, t.value * 2)), transform: [{ scale: 0.5 + 0.5 * t.value }] }));
  return <Animated.View style={pop}>{children}</Animated.View>;
}

/** A row that folds away when `gone` turns true, then reports that it has left. */
export function Leaving({ gone, onGone, children }: { gone: boolean; onGone: () => void; children: ReactNode }) {
  // The row's natural height, kept up to date while it is at rest. A hidden screen reports zero, which is ignored.
  const natural = useSharedValue(0);
  const still = useReducedMotion();
  const t = useSharedValue(1);
  useEffect(() => {
    if (!gone) {
      t.set(1);
      return;
    }
    t.set(withTiming(0, { duration: 240, easing: Easing.out(Easing.cubic) }));
    const timer = setTimeout(onGone, still ? 0 : 250);
    return () => clearTimeout(timer);
  }, [gone, t, onGone, still]);
  const fold = useAnimatedStyle(() => (t.value < 1 && natural.value > 0 ? { height: natural.value * t.value, opacity: t.value } : { opacity: 1 }));
  return (
    <Animated.View
      onLayout={(e) => {
        const h = e.nativeEvent.layout.height;
        if (!gone && h > 0) natural.set(h);
      }}
      style={[{ overflow: 'hidden' }, fold]}>
      {children}
    </Animated.View>
  );
}
