import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useDerivedValue, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, Ellipse, Line, LinearGradient as Fade, Path, Rect, Stop } from 'react-native-svg';

import { Tap } from '../components/motion';
import { Stamp } from '../components/stamp';
import { Texture } from '../components/texture';
import { Txt } from '../components/ui';
import { useFrame, useShort } from '../frame';
import { type } from '../theme';
import { CLOSE_MS, DISTANCE, flip, LIFT_MS, OPEN_MS, PHONE_MS, travel } from './marks';
import { fill, W as words } from './words';

const DENIM = require('../../assets/tex/denim.jpg');
const BLUE = '#0A6FC2';
const FOIL = '#DDBE74';
const FAINT = 'rgba(221,190,116,0.26)';

export function Denim({ children }: { children?: ReactNode }) {
  return (
    <Texture source={DENIM} style={{ flex: 1 }}>
      <LinearGradient colors={['rgba(5,12,34,0.42)', 'rgba(5,12,34,0.58)']} style={StyleSheet.absoluteFill} />
      {children}
    </Texture>
  );
}

type ScreenProps = { title: string; line?: string; alert?: string | null; action?: ReactNode; harness?: boolean; children?: ReactNode };

export function Screen({ title, line, alert, action, harness, children }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const heading = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    if (Platform.OS === 'web' && heading.current instanceof HTMLElement) heading.current.focus({ preventScroll: true });
  }, [title]);
  return (
    <Denim>
      <View style={{ flex: 1, paddingTop: Math.max(insets.top, 10) + 34, paddingHorizontal: 28 }}>
        <View ref={heading} accessible accessibilityRole="header" aria-level={1} tabIndex={Platform.OS === 'web' ? -1 : undefined}>
          <Txt style={[type(28, 34, 700, '#FFFFFF'), { textAlign: 'center' }]}>{title}</Txt>
        </View>
        {alert ? <Alert>{alert}</Alert> : line ? <Txt accessibilityLiveRegion="polite" style={[type(16, 22, 500, '#DCE5F6'), { textAlign: 'center', marginTop: 8 }]}>{line}</Txt> : null}
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>{children}</View>
      </View>
      <View style={{ paddingHorizontal: 28, paddingBottom: Math.max(insets.bottom, 14) + 14, minHeight: (harness ? 86 : 60) + Math.max(insets.bottom, 14) + 14 }}>
        {harness ? <Txt style={[type(13, 18, 600, '#DCE5F6'), { textAlign: 'center', marginBottom: 8 }]}>{words.done.harness}</Txt> : null}
        {action}
      </View>
    </Denim>
  );
}

export function Alert({ title, children }: { title?: string; children: string }) {
  return (
    <View accessibilityRole="alert" accessibilityLiveRegion="assertive" style={{ marginTop: 10, borderRadius: 12, backgroundColor: '#FDECEA', borderLeftWidth: 4, borderColor: '#B3261E', paddingHorizontal: 14, paddingVertical: 10 }}>
      {title ? <Txt accessibilityRole="header" aria-level={2} style={type(16, 22, 700, '#7A1712')}>{title}</Txt> : null}
      <Txt style={type(15, 20, 600, '#7A1712')}>{children}</Txt>
    </View>
  );
}

type ButtonProps = { label: string; description?: { id: string; text: string }; onPress: () => void; outline?: boolean; disabled?: boolean };

