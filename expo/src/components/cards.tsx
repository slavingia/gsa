// Credential cards at full size: the card that arrives and catches the light, leans toward your finger,
// and the seal that stamps down on it. The cards tucked in the pocket are in stack.tsx.
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { Easing, Extrapolation, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';

import { CARDS, type CardId } from '../data';
import { feel, SPRING, timeline } from '../feel';
import { useFrame, useShort } from '../frame';
import { C, type } from '../theme';
import { DocumentPrint, geometry, type Details, type DocumentFace } from './document';
import { Tap, useArrival } from './motion';
import { MiniCard, Seal, Txt } from './ui';

export function CardTile({ id }: { id: CardId }) {
  const card = CARDS[id];
  const icon = id === 'family' ? 'heart' : id === 'refund' ? 'bank' : 'id';
  return <MiniCard icon={icon} bg={card.bg} fg={card.face.ink ? C.ink : '#FFFFFF'} />;
}

// ---------------------------------------------------------------- the seal, stamped
type StampProps = { size?: number; fill: string; check: string; delay?: number; /** No sound or haptic, for moments nobody asked for. */ quiet?: boolean };

/** The seal landing on a card: it drops in oversized, hits, and sends out a ring. */
export function Stamp({ size = 50, fill, check, delay = 0, quiet }: StampProps) {
  const still = useReducedMotion();
  const hit = useArrival('stamp', delay);
  const ring = useSharedValue(0);
  useEffect(() => {
    if (!still) ring.set(withDelay(delay + 90, withTiming(1, { duration: 560, easing: Easing.out(Easing.cubic) })));
    if (!quiet) return timeline([[delay + 100, () => feel('stamp', 'medium')]]);
  }, [ring, delay, quiet, still]);
  const seal = useAnimatedStyle(() => ({
    opacity: interpolate(hit.value, [0, 0.1], [0, 1], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(hit.value, [0, 1], [2.3, 1]) }, { rotate: `${interpolate(hit.value, [0, 1], [-22, 0])}deg` }],
  }));
  const wave = useAnimatedStyle(() => ({
    opacity: ring.value === 0 ? 0 : (1 - ring.value) * 0.6,
    transform: [{ scale: 0.7 + ring.value * 1.25 }],
  }));
  return (
    <View style={{ width: size, height: size }}>
      <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: fill }, wave]} />
      <Animated.View style={seal}>
        <Seal size={size} fill={fill} check={check} />
      </Animated.View>
    </View>
  );
}

// ---------------------------------------------------------------- the full card
export function Field({ label, value, labelColor, valueColor }: { label: string; value: string; labelColor: string; valueColor: string }) {
  return (
    <View style={{ flex: 1, gap: 3 }}>
      <Txt numberOfLines={1} style={[type(11, 14, 700, labelColor), { letterSpacing: 0.8, textTransform: 'uppercase' }]}>
        {label}
      </Txt>
      <Txt numberOfLines={1} style={type(15, 19, 600, valueColor)}>
        {value}
      </Txt>
    </View>
  );
}

type CardProps = {
  design?: DocumentFace;
  details?: Details;
  bg: string;
  /** Dark text on a light card. */
  ink?: boolean;
  title: string;
  label: string;
  value: string;
  fields: [string, string][];
  labelColor: string;
  stripe?: boolean;
  arrive?: 'drop' | 'rise';
  delay?: number;
  /** Stamp the seal once the card has landed. */
  stamp?: boolean;
  quietStamp?: boolean;
  /** A shorter card without the row of details. The wallet sets this itself; left out, the card only tightens a little on a short screen. */
  compact?: boolean;
  height?: number;
  /**
   * How it leans under a finger. `side` follows sideways movement and leaves up and down to the page, for a card
   * in content that scrolls. `free` follows the finger anywhere, for the wallet's own card.
   */
  tilt?: 'side' | 'free';
  /** Makes the card pressable, with a label that says where it leads. */
  onPress?: () => void;
};

