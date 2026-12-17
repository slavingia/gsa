import { memo, useEffect, useMemo, useRef } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { Image, Platform, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useDerivedValue, useReducedMotion, useSharedValue, withTiming, type DerivedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, Ellipse, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { Stamp } from '../components/stamp';
import { Texture } from '../components/texture';
import { Txt } from '../components/ui';
import { useFrame, useShort } from '../frame';
import { type } from '../theme';
import { back, blob, BOARD, eagle, EAGLE, FAR, front, K, M, over, R, rest, riffle, scene, shut, type Fit, type Frame, type Plan } from './riffle';
import { W as words } from './words';

const COVER = require('../../assets/passport/cover.webp');
const FOIL = require('../../assets/passport/foil.png');
const WEAVE = require('../../assets/tex/weave.png');
const PAGES: Record<string, number> = {
  p08: require('../../assets/passport/p08.webp'),
  p09: require('../../assets/passport/p09.webp'),
  p17: require('../../assets/passport/p17.webp'),
  p18: require('../../assets/passport/p18.webp'),
  p28: require('../../assets/passport/p28.webp'),
  p29: require('../../assets/passport/p29.webp'),
};

const GROUND = '#3F5F82';
const MAIN = '#1B1E24';
const PAPER = '#E6D3EE';
const INK = '#1F252D';
const PSHADE = '#9696B1';
const EDGE = '#C8BCD7';
const BOARDS = '#1E2329';
const ENDPAPER = '#E3D0E6';
const LIT = '#C4AB8D';

const PAGE = { w: 154, h: 218.68 };
const SW = PAGE.w / K;
const SPAN = 3600000;
const WEB = Platform.OS === 'web';
const IDENTITY = [1, 0, 0, 1, 0, 0];
const TALL = PAGE.h / R;
const LAP = 0.75;
const COLUMNS = Array.from({ length: K }, (_, j) => j);
const BANDS_DOWN = Array.from({ length: R }, (_, r) => r);
const LEAVES = Array.from({ length: M }, (_, i) => i);
const BIRDS = Array.from({ length: 6 }, (_, i) => eagle(i).map((part) => blob(part, PAGE.w, PAGE.h)));
const BASE_BIRD = eagle(M).map((part) => blob(part, 400, 568));
const ROWS = [115, 124].map((y) => Array.from({ length: 30 }, (_, i) => `M${8 + i * 2.9} ${y}v5`).join('')).join('');

type Matrix = { transform: never };

function put(m: number[]) {
  'worklet';
  return [{ matrix: WEB ? m : [m[0], m[1], 0, 0, m[2], m[3], 0, 0, 0, 0, 1, 0, m[4], m[5], 0, 1] }] as never;
}

const PARKED: Matrix = { transform: put(IDENTITY) };

export type Phase = 'opening' | 'page' | 'found' | 'reading' | 'read' | 'settle';

type Use = { phase: Phase; progress?: number; onOpen?: () => void; onClosed?: () => void };

export type Scan = { frame: DerivedValue<Frame>; box: { w: number; h: number }; top: number; s: number; phase: Phase; progress?: number };

export function useBook({ phase, progress, onOpen, onClosed }: Use): Scan {
  const view = useFrame();
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const top = Math.max(insets.top, 10) + 12;
  const s = Math.min(view.width / 1080, (view.height * 0.55 - top - 78) / 900);
  const width = view.width;
  const fit: Fit = useMemo(() => ({ s, x: width / 2 - 540 * s, y: -416 * s }), [s, width]);
  const clock = useSharedValue(0);
  const plan = useSharedValue<Plan>(rest());
  const held = useRef<Plan | null>(null);
  const began = useRef(0);

  useEffect(() => {
    if (still) {
      const resting = phase === 'found' || phase === 'reading';
      plan.set({ ...rest(), phone: resting ? -100 : FAR, close: phase === 'read' ? -100 : FAR, glow: phase === 'read' });
      return;
    }
    if (!held.current) {
      held.current = rest();
      began.current = performance.now();
      clock.set(withTiming(SPAN, { duration: SPAN, easing: Easing.linear }));
    }
    const now = (performance.now() - began.current) / 1000;
    let next = held.current;
    if (next.close !== FAR && phase !== 'read' && phase !== 'settle') next = rest();
    if (next.open === FAR) next = { ...next, open: now };
    if ((phase === 'found' || phase === 'reading') && next.phone === FAR) next = { ...next, phone: Math.max(now, next.open + 0.9) };
    if (phase === 'reading') {
      if (next.read === FAR) next = { ...next, read: now };
      next = riffle(next, progress ?? 0, now);
    }
    if (phase === 'read' || phase === 'settle') next = shut(next, now, phase === 'read');
    if (next !== held.current) {
      held.current = next;
      plan.set(next);
    }
  }, [clock, phase, plan, progress, still]);

  useEffect(() => {
    if (phase !== 'opening' || !onOpen) return;
    const wait = setTimeout(onOpen, still ? 0 : 1500);
    return () => clearTimeout(wait);
  }, [onOpen, phase, still]);

  useEffect(() => {
    if ((phase !== 'read' && phase !== 'settle') || !onClosed) return;
    const left = held.current ? over(held.current) * 1000 - (performance.now() - began.current) : phase === 'read' ? 900 : 0;
    const wait = setTimeout(onClosed, Math.max(0, left));
    return () => clearTimeout(wait);
  }, [onClosed, phase, still]);

  const frame = useDerivedValue(() => scene(clock.value / 1000, plan.value, fit, PAGE));
  return { frame, box: { w: width, h: 900 * s }, top, s, phase, progress };
}

type Layer = { frame: DerivedValue<Frame> };

const Flat = memo(function Flat({ frame, pick, w, h, children }: Layer & { pick: (f: Frame) => number[] | null; w: number; h: number; children?: React.ReactNode }) {
  const move = useAnimatedStyle(() => {
    const m = pick(frame.value);
    return m ? { opacity: 1, transform: put(m) } : { opacity: 0, transform: PARKED.transform };
  });
  return <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: w, height: h }, move]}>{children}</Animated.View>;
});