export function Button({ label, description, onPress, outline, disabled }: ButtonProps) {
  return (
    <Tap accessibilityRole="button" accessibilityLabel={label} accessibilityHint={description?.text} aria-describedby={description?.id} accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress} style={{ opacity: disabled ? 0.55 : 1 }}>
      <View style={{ minHeight: 60, borderRadius: 18, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: outline ? 'transparent' : BLUE, borderWidth: outline ? 1.5 : 0, borderColor: BLUE }}>
        <Txt style={[type(20, 26, 700, '#FFFFFF'), { textAlign: 'center' }]}>{label}</Txt>
      </View>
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

function Jacket({ width, stamped }: { width: number; stamped?: boolean }) {
  const height = (width * H) / W;
  return (
    <View style={{ width, height, borderRadius: width * 0.05, overflow: 'hidden' }}>
      <Svg aria-hidden width={width} height={height} viewBox={`0 0 ${W} ${H}`}>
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
          <Line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={stamped ? FOIL : FAINT} strokeWidth={1.7} strokeLinecap="round" />
        ))}
        <Circle cx={96} cy={120} r={31} fill="none" stroke={FOIL} strokeWidth={1.4} />
        <Circle cx={96} cy={120} r={27.5} fill="none" stroke={FOIL} strokeWidth={0.7} />
        {STARS.map(([x, y], i) => (
          <Circle key={i} cx={x} cy={y} r={1.25} fill={FOIL} />
        ))}
        <Path d={STAR} fill={FOIL} />
        <Rect x={84} y={207} width={24} height={14} rx={1.5} fill="none" stroke={FOIL} strokeWidth={1.5} strokeOpacity={stamped ? 1 : 0.8} />
        <Line x1={84} y1={214} x2={91.5} y2={214} stroke={FOIL} strokeWidth={1.5} />
        <Line x1={100.5} y1={214} x2={108} y2={214} stroke={FOIL} strokeWidth={1.5} />
        <Circle cx={96} cy={214} r={4.5} fill="none" stroke={FOIL} strokeWidth={1.5} />
      </Svg>
      <View aria-hidden style={{ position: 'absolute', left: (width * 16) / W, right: 0, top: height * 0.13, alignItems: 'center' }}>
        <Txt allowFontScaling={false} numberOfLines={1} style={[type(width * 0.105, width * 0.13, 700, FOIL), { letterSpacing: width * 0.022 }]}>{words.passport.name}</Txt>
      </View>
      <View aria-hidden style={{ position: 'absolute', left: (width * 16) / W, right: 0, top: height * 0.655, alignItems: 'center' }}>
        <Txt allowFontScaling={false} numberOfLines={1} style={[type(width * 0.041, width * 0.06, 600, FOIL), { letterSpacing: width * 0.004, textTransform: 'uppercase' }]}>{words.passport.country}</Txt>
      </View>
    </View>
  );
}

function BookletStamp({ width, height, delay }: { width: number; height: number; delay?: number }) {
  return (
    <View style={{ position: 'absolute', right: -width * 0.06, bottom: height * 0.03, transform: [{ rotate: '-8deg' }] }}>
      <Stamp size={width * 0.36} fill="#FFFFFF" check="#12306B" delay={delay} />
    </View>
  );
}

export function Booklet({ compact, stamped }: { compact?: boolean; stamped?: boolean }) {
  const width = (useShort() ? 170 : 220) - (compact ? 80 : 0);
  const height = (width * H) / W;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={stamped ? words.passport.verified : words.passport.booklet} style={{ width: width + 6, height: height + 6, transform: [{ rotate: '-3deg' }] }}>
      <View style={{ position: 'absolute', left: 6, top: 5, width, height, borderRadius: width * 0.05, backgroundColor: '#B9B19B', boxShadow: '0 14px 26px rgba(2,8,26,0.5)' }} />
      <View style={{ position: 'absolute', left: 3, top: 3, width, height, borderRadius: width * 0.05, backgroundColor: '#EFE8D6' }} />
      <Jacket width={width} stamped={stamped} />
      {stamped ? <BookletStamp width={width} height={height} /> : null}
    </View>
  );
}

export function Pick({ label, checked, onPress }: { label: string; checked: boolean; onPress: () => void }) {
  return (
    <Tap accessibilityRole="radio" accessibilityLabel={`Browser harness: ${label}`} accessibilityState={{ checked }} tabIndex={checked ? 0 : -1} onPress={onPress} style={{ minHeight: 28, paddingHorizontal: 6, justifyContent: 'center' }}>
      <Txt style={[type(12, 16, 700, checked ? '#FFFFFF' : 'rgba(255,255,255,0.6)'), { textDecorationLine: checked ? 'underline' : 'none' }]}>{label}</Txt>
    </Tap>
  );
}

const WAVES = Array.from({ length: 32 }, (_, i) => `M0 ${78 + i * 4} C68 ${i * 6 - 38} 112 ${294 - i} 176 ${136 + i * 3}`).join('');
const ROWS = [203, 218].map((y) => Array.from({ length: 29 }, (_, i) => `M${20 + i * 4.9} ${y}v8`).join('')).join('');

