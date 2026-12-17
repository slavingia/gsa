import { LinearGradient } from 'expo-linear-gradient';
import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, Line, LinearGradient as Fade, Path, Rect, Stop } from 'react-native-svg';

import { Tap } from '../components/motion';
import { Stamp } from '../components/stamp';
import { Texture } from '../components/texture';
import { Txt } from '../components/ui';
import { type } from '../theme';
import { pressed } from './hinge';

const DENIM = require('../../assets/tex/denim.jpg');
const BLUE = '#0A6FC2';
const HELD = 0.55;
const HOLD = 140;
const FOIL = '#DDBE74';
const FAINT = 'rgba(221,190,116,0.26)';

export const Latch = createContext<SharedValue<number> | null>(null);

export function Denim({ children }: { children?: ReactNode }) {
  return (
    <Texture source={DENIM} style={{ flex: 1 }}>
      <LinearGradient colors={['rgba(5,12,34,0.42)', 'rgba(5,12,34,0.58)']} style={StyleSheet.absoluteFill} />
      {children}
    </Texture>
  );
}

type ScreenProps = { title: string; line?: string; alert?: string | null; action?: ReactNode; children?: ReactNode };

export function Screen({ title, line, alert, action, children }: ScreenProps) {
  const insets = useSafeAreaInsets();
  return (
    <Denim>
      <View style={{ flex: 1, paddingTop: Math.max(insets.top, 10) + 34, paddingHorizontal: 28 }}>
        <Txt accessibilityRole="header" aria-level={1} style={[type(28, 34, 700, '#FFFFFF'), { textAlign: 'center' }]}>
          {title}
        </Txt>
        {alert ? <Alert>{alert}</Alert> : line ? <Txt accessibilityLiveRegion="polite" style={[type(16, 22, 500, '#DCE5F6'), { textAlign: 'center', marginTop: 8 }]}>{line}</Txt> : null}
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>{children}</View>
      </View>
      <View style={{ paddingHorizontal: 28, paddingBottom: Math.max(insets.bottom, 14) + 14, minHeight: 60 + Math.max(insets.bottom, 14) + 14 }}>{action}</View>
    </Denim>
  );
}

export function Alert({ children }: { children: string }) {
  return (
    <View accessibilityRole="alert" accessibilityLiveRegion="assertive" style={{ marginTop: 10, borderRadius: 12, backgroundColor: '#FDECEA', borderLeftWidth: 4, borderColor: '#B3261E', paddingHorizontal: 14, paddingVertical: 10 }}>
      <Txt style={type(15, 20, 600, '#7A1712')}>{children}</Txt>
    </View>
  );
}

type ButtonProps = { label: string; onPress: () => void; outline?: boolean; danger?: boolean; disabled?: boolean };

export function Button({ label, onPress, outline, danger, disabled }: ButtonProps) {
  const latch = useContext(Latch);
  const held = useSharedValue(disabled ? 1 : 0);
  useEffect(() => {
    if (latch) cancelAnimation(held);
    else held.set(withTiming(disabled ? 1 : 0, { duration: HOLD }));
  }, [disabled, held, latch]);
  const faded = useAnimatedStyle(() => ({ opacity: 1 - (1 - HELD) * held.value * (latch ? pressed(latch.value) : 1) }));
  return (
    <Tap accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress}>
      <Animated.View style={[{ minHeight: 60, borderRadius: 18, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: danger ? 'rgba(179,38,30,0.2)' : outline ? 'transparent' : BLUE, borderWidth: danger || outline ? 1.5 : 0, borderColor: danger ? '#FF8A80' : BLUE }, faded]}>
        <Txt style={[type(20, 26, 700, danger ? '#FFC9C4' : '#FFFFFF'), { textAlign: 'center' }]}>{label}</Txt>
      </Animated.View>
    </Tap>
  );
}

const W = 176;
const H = 250;

function stitches() {
  const inset = 9;
  const long = 6;
  const gap = 4.4;
  const out: [number, number, number, number][] = [];
  const run = (from: number, to: number) => {
    const count = Math.floor((to - from) / (long + gap));
    const slack = (to - from - count * (long + gap) + gap) / 2;
    return Array.from({ length: count }, (_, i) => from + slack + i * (long + gap));
  };
  const left = 16 + inset - 4;
  const across = run(left + 6, W - inset - 6);
  const down = run(inset + 6, H - inset - 6);
  for (const x of across) out.push([x, inset, x + long, inset]);
  for (const y of down) out.push([W - inset, y, W - inset, y + long]);
  for (const x of [...across].reverse()) out.push([x + long, H - inset, x, H - inset]);
  for (const y of [...down].reverse()) out.push([left, y + long, left, y]);
  return out;
}

const STITCHES = stitches();
const STARS = Array.from({ length: 13 }, (_, i) => {
  const angle = (i / 13) * Math.PI * 2 - Math.PI / 2;
  return [96 + Math.cos(angle) * 22, 120 + Math.sin(angle) * 22];
});
const STAR = 'M96 108.5l2.7 7.6 8 .2-6.4 4.9 2.3 7.7-6.6-4.6-6.6 4.6 2.3-7.7-6.4-4.9 8-.2z';

