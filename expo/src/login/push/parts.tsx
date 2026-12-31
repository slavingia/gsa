import { useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Tap } from '../../components/motion';
import { C, look, type } from '../../theme';
import { Say } from '../benefits/parts';
import { P } from '../words';
import { watchArrivals } from './native';

export function Pair({ children }: { children: ReactNode }) {
  return <View style={{ gap: 6 }}>{children}</View>;
}

export function Quiet({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Tap accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }} disabled={disabled} hitSlop={8} onPress={onPress} style={{ alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }}>
      <Say cap={1.5} style={[type(16, 22, 600, look().title), { textDecorationLine: 'underline', textAlign: 'center' }]}>{label}</Say>
    </Tap>
  );
}

type FlipProps = { title: string; sub: string; value: boolean; first: boolean; disabled?: boolean; onChange: (value: boolean) => void };

export function Flip({ title, sub, value, first, disabled, onChange }: FlipProps) {
  return (
    <Tap accessibilityRole="switch" accessibilityLabel={`${title}. ${sub}`} accessibilityState={{ checked: value, disabled: !!disabled }} aria-checked={value} disabled={disabled} highlight={look().down} scale={1} onPress={() => onChange(!value)}>
      <View style={{ marginLeft: 16, paddingRight: 14, paddingVertical: 14, minHeight: 64, borderTopWidth: first ? 0 : 1, borderColor: C.hair, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1, gap: 3 }}>
          <Say style={type(17, 22, 600)}>{title}</Say>
          <Say style={type(14, 19, 400, C.ink2)}>{sub}</Say>
        </View>
        <View style={{ width: 52, height: 32, borderRadius: 16, padding: 3, backgroundColor: value ? look().fill : look().quiet, alignItems: value ? 'flex-end' : 'flex-start', opacity: disabled ? 0.55 : 1 }}>
          <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: value ? look().onFill : look().sheet }} />
        </View>
      </View>
    </Tap>
  );
}

export function Row({ title, sub, first }: { title: string; sub: string; first: boolean }) {
  return (
    <View accessible accessibilityLabel={`${title}, ${sub}`} style={{ marginLeft: 16, paddingRight: 14, paddingVertical: 14, minHeight: 64, borderTopWidth: first ? 0 : 1, borderColor: C.hair, justifyContent: 'center', gap: 3 }}>
      <Say style={type(17, 22, 600)}>{title}</Say>
      <Say style={type(14, 19, 400, C.ink2)}>{sub}</Say>
    </View>
  );
}

type Shown = { title: string; body: string; payload: unknown };

export function Banner({ onOpen }: { onOpen: (payload: unknown) => void }) {
  const insets = useSafeAreaInsets();
  const [shown, setShown] = useState<Shown | null>(null);
  useEffect(
    () =>
      watchArrivals((payload) => {
        const alert = (payload as { aps?: { alert?: { title?: unknown; body?: unknown } } } | null)?.aps?.alert;
        if (typeof alert?.title === 'string' && typeof alert.body === 'string') setShown({ title: alert.title, body: alert.body, payload });
      }),
    [],
  );
  if (!shown) return null;
  return (
    <View style={{ position: 'absolute', left: 10, right: 10, top: Math.max(insets.top, 10) }}>
      <Tap
        testID="push-banner"
        accessibilityRole="button"
        accessibilityLabel={`Browser harness: ${shown.title}. ${shown.body} ${P.banner}`}
        onPress={() => {
          setShown(null);
          onOpen(shown.payload);
        }}>
        <View style={{ borderRadius: 18, backgroundColor: look().sheet, paddingHorizontal: 16, paddingVertical: 12, gap: 2, boxShadow: '0 6px 24px rgba(0,0,0,0.35)' }}>
          <Say cap={1.5} style={type(12, 16, 700, C.ink2)}>Browser harness</Say>
          <Say cap={1.5} style={type(16, 21, 700)}>{shown.title}</Say>
          <Say cap={1.5} style={type(15, 20, 400)}>{shown.body}</Say>
        </View>
      </Tap>
    </View>
  );
}

export function Sign({ kind }: { kind: 'off' | 'lock' }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden style={{ width: 132, height: 132, borderRadius: 66, backgroundColor: look().wash, borderWidth: 1.5, borderColor: look().line, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={64} height={64} viewBox="0 0 64 64">
        {kind === 'off' ? (
          <>
            <Path d="M32 10c-9 0-15 7-15 16v9l-5 9h40l-5-9v-9c0-9-6-16-15-16Z" stroke={look().title} strokeWidth={3.5} strokeLinejoin="round" fill="none" />
            <Path d="M26 50a6 6 0 0 0 12 0" stroke={look().title} strokeWidth={3.5} strokeLinecap="round" fill="none" />
            <Path d="M10 8l44 48" stroke={look().title} strokeWidth={3.5} strokeLinecap="round" />
          </>
        ) : (
          <>
            <Rect x={14} y={28} width={36} height={28} rx={6} stroke={look().title} strokeWidth={3.5} fill="none" />
            <Path d="M22 28v-8a10 10 0 0 1 20 0v8" stroke={look().title} strokeWidth={3.5} strokeLinecap="round" fill="none" />
            <Path d="M32 39v7" stroke={look().title} strokeWidth={3.5} strokeLinecap="round" />
          </>
        )}
      </Svg>
    </View>
  );
}