const pickBoard = (f: Frame) => {
  'worklet';
  return f.board;
};
const pickBase = (f: Frame) => {
  'worklet';
  return f.base;
};
const pickCover = (f: Frame) => {
  'worklet';
  return f.face ? f.cover : null;
};
const pickLining = (f: Frame) => {
  'worklet';
  return f.face ? null : f.cover;
};
const pickPhone = (f: Frame) => {
  'worklet';
  return f.held > 0 ? f.phone : null;
};
const pickBlock = [0, 1, 2].map((n) => (f: Frame) => {
  'worklet';
  return f.blocks[n];
});
const pickCast = [0, 1, 2].map((n) => (f: Frame) => {
  'worklet';
  return f.casts[n];
});

const LeafCast = memo(function LeafCast({ frame, i }: Layer & { i: number }) {
  const move = useAnimatedStyle(() => {
    const m = frame.value.leaves[i].cast;
    return m ? { opacity: 1, transform: put(m) } : { opacity: 0, transform: PARKED.transform };
  });
  return <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: 100, height: 100, backgroundColor: MAIN }, move]} />;
});

function Bird({ paths, left, w, h }: { paths: string[]; left: number; w: number; h: number }) {
  const x = EAGLE.u0 * w;
  const tall = (1 - EAGLE.v0) * h;
  return (
    <Svg style={{ position: 'absolute', left: x - left, top: 0 }} width={w - x} height={tall} viewBox={`${x} 0 ${w - x} ${tall}`}>
      {paths.map((d, n) => (
        <Path key={n} d={d} fill={INK} />
      ))}
    </Svg>
  );
}