function Paper({ width, inside, framed }: { width: number; inside?: boolean; framed?: boolean }) {
  const height = (width * H) / W;
  return (
    <View style={{ width, height, borderRadius: width * 0.05, overflow: 'hidden', backgroundColor: '#142751' }}>
      <Svg width={width} height={height} viewBox={`0 0 ${W} ${H}`}>
        <Rect x={inside ? 4 : -8} y={4} width={180} height={242} rx={7} fill={inside ? '#DEE6EB' : '#FAF6E9'} />
        {inside ? (
          <>
            <Rect x={14} y={14} width={168} height={222} rx={4} stroke="#A1B2BF" fill="none" />
            <Path d={WAVES} stroke="#9AAEBC" strokeWidth={0.8} fill="none" />
          </>
        ) : (
          <>
            <Rect x={18} y={23} width={61} height={80} rx={5} fill="#DBE2E4" />
            <Ellipse cx={48.5} cy={62} rx={20} ry={28} fill="#F5F6F1" stroke="#A6B4BC" strokeWidth={2} />
            <Path d="M94 32h58 M94 56h39 M94 80h51 M22 126h123 M22 149h92 M22 172h113" fill="none" stroke="#939FA6" strokeWidth={7} strokeLinecap="round" />
            <Path d={ROWS} stroke="#344665" strokeWidth={2.7} />
            {framed ? <Rect x={11} y={194} width={155} height={41} rx={6} fill="none" stroke="#D88909" strokeWidth={3.5} /> : null}
          </>
        )}
        <Rect x={inside ? 161 : 0} y={4} width={15} height={242} fill="#172748" opacity={0.06} />
        <Rect x={inside ? 171 : 0} y={4} width={5} height={242} fill="#172748" opacity={0.14} />
      </Svg>
    </View>
  );
}

const percent = (progress: number) => Math.round(progress * 100);

function Phone({ width, progress }: { width: number; progress?: number }) {
  const height = width * 1.92;
  const sewn = Math.round(STITCHES.length * (progress ?? 0));
  return (
    <View style={{ width, height, borderRadius: width * 0.18, backgroundColor: '#122044', borderWidth: 3, borderColor: '#E4EAF2', boxShadow: '0 6px 14px rgba(2,8,26,0.48)', alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ position: 'absolute', top: 6, width: width * 0.3, height: 4, borderRadius: 2, backgroundColor: '#93A3C0' }} />
      <Svg width={width * 0.78} height={width * 0.78} viewBox="0 0 100 100">
        {STITCHES.map((_, i) => {
          const angle = (i * Math.PI * 2) / STITCHES.length;
          const x = Math.sin(angle);
          const y = -Math.cos(angle);
          return <Line key={i} x1={50 + 40 * x} y1={50 + 40 * y} x2={50 + 47 * x} y2={50 + 47 * y} stroke={i < sewn ? FOIL : FAINT} strokeWidth={2.5} />;
        })}
        {progress === undefined ? <Path d="M35 43h30v16H35z M35 51h9m12 0h9 M56 51a6 6 0 1 1-12 0 6 6 0 1 1 12 0" stroke={FOIL} fill="none" strokeWidth={2.5} /> : null}
      </Svg>
      {progress !== undefined ? (
        <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
          <Txt allowFontScaling={false} style={type(width * 0.21, width * 0.26, 700, '#FFFFFF')}>{percent(progress)}%</Txt>
        </View>
      ) : null}
      <View style={{ position: 'absolute', bottom: 5, width: width * 0.4, height: 3, borderRadius: 2, backgroundColor: '#93A3C0' }} />
    </View>
  );
}

type ScanProps = {
  phase: 'opening' | 'page' | 'phone' | 'failed' | 'verified';
  progress?: number;
  onOpen?: () => void;
};