/** A credential shown at full size. It arrives on a spring and a band of light crosses it once. */
export function FullCard({ design, details, bg, ink, title, label, value, fields, labelColor, stripe, arrive = 'rise', delay = 0, stamp, quietStamp, compact, height, tilt = 'side', onPress }: CardProps) {
  const text = ink ? C.ink : '#FFFFFF';
  const short = useShort();
  const available = useFrame().width - 40;
  const frame = design && geometry(design, available, height);
  const radius = frame?.radius ?? 16;
  const cardHeight = frame?.height ?? height ?? (compact ? (short ? 112 : 148) : short ? 156 : 220);
  const slim = compact && cardHeight < 112;
  const dense = short || (!compact && cardHeight < 176);
  const spacing = slim ? 0 : dense ? 10 : cardHeight < 220 ? 18 : 26;
  const still = useReducedMotion();
  const here = useArrival('card', delay);
  const light = useSharedValue(0);

  // Under a finger the card gives a little and leans toward the touch, like a real card pressed at one corner.
  const rx = useSharedValue(0);
  const ry = useSharedValue(0);
  const down = useSharedValue(0);
  const size = useRef({ w: 350, h: 220 });
  const travelled = useRef(0);
  const lean = (px: number, py: number, follow: boolean) => {
    if (still) return;
    const nx = Math.max(0, Math.min(1, px / size.current.w)) - 0.5;
    const ny = Math.max(0, Math.min(1, py / size.current.h)) - 0.5;
    ry.set(withSpring(nx * 13, follow ? SPRING.follow : SPRING.press));
    rx.set(withSpring(-ny * 11, follow ? SPRING.follow : SPRING.press));
  };
  const pan = usePanGesture({
    runOnJS: true,
    // The press that opens the wallet's card is handled by the card itself, so a touch here must not cancel it.
    cancelsJSResponder: false,
    // Free: any movement counts. Side: sideways movement counts, and up or down hands the touch back to the page.
    minDistance: tilt === 'free' ? 0 : undefined,
    activeOffsetX: tilt === 'free' ? undefined : [-8, 8],
    failOffsetY: tilt === 'free' ? undefined : [-12, 12],
    // In a browser, this is what lets a finger scroll the page from on top of the card. The detector takes the same
    // setting as a prop below, but this version of the gesture library drops that one whenever the gesture updates.
    // @ts-expect-error The web build reads it from here; it is missing from this version's public type.
    touchAction: tilt === 'free' ? 'none' : 'pan-y',
    onBegin: (e) => {
      travelled.current = 0;
      if (!still) down.set(withSpring(1, SPRING.press));
      lean(e.x, e.y, false);
    },
    onUpdate: (e) => {
      travelled.current = Math.max(travelled.current, Math.hypot(e.translationX, e.translationY));
      lean(e.x, e.y, true);
    },
    onFinalize: () => {
      down.set(withSpring(0, SPRING.release));
      rx.set(withSpring(0, SPRING.release));
      ry.set(withSpring(0, SPRING.release));
    },
  });
  const tilted = useAnimatedStyle(() => ({
    transform: [{ perspective: 900 }, { rotateX: `${rx.value}deg` }, { rotateY: `${ry.value}deg` }, { scale: 1 - 0.018 * down.value }],
  }));
  // Light slides across the face as it leans, and its shadow slides the other way.
  const glare = useAnimatedStyle(() => ({
    opacity: Math.min(1, (Math.abs(rx.value) + Math.abs(ry.value)) / 7),
    transform: [{ translateX: interpolate(ry.value, [-6.5, 6.5], [250, -90], Extrapolation.CLAMP) }, { translateY: rx.value * 3 }, { rotate: '20deg' }],
  }));
  const cast = useAnimatedStyle(() => ({
    opacity: Math.min(1, (Math.abs(rx.value) + Math.abs(ry.value)) / 7),
    transform: [{ translateX: -ry.value * 1.3 }, { translateY: rx.value * 1.1 }],
  }));
  useEffect(() => {
    if (still) return;
    light.set(withDelay(delay + 380, withTiming(1, { duration: 950, easing: Easing.inOut(Easing.quad) })));
  }, [light, delay, still]);
  const drop = arrive === 'drop';
  const land = useAnimatedStyle(() => ({
    opacity: interpolate(here.value, [0, 0.35], [0, 1], Extrapolation.CLAMP),
    transform: [{ translateY: (1 - here.value) * (drop ? -46 : 64) }, { scale: 0.95 + 0.05 * here.value }, { rotate: `${(1 - here.value) * (drop ? -2.5 : 0)}deg` }],
  }));
  const sheen = useAnimatedStyle(() => ({
    opacity: interpolate(light.value, [0, 0.15, 0.85, 1], [0, 1, 1, 0]),
    transform: [{ translateX: -170 + light.value * 640 }, { rotate: '20deg' }],
  }));
  const sealFill = ink ? C.blue : '#FFFFFF';
  const sealCheck = ink ? '#FFFFFF' : bg;
  const heading = <Txt style={type(15, 20, 600, text)}>{title}</Txt>;
  const face = (
    <View aria-hidden={!!onPress} style={{ flex: 1, borderRadius: radius, overflow: 'hidden', borderTopWidth: design ? 0 : 1, borderColor: ink ? '#FFFFFF' : 'rgba(255,255,255,0.3)' }}>
      {frame ? <DocumentPrint width={frame.width} details={details} /> : null}
      <LinearGradient colors={ink ? ['rgba(255,255,255,0)', 'rgba(22,46,81,0.05)'] : ['rgba(255,255,255,0.10)', 'rgba(255,255,255,0)']} start={{ x: 0, y: 0 }} end={{ x: 0.9, y: 0.9 }} style={StyleSheet.absoluteFill} />
      <Animated.View style={[{ position: 'absolute', top: -60, left: 0, width: 80, height: 340, pointerEvents: 'none' }, sheen]}>
        <LinearGradient
          colors={ink ? ['rgba(22,46,81,0)', 'rgba(22,46,81,0.07)', 'rgba(22,46,81,0)'] : ['rgba(255,255,255,0)', 'rgba(255,255,255,0.26)', 'rgba(255,255,255,0)']}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      <Animated.View style={[{ position: 'absolute', top: -70, left: 0, width: 190, height: 360, pointerEvents: 'none' }, glare]}>
        <LinearGradient
          colors={ink ? ['rgba(22,46,81,0)', 'rgba(22,46,81,0.06)', 'rgba(22,46,81,0)'] : ['rgba(255,255,255,0)', 'rgba(255,255,255,0.20)', 'rgba(255,255,255,0)']}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      {design ? null : <View style={[{ flex: 1, paddingHorizontal: 18 }, slim ? { justifyContent: 'center', paddingBottom: 9 } : { paddingTop: dense ? 12 : 15, paddingBottom: stripe ? 22 : dense ? 12 : 16 }]}>
        {slim ? null : heading}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing }}>
          <View style={{ gap: 3, flex: 1 }}>
            {slim ? heading : <Txt style={[type(11, 14, 700, labelColor), { letterSpacing: 0.8, textTransform: 'uppercase' }]}>{label}</Txt>}
            <Txt numberOfLines={1} adjustsFontSizeToFit style={[type(27, 32, 700, ink ? '#162E51' : '#FFFFFF'), { letterSpacing: -0.5 }]}>
              {value}
            </Txt>
          </View>
          {stamp ? <Stamp fill={sealFill} check={sealCheck} delay={delay + 430} quiet={quietStamp} /> : <Seal fill={sealFill} check={sealCheck} />}
        </View>
        {compact ? null : (
          <View style={{ marginTop: 'auto', flexDirection: 'row', gap: 10 }}>
            {fields.map(([l, v]) => (
              <Field key={l} label={l} value={v} labelColor={labelColor} valueColor={text} />
            ))}
          </View>
        )}
      </View>}
      {stripe ? (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 9 }}>
          <View style={{ height: 2, backgroundColor: '#D83933' }} />
          <View style={{ height: 2, backgroundColor: '#FDFDFB' }} />
          <View style={{ height: 5, backgroundColor: '#162E51' }} />
        </View>
      ) : null}
    </View>
  );
  return (
    <Animated.View style={[{ height: cardHeight, width: frame?.width ?? available, alignSelf: 'center', marginTop: short ? 8 : 14 }, land]}>
      <GestureDetector gesture={pan} touchAction={tilt === 'free' ? 'none' : 'pan-y'}>
        <Animated.View
          onLayout={(e) => {
            size.current = { w: e.nativeEvent.layout.width || 350, h: e.nativeEvent.layout.height || 220 };
          }}
          style={[{ flex: 1 }, tilted]}>
          <Animated.View style={[styles.cast, { borderRadius: radius }, cast]} />
          <View style={[styles.shadow, { flex: 1, borderRadius: radius, backgroundColor: bg }]}>
            {face}
            {onPress ? (
              <Tap
                sound={null}
                hap={null}
                scale={1}
                accessibilityRole="button"
                accessibilityLabel={`${title}. ${label} ${value}.${compact ? '' : fields.map(([l, v]) => ` ${l} ${v}.`).join('')}`}
                accessibilityHint="Open the details."
                onPress={() => {
                  // Leaning the card about is not a press.
                  if (travelled.current > 10) return;
                  feel('tap', 'light');
                  onPress();
                }}
                style={StyleSheet.absoluteFill}
              />
            ) : null}
          </View>
        </Animated.View>
      </GestureDetector>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  shadow: { shadowColor: '#030A1E', shadowOpacity: 0.42, shadowRadius: 11, shadowOffset: { width: 0, height: 8 }, elevation: 5 },
  cast: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 16, boxShadow: '0px 18px 28px rgba(3,10,30,0.5)' },
});
