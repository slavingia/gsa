// Switches, radio marks and the segmented choice, each with its own small motion.
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';

import { SPRING } from '../feel';
import { C, look, type } from '../theme';
import { Pop, Tap } from './motion';
import { Icon, Sheet, Txt } from './ui';

const clamp01 = (v: number) => {
  'worklet';
  return Math.max(0, Math.min(1, v));
};

/** A switch. The thumb stretches a little under the finger and springs across. */
export function Toggle({ value, onChange, label, disabled }: { value: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  const still = useReducedMotion();
  const on = useSharedValue(value ? 1 : 0);
  const pressed = useSharedValue(0);
  useEffect(() => {
    on.set(withSpring(value ? 1 : 0, SPRING.toggle));
  }, [on, value]);
  const track = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(clamp01(on.value), [0, 1], ['#737F93', C.seal]) }));
  const thumb = useAnimatedStyle(() => {
    const stretch = still ? 0 : clamp01(pressed.value) * 6;
    return { width: 32 + stretch, transform: [{ translateX: on.value * (18 - stretch) }] };
  });
  return (
    <Tap
      accessibilityRole="switch"
      sound={value ? 'toggleOff' : 'toggleOn'}
      hap={value ? 'soft' : 'light'}
      scale={1}
      disabled={disabled}
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      style={{ minHeight: 44, justifyContent: 'center' }}
      onPressIn={() => {
        pressed.set(withSpring(1, SPRING.press));
      }}
      onPressOut={() => {
        pressed.set(withSpring(0, SPRING.release));
      }}
      onPress={() => onChange(!value)}>
      <Animated.View style={[{ width: 54, height: 30, borderRadius: 15, padding: 2, opacity: disabled ? 0.5 : 1 }, track]}>
        <Animated.View style={[{ height: 26, borderRadius: 13, backgroundColor: '#FFFFFF', shadowColor: '#030A1E', shadowOpacity: 0.28, shadowRadius: 2.5, shadowOffset: { width: 0, height: 2 }, elevation: 2 }, thumb]} />
      </Animated.View>
    </Tap>
  );
}

/** A radio mark. The check pops in when chosen. */
export function Radio({ on }: { on: boolean }) {
  return (
    <View style={{ width: 24, height: 24 }}>
      <View style={{ position: 'absolute', left: 0, top: 0, width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: '#758197' }} />
      <Pop show={on} style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: C.seal, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="check" size={15} sw={3} color="#FFFFFF" />
      </Pop>
    </View>
  );
}

function SegmentLabel({ label, i, pos, selected, onPress }: { label: string; i: number; pos: SharedValue<number>; selected: boolean; onPress: () => void }) {
  // On paper the marker is white, so the chosen word stays ink and the others step back.
  const [chosen, other] = look().paper ? [C.ink, C.ink2] : ['#FFFFFF', C.ink];
  const ink = useAnimatedStyle(() => ({ color: interpolateColor(clamp01(Math.abs(pos.value - i)), [0, 1], [chosen, other]) }));
  return (
    <Tap
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected }}
      tabIndex={selected ? 0 : -1}
      sound={selected ? null : 'select'}
      hap={selected ? null : 'select'}
      onPress={onPress}
      style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.Text maxFontSizeMultiplier={1.3} style={[type(15, 20, 600), ink]}>
        {label}
      </Animated.Text>
    </Tap>
  );
}

/** A row of choices where the selection slides from one to the next. */
export function Segmented({ options, index, onChange, label, inset }: { options: string[]; index: number; onChange: (i: number) => void; label: string; inset?: boolean }) {
  const pos = useSharedValue(index);
  useEffect(() => {
    pos.set(withSpring(index, SPRING.slide));
  }, [pos, index]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: `${pos.value * 100}%` as const }] }));
  const flat = look().paper;
  const night = look().night;
  const marker = night ? { backgroundColor: 'rgba(255,255,255,0.17)', boxShadow: 'inset 0px 0px 0px 1px rgba(255,255,255,0.08)' } : flat ? { backgroundColor: '#FFFFFF', boxShadow: '0px 1px 2px rgba(13,20,36,0.10), 0px 3px 8px rgba(13,20,36,0.08)' } : { backgroundColor: C.blue };
  const group = (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', height: 44 }}>
      <Animated.View style={[{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${100 / options.length}%`, borderRadius: 14 }, marker, pill]} />
      {options.map((label, i) => (
        <SegmentLabel
          key={label}
          label={label}
          i={i}
          pos={pos}
          selected={i === index}
          onPress={() => {
            if (i === index) return;
            onChange(i);
          }}
        />
      ))}
    </View>
  );
  if (flat) return <View style={{ padding: 4, borderRadius: 18, backgroundColor: night ? look().wash : inset ? '#F0EDE6' : '#ECE9E1', marginHorizontal: inset ? 0 : 20 }}>{group}</View>;
  return inset
    ? <View style={{ padding: 4, borderRadius: 18, backgroundColor: '#E8EDF5' }}>{group}</View>
    : <Sheet style={{ padding: 4 }}>{group}</Sheet>;
}

export function Waiting({ color }: { color: string }) {
  const still = useReducedMotion();
  return still ? <Icon name="clock" color={color} size={20} /> : <ActivityIndicator aria-hidden accessible={false} size="small" color={color} />;
}

export function StepMark({ state }: { state: 'idle' | 'busy' | 'done' }) {
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={state === 'done' ? 'Confirmed' : state === 'busy' ? 'Checking' : 'Waiting'} style={{ width: 26, height: 26, alignItems: 'center', justifyContent: 'center' }}>
      {state === 'busy' ? <Waiting color={C.blue} /> : null}
      <Pop show={state === 'done'} style={{ position: 'absolute', width: 24, height: 24, borderRadius: 12, backgroundColor: C.pass, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="check" size={15} sw={3} color="#FFFFFF" />
      </Pop>
    </View>
  );
}

export function Chip({ label, name = label, selected, onPress, disabled, role = 'button' }: { label: string; name?: string; selected: boolean; onPress: () => void; disabled?: boolean; role?: 'button' | 'radio' | 'checkbox' }) {
  const l = look();
  // In America the chosen one is filled like the button to press: navy by day, ivory at night.
  const fill = selected ? (l.paper ? l.fill : C.blue) : l.night ? l.wash : l.paper ? '#F0EDE6' : '#E8EDF5';
  const ink = selected ? (l.paper ? l.onFill : '#FFFFFF') : C.ink;
  return (
    <Tap accessibilityRole={role} accessibilityLabel={name} accessibilityState={role === 'button' ? { selected } : { checked: selected }} disabled={disabled} onPress={onPress}
      style={{ minHeight: 44, justifyContent: 'center' }}>
      <View style={{ height: 38, paddingHorizontal: 14, borderRadius: 19, justifyContent: 'center', backgroundColor: fill, opacity: disabled ? 0.45 : 1 }}>
        <Txt style={type(14.5, 19, 600, ink)}>{label}</Txt>
      </View>
    </Tap>
  );
}