function DataPage({ left, top, framed }: { left: number; top: number; framed: boolean }) {
  return (
    <Svg style={{ position: 'absolute', left: -left, top: -top }} width={PAGE.w} height={PAGE.h} viewBox="0 0 100 142" preserveAspectRatio="none">
      <Rect width={100} height={142} fill={PAPER} />
      <Rect x={7} y={14} width={30} height={40} rx={3} fill="#D5C6E0" />
      <Ellipse cx={22} cy={33} rx={10} ry={13.5} fill="#EFE3F4" stroke={PSHADE} strokeWidth={1} />
      <Path d="M45 18h40M45 30h27M45 42h34M9 68h70M9 80h52M9 92h62" fill="none" stroke={PSHADE} strokeWidth={3.6} strokeLinecap="round" />
      <Path d={ROWS} stroke={INK} strokeWidth={1.4} opacity={0.78} />
      {framed ? <Rect x={4} y={109} width={92} height={26} rx={3.5} fill="none" stroke="#D88909" strokeWidth={2.2} /> : null}
    </Svg>
  );
}

type Light = { base: object; tilt: object };

const Piece = memo(function Piece({ frame, i, j, r, recto, framed, base, tilt }: Layer & Light & { i: number; j: number; r: number; recto: boolean; framed: boolean }) {
  const move = useAnimatedStyle(() => {
    const leaf = frame.value.leaves[i];
    return leaf.on && leaf.recto === recto ? { transform: put(leaf.m[j * R + r]) } : PARKED;
  });
  const left = j * SW;
  const top = r * TALL;
  const picture = { position: 'absolute', left: -left, top: -top, width: PAGE.w, height: PAGE.h } as const;
  const last = j === K - 1;
  const free = last ? { borderTopRightRadius: r === 0 ? 5 : 0, borderBottomRightRadius: r === R - 1 ? 5 : 0 } : null;
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: SW + (last ? 0 : LAP), height: TALL + (r === R - 1 ? 0 : LAP), overflow: 'hidden' }, free, move]}>
      {!recto ? (
        <Image source={PAGES[back(i)]} style={[picture, { transform: [{ scaleX: -1 }] }]} />
      ) : i === 0 ? (
        <DataPage left={left} top={top} framed={framed} />
      ) : (
        <>
          <Image source={PAGES[front(i)]} style={picture} />
          {j >= 4 && r === 0 ? <Bird paths={BIRDS[i % 6]} left={left} w={PAGE.w} h={PAGE.h} /> : null}
        </>
      )}
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: MAIN }, base]} />
      <Animated.View style={[StyleSheet.absoluteFill, tilt]}>
        <LinearGradient colors={['rgba(27,30,36,0)', MAIN]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
      </Animated.View>
    </Animated.View>
  );
});

const Column = memo(function Column({ frame, i, j, recto, framed }: Layer & { i: number; j: number; recto: boolean; framed: boolean }) {
  const base = useAnimatedStyle(() => {
    const leaf = frame.value.leaves[i];
    return { opacity: leaf.on && leaf.recto === recto ? leaf.base[j] : 0 };
  });
  const tilt = useAnimatedStyle(() => {
    const leaf = frame.value.leaves[i];
    const slope = leaf.on && leaf.recto === recto ? leaf.tilt[j] : 0;
    return { opacity: Math.abs(slope), transform: [{ scaleX: slope < 0 ? -1 : 1 }] };
  });
  return (
    <>
      {BANDS_DOWN.map((r) => (
        <Piece key={r} frame={frame} i={i} j={j} r={r} recto={recto} framed={framed} base={base} tilt={tilt} />
      ))}
    </>
  );
});