type BookletProps = { width: number; progress?: number; reading?: boolean; stamped?: boolean };

export function Booklet({ width, progress = 0, reading, stamped }: BookletProps) {
  const height = (width * H) / W;
  const sewn = Math.round(STITCHES.length * Math.min(1, Math.max(0, progress)));
  const seal = width * 0.36;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={stamped ? 'Your passport, stamped' : reading ? `Reading your passport, ${Math.round(progress * 100)} percent` : 'A passport'} style={{ width: width + 6, height: height + 6, transform: [{ rotate: '-3deg' }] }}>
      <View style={{ position: 'absolute', left: 6, top: 5, width, height, borderRadius: width * 0.05, backgroundColor: '#B9B19B' }} />
      <View style={{ position: 'absolute', left: 3, top: 3, width, height, borderRadius: width * 0.05, backgroundColor: '#EFE8D6' }} />
      <View style={{ width, height, borderRadius: width * 0.05, overflow: 'hidden', boxShadow: '0 14px 26px rgba(2,8,26,0.5)' }}>
        <Svg width={width} height={height} viewBox={`0 0 ${W} ${H}`}>
          <Defs>
            <Fade id="cover" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#26396A" />
              <Stop offset="1" stopColor="#111C3B" />
            </Fade>
            <Fade id="sheen" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.16" />
              <Stop offset="0.45" stopColor="#FFFFFF" stopOpacity="0" />
            </Fade>
          </Defs>
          <Rect width={W} height={H} fill="url(#cover)" />
          <Rect width={W} height={H} fill="url(#sheen)" />
          <Rect width={16} height={H} fill="#0C1530" opacity={0.55} />
          <Line x1={16} y1={0} x2={16} y2={H} stroke="#FFFFFF" strokeOpacity={0.12} />
          {STITCHES.map(([x1, y1, x2, y2], i) => (
            <Line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={i < sewn ? FOIL : FAINT} strokeWidth={1.7} strokeLinecap="round" />
          ))}
          <Circle cx={96} cy={120} r={31} fill="none" stroke={FOIL} strokeWidth={1.4} />
          <Circle cx={96} cy={120} r={27.5} fill="none" stroke={FOIL} strokeWidth={0.7} />
          {STARS.map(([x, y], i) => (
            <Circle key={i} cx={x} cy={y} r={1.25} fill={FOIL} />
          ))}
          <Path d={STAR} fill={FOIL} />
          {reading ? <Circle cx={96} cy={214} r={17} fill={FOIL} opacity={0.16} /> : null}
          <Rect x={84} y={207} width={24} height={14} rx={1.5} fill="none" stroke={FOIL} strokeWidth={1.5} strokeOpacity={reading || stamped ? 1 : 0.8} />
          <Line x1={84} y1={214} x2={91.5} y2={214} stroke={FOIL} strokeWidth={1.5} />
          <Line x1={100.5} y1={214} x2={108} y2={214} stroke={FOIL} strokeWidth={1.5} />
          <Circle cx={96} cy={214} r={4.5} fill={reading ? FOIL : 'none'} stroke={FOIL} strokeWidth={1.5} />
        </Svg>
        <View aria-hidden style={{ position: 'absolute', left: (width * 16) / W, right: 0, top: height * 0.13, alignItems: 'center' }}>
          <Txt allowFontScaling={false} numberOfLines={1} style={[type(width * 0.105, width * 0.13, 700, FOIL), { letterSpacing: width * 0.022 }]}>PASSPORT</Txt>
        </View>
        <View aria-hidden style={{ position: 'absolute', left: (width * 16) / W, right: 0, top: height * 0.655, alignItems: 'center' }}>
          <Txt allowFontScaling={false} numberOfLines={1} style={[type(width * 0.041, width * 0.06, 600, FOIL), { letterSpacing: width * 0.004, textTransform: 'uppercase' }]}>United States of America</Txt>
        </View>
      </View>
      {stamped ? (
        <View style={{ position: 'absolute', right: -width * 0.06, bottom: height * 0.03, transform: [{ rotate: '-8deg' }] }}>
          <Stamp size={seal} fill="#FFFFFF" check="#12306B" />
        </View>
      ) : null}
    </View>
  );
}

export function Pick({ label, checked, onPress }: { label: string; checked: boolean; onPress: () => void }) {
  return (
    <Tap accessibilityRole="radio" accessibilityLabel={`Browser harness: ${label}`} accessibilityState={{ checked }} onPress={onPress} style={{ minHeight: 28, paddingHorizontal: 6, justifyContent: 'center' }}>
      <Txt style={[type(12, 16, 700, checked ? '#FFFFFF' : 'rgba(255,255,255,0.6)'), { textDecorationLine: checked ? 'underline' : 'none' }]}>{label}</Txt>
    </Tap>
  );
}
