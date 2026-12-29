import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { Extrapolation, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';

import { feel, SPRING } from '../feel';
import { useFrame, useShort } from '../frame';
import { look } from '../look';
import { usePersona } from '../store';
import { CardFace } from './document';
import { geometry, heightLimit, SEAT, type Face, type Frame } from './faces/geometry';
import type { Printing } from './handover';
import { Tap, useArrival } from './motion';

export { CardTile } from './faces/tile';
export { Stamp } from './stamp';

type CardProps = Face & {
  /** `here`: it has glided in from the wallet and is in its place. */
  arrive?: 'drop' | 'rise' | 'here';
  /** How the wallet printed it, when that differs: drawn over this one and gone in a moment, so a face that changes does not blink. */
  was?: Printing;
  delay?: number;
  /** Stamp the seal once the card has landed. */
  stamp?: boolean;
  quietStamp?: boolean;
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

/** The wallet's print of a card, fading off the one that is there now. */
function Fading({ was, frame, child }: { was: Printing; frame: Frame; child?: string }) {
  const [gone, setGone] = useState(false);
  const print = useSharedValue(1);
  useEffect(() => {
    print.set(withDelay(60, withTiming(0, { duration: 280 })));
    const timer = setTimeout(() => setGone(true), 400);
    return () => clearTimeout(timer);
  }, [print]);
  const fade = useAnimatedStyle(() => ({ opacity: print.value }));
  if (gone) return null;
  return <Animated.View style={[StyleSheet.absoluteFill, { pointerEvents: 'none' }, fade]}><CardFace design={was.design} details={was.details} child={child} frame={frame} /></Animated.View>;
}

export function FullCard({ design, details, child, delegate, was, arrive = 'rise', delay = 0, stamp, quietStamp, compact, height, tilt = 'side', onPress }: CardProps) {
  const short = useShort();
  const person = usePersona();
  const available = useFrame().width - 40;
  const frame = geometry(design, available, height ?? heightLimit(design, short, compact));
  const still = useReducedMotion();
  const here = useArrival('card', delay);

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
  const drop = arrive === 'drop';
  const placed = arrive === 'here';
  const land = useAnimatedStyle(() => (placed ? { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }, { rotate: '0deg' }] } : {
    opacity: interpolate(here.value, [0, 0.35], [0, 1], Extrapolation.CLAMP),
    transform: [{ translateY: (1 - here.value) * (drop ? -46 : 64) }, { scale: 0.95 + 0.05 * here.value }, { rotate: `${(1 - here.value) * (drop ? -2.5 : 0)}deg` }],
  }));
  return (
    <Animated.View style={[{ height: frame.height, width: frame.width, alignSelf: 'center', marginTop: SEAT(short) }, land]}>
      <GestureDetector gesture={pan} touchAction={tilt === 'free' ? 'none' : 'pan-y'}>
        <Animated.View
          onLayout={(e) => {
            size.current = { w: e.nativeEvent.layout.width || 350, h: e.nativeEvent.layout.height || 220 };
          }}
          style={[{ flex: 1 }, tilted]}>
          <View style={[look().paper ? styles.lift : styles.shadow, { flex: 1 }, frame.corners]}>
            <View testID={`face-${design}`} aria-hidden={!!onPress} style={[{ flex: 1, overflow: 'hidden' }, frame.corners]}>
              <CardFace design={design} frame={frame} details={details} child={child} delegate={delegate} stamp={stamp} quiet={quietStamp} delay={delay} />
              {was ? <Fading was={was} frame={frame} child={child} /> : null}
            </View>
            {onPress ? (
              <Tap
                sound={null}
                hap={null}
                scale={1}
                accessibilityRole="button"
                accessibilityLabel={`Verified person. Name ${person.name}. Assurance IAL2. Issued by GSA. Valid through December 2031.`}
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
  // On paper a card lies closer to the page.
  lift: { boxShadow: '0px 1px 2px rgba(13,20,36,0.10), 0px 9px 20px rgba(13,20,36,0.16)' },
});