const Side = memo(function Side({ frame, i, recto, framed }: Layer & { i: number; recto: boolean; framed: boolean }) {
  const show = useAnimatedStyle(() => {
    const leaf = frame.value.leaves[i];
    return { opacity: leaf.on && leaf.recto === recto ? 1 : 0 };
  });
  return (
    <Animated.View style={[StyleSheet.absoluteFill, show]}>
      {COLUMNS.map((j) => (
        <Column key={j} frame={frame} i={i} j={j} recto={recto} framed={framed} />
      ))}
    </Animated.View>
  );
});

function Chip() {
  return (
    <Svg width={32} height={21.2} viewBox="0 0 32 21">
      <Rect width={32} height={21} rx={1.6} fill={LIT} />
      <Path d="M0 10.5H32" stroke={MAIN} strokeWidth={2} />
      <Circle cx={16} cy={10.5} r={4.4} fill={LIT} stroke={MAIN} strokeWidth={2} />
    </Svg>
  );
}

const BANDS = [
  { wide: 1.2, opacity: 0.3 },
  { wide: 0.8, opacity: 0.3 },
  { wide: 0.4, opacity: 0.4 },
];

const Band = memo(function Band({ frame, wide, opacity }: Layer & { wide: number; opacity: number }) {
  const width = BOARD.w * wide;
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: BOARD.w * (1.7 - 2.4 * frame.value.glint) - width / 2 }] }));
  const hold = useAnimatedStyle(() => ({ transform: [{ translateX: -(BOARD.w * (1.7 - 2.4 * frame.value.glint) - width / 2) }] }));
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width, height: BOARD.h, overflow: 'hidden' }, slide]}>
      <Animated.Image source={FOIL} tintColor={PAPER} style={[{ position: 'absolute', left: 0, top: 0, width: BOARD.w, height: BOARD.h, opacity }, hold]} />
    </Animated.View>
  );
});

const Ring = memo(function Ring({ frame, n }: Layer & { n: number }) {
  const grow = useAnimatedStyle(() => {
    const ring = frame.value.rings[n];
    return { opacity: ring.opacity, transform: [{ scale: ring.scale }] };
  });
  return <Animated.View style={[{ position: 'absolute', left: 181.3, top: 525.7, width: 60, height: 60, borderRadius: 30, borderWidth: 2.5, borderColor: LIT }, grow]} />;
});

const Lid = memo(function Lid({ frame }: Layer) {
  const lit = useAnimatedStyle(() => ({ opacity: frame.value.lit }));
  return (
    <Flat frame={frame} pick={pickCover} w={BOARD.w} h={BOARD.h}>
      <View style={[StyleSheet.absoluteFill, { borderTopLeftRadius: 6, borderBottomLeftRadius: 6, borderTopRightRadius: 18, borderBottomRightRadius: 18, overflow: 'hidden', backgroundColor: MAIN }]}>
        <Image source={COVER} style={{ width: BOARD.w, height: BOARD.h }} />
        {BANDS.map((band) => (
          <Band key={band.wide} frame={frame} wide={band.wide} opacity={band.opacity} />
        ))}
      </View>
      <Ring frame={frame} n={0} />
      <Ring frame={frame} n={1} />
      <Animated.View style={[{ position: 'absolute', left: 195.3, top: 545.1 }, lit]}>
        <Chip />
      </Animated.View>
    </Flat>
  );
});

const Phone = memo(function Phone({ frame, percent }: Layer & { percent: number | null }) {
  const seen = useAnimatedStyle(() => ({ opacity: frame.value.held }));
  return (
    <Flat frame={frame} pick={pickPhone} w={212} h={420}>
      <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: 36, borderWidth: 7, borderColor: '#FFFFFF', backgroundColor: 'rgba(12,22,48,0.3)', alignItems: 'center', justifyContent: 'center' }, seen]}>
        <View style={{ position: 'absolute', top: 16, width: 64, height: 9, borderRadius: 5, backgroundColor: 'rgba(255,255,255,0.75)' }} />
        {percent === null ? null : (
          <>
            <Txt allowFontScaling={false} style={type(50, 58, 700, '#FFFFFF')}>{percent}%</Txt>
            <View style={{ marginTop: 14, width: 132, height: 10, borderRadius: 5, backgroundColor: 'rgba(255,255,255,0.28)', overflow: 'hidden' }}>
              <View style={{ width: `${percent}%`, height: 10, backgroundColor: '#FFFFFF' }} />
            </View>
          </>
        )}
      </Animated.View>
    </Flat>
  );
});