export function ScanBooklet({ phase, progress, onOpen }: ScanProps) {
  const frame = useFrame();
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const top = Math.max(insets.top, 10) + 98;
  const available = frame.height * 0.55 - top;
  const width = Math.max(80, Math.floor(Math.min(164, (frame.width - 48) / 2, (available - 40) / 1.7)));
  const height = (width * H) / W;
  const gap = Math.max(0, Math.round((available - height * 1.15) * 0.68));
  const closing = phase === 'verified';
  const end = LIFT_MS + CLOSE_MS;
  const clock = useSharedValue(closing && still ? end : phase === 'opening' || closing ? 0 : OPEN_MS);

  useEffect(() => {
    if (phase === 'opening') {
      const start = requestAnimationFrame(() => {
        if (still) {
          clock.set(OPEN_MS);
          onOpen?.();
          return;
        }
        clock.set(withTiming(OPEN_MS, { duration: OPEN_MS, easing: Easing.linear }, (done) => {
          if (done && onOpen) scheduleOnRN(onOpen);
        }));
      });
      return () => cancelAnimationFrame(start);
    }
    if (still) return;
    if (closing) clock.set(withTiming(end, { duration: end, easing: Easing.linear }));
    else if (phase === 'phone') clock.set(withTiming(OPEN_MS + PHONE_MS, { duration: PHONE_MS, easing: Easing.linear }));
    else clock.set(OPEN_MS);
  }, [clock, closing, end, onOpen, phase, still]);

  const pose = useDerivedValue(() => flip(clock.value - (closing ? LIFT_MS : 0), closing));
  const book = useAnimatedStyle(() => {
    const { spine, angle } = pose.value;
    const shut = 1 - angle / 180;
    const drop = closing ? shut : 0;
    return { transform: [{ translateY: drop * frame.height * 0.16 }, { translateX: spine * width * (1 + 0.25 * drop) }, { scale: 1 + 0.25 * drop }, { rotate: `${-3 * shut}deg` }] };
  });
  const front = useAnimatedStyle(() => ({
    transform: [{ perspective: DISTANCE * width }, { rotateY: `${-pose.value.angle}deg` }],
  }));
  const back = useAnimatedStyle(() => ({
    transform: [{ perspective: DISTANCE * width }, { rotateY: `${180 - pose.value.angle}deg` }],
  }));
  const rim = useAnimatedStyle(() => {
    const { offset, depth, magnification } = pose.value;
    return { transform: [{ translateX: offset * width }, { scaleX: depth }, { scaleY: magnification }] };
  });
  const phone = useAnimatedStyle(() => {
    const away = closing ? travel(clock.value, LIFT_MS) : 1 - travel(clock.value - OPEN_MS, PHONE_MS);
    return { transform: [{ translateX: away * frame.width * 0.65 }, { translateY: away * height * 0.32 }, { rotate: `${away * 12}deg` }] };
  });
  const leaf = { ...StyleSheet.absoluteFill, backfaceVisibility: 'hidden' } as const;
  const label = closing ? words.passport.verified : progress !== undefined ? fill(words.passport.reading, String(percent(progress))) : phase === 'page' ? words.passport.framed : phase === 'opening' ? words.passport.booklet : words.passport.open;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ width: 2 * width, height, marginTop: phase === 'failed' ? 0 : gap }}>
      <Animated.View aria-hidden style={[StyleSheet.absoluteFill, book]}>
        <View style={{ marginLeft: width, width, height, borderRadius: width * 0.05, boxShadow: '3px 4px 0 #B9B19B, 0 14px 26px rgba(2,8,26,0.5)' }}>
          <Paper width={width} framed={phase === 'page'} />
        </View>
        <Animated.View style={[leaf, { alignItems: 'flex-end' }, front]} shouldRasterizeIOS renderToHardwareTextureAndroid>
          <Jacket width={width} stamped={closing} />
        </Animated.View>
        <Animated.View style={[leaf, back]} shouldRasterizeIOS renderToHardwareTextureAndroid>
          <Paper width={width} inside />
        </Animated.View>
        <Animated.View style={[{ position: 'absolute', left: width - 1, top: 4, bottom: 4, width: 2, borderRadius: 1, backgroundColor: '#B9B19B' }, rim]} />
        {closing ? <BookletStamp width={width} height={height} delay={still ? 0 : end} /> : null}
      </Animated.View>
      {phase === 'phone' || (closing && !still) ? (
        <Animated.View aria-hidden style={[{ position: 'absolute', left: width * 1.22, top: height * 0.39 }, !still && phone]}>
          <Phone width={width * 0.56} progress={closing ? 1 : progress} />
        </Animated.View>
      ) : null}
    </View>
  );
}