export const percentOf = (progress: number) => Math.round(progress * 100);

const Stage = memo(function Stage({ frame, framed }: Layer & { framed: boolean }) {
  return (
    <>
      <View style={[StyleSheet.absoluteFill, { opacity: 0.34 }]}>
        {pickCast.map((pick, n) => (
          <Flat key={n} frame={frame} pick={pick} w={100} h={100}>
            <View style={{ flex: 1, backgroundColor: MAIN }} />
          </Flat>
        ))}
        {LEAVES.map((i) => (
          <LeafCast key={i} frame={frame} i={i} />
        ))}
      </View>
      <Flat frame={frame} pick={pickBoard} w={BOARD.w} h={BOARD.h}>
        <View style={{ flex: 1, borderRadius: 16, backgroundColor: BOARDS }} />
      </Flat>
      {[0, 1].map((n) => (
        <Flat key={n} frame={frame} pick={pickBlock[n]} w={100} h={10}>
          <View style={{ flex: 1, backgroundColor: EDGE }} />
        </Flat>
      ))}
      <Flat frame={frame} pick={pickLining} w={BOARD.w} h={BOARD.h}>
        <View style={{ flex: 1, borderRadius: 16, backgroundColor: BOARDS, padding: 7 }}>
          <View style={{ flex: 1, borderRadius: 10, backgroundColor: ENDPAPER }} />
        </View>
      </Flat>
      <Flat frame={frame} pick={pickBlock[2]} w={100} h={10}>
        <View style={{ flex: 1, backgroundColor: EDGE }} />
      </Flat>
      {LEAVES.map((i) => (
        <Side key={i} frame={frame} i={i} recto={false} framed={false} />
      ))}
      <Flat frame={frame} pick={pickBase} w={400} h={568}>
        <Image source={PAGES.p29} style={{ width: 400, height: 568 }} />
        <Bird paths={BASE_BIRD} left={0} w={400} h={568} />
      </Flat>
      {LEAVES.map((n) => (
        <Side key={n} frame={frame} i={M - 1 - n} recto framed={framed} />
      ))}
      <Lid frame={frame} />
    </>
  );
});

export function Book({ scan, label }: { scan: Scan; label: string }) {
  const { frame, box, phase, progress } = scan;
  const percent = (phase === 'reading' || phase === 'read') && progress !== undefined ? percentOf(phase === 'read' ? 1 : progress) : null;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ width: box.w, height: box.h }}>
      <View aria-hidden style={[StyleSheet.absoluteFill, { pointerEvents: 'none' }]}>
        <Stage frame={frame} framed={phase === 'page'} />
        <Phone frame={frame} percent={percent} />
      </View>
    </View>
  );
}

const Fold = memo(function Fold({ frame, n, s, tall }: Layer & { n: number; s: number; tall: number }) {
  const wave = 2 * Math.PI * 260 * s;
  const swell = 60 * s;
  const sway = useAnimatedStyle(() => {
    const f = frame.value;
    const turn = (f.t * (1.4 + n * 0.35) + n * 1.3) / (2 * Math.PI);
    return { transform: [{ translateX: 150 * s * f.wind * Math.sin(0.8 * f.t + 0.6 + n * 0.4) }, { translateY: -(turn - Math.floor(turn)) * wave }] };
  });
  const d = useMemo(() => {
    let path = 'M0 0';
    for (let y = 0; y <= tall + wave + 24; y += 24) path += `L${(2 * swell + swell * Math.sin((2 * Math.PI * y) / wave)).toFixed(1)} ${y}`;
    return `${path}L0 ${tall + wave + 24}Z`;
  }, [swell, tall, wave]);
  return (
    <Animated.View style={[{ position: 'absolute', left: (-70 + n * 52) * s - 2 * swell, top: 0 }, sway]}>
      <Svg width={3 * swell} height={tall + wave + 24}>
        <Path d={d} fill={MAIN} opacity={0.08} />
      </Svg>
    </Animated.View>
  );
});

export const BookGround = memo(function BookGround({ scan }: { scan: Scan }) {
  const { frame, box, top, s } = scan;
  const view = useFrame();
  const fade = useAnimatedStyle(() => ({ opacity: frame.value.ground }));
  const glow = useAnimatedStyle(() => ({ opacity: frame.value.pool }));
  const pool = { w: 1260 * s, h: 1200 * s };
  return (
    <Animated.View aria-hidden style={[StyleSheet.absoluteFill, { pointerEvents: 'none', overflow: 'hidden' }, fade]}>
      <Texture source={WEAVE} style={[StyleSheet.absoluteFill, { backgroundColor: GROUND }]} />
      <Animated.View style={[{ position: 'absolute', left: box.w / 2 - pool.w / 2, top: top + box.h / 2 - pool.h / 2 }, glow]}>
        <Svg width={pool.w} height={pool.h} viewBox="0 0 100 100" preserveAspectRatio="none">
          <Defs>
            <RadialGradient id="pool" gradientUnits="userSpaceOnUse" cx={50} cy={50} r={50}>
              <Stop offset="0" stopColor={PAPER} stopOpacity={0.2} />
              <Stop offset="1" stopColor={PAPER} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect width={100} height={100} fill="url(#pool)" />
        </Svg>
      </Animated.View>
      {[0, 1, 2].map((n) => (
        <Fold key={n} frame={frame} n={n} s={s} tall={view.height} />
      ))}
      <Svg style={StyleSheet.absoluteFill} width={view.width} height={view.height} viewBox="0 0 83.33 111.11" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id="edge" gradientUnits="userSpaceOnUse" cx={41.67} cy={50} r={100}>
            <Stop offset="0.55" stopColor={MAIN} stopOpacity={0} />
            <Stop offset="1" stopColor={MAIN} stopOpacity={0.38} />
          </RadialGradient>
        </Defs>
        <Rect width={83.33} height={111.11} fill="url(#edge)" />
      </Svg>
    </Animated.View>
  );
});

export function Booklet({ compact, stamped }: { compact?: boolean; stamped?: boolean }) {
  const width = (useShort() ? 156 : 196) - (compact ? 72 : 0);
  const height = (width * BOARD.h) / BOARD.w;
  const unit = width / BOARD.w;
  const corners = { borderTopLeftRadius: 6 * unit, borderBottomLeftRadius: 6 * unit, borderTopRightRadius: 18 * unit, borderBottomRightRadius: 18 * unit };
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={stamped ? words.passport.verified : words.passport.booklet} style={{ width, height }}>
      <View style={[StyleSheet.absoluteFill, corners, { backgroundColor: MAIN, boxShadow: '0 14px 26px rgba(2,8,26,0.5)' }]} />
      <View style={[StyleSheet.absoluteFill, corners, { overflow: 'hidden' }]}>
        <Image source={COVER} style={{ width, height }} />
      </View>
      {stamped ? (
        <>
          <View style={{ position: 'absolute', left: 195.3 * unit, top: 545.1 * unit, transform: [{ scale: unit }], transformOrigin: 'left top' }}>
            <Chip />
          </View>
          <View style={{ position: 'absolute', right: -width * 0.06, bottom: height * 0.03, transform: [{ rotate: '-8deg' }] }}>
            <Stamp size={width * 0.36} fill="#FFFFFF" check="#12306B" />
          </View>
        </>
      ) : null}
    </View>
  );
}
