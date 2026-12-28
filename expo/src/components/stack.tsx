// The cards tucked in the wallet's pocket. They rise out of it when the wallet opens, and after that they behave
// like cards. Press one and it lifts. Tap it and it slides out into its own screen. Drag it and it comes free in
// your hand: it follows your finger, leans as it moves, and throws a wider shadow. The others make room where it
// would go. Let go over the pocket and it tucks back in there. Carry it up out of the pocket and it opens.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { Extrapolation, interpolate, useAnimatedReaction, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { moved, type CardDef, type CardId } from '../data';
import { feel, SPRING, timeline } from '../feel';
import { useFrame } from '../frame';
import { look } from '../look';
import { sawCard, setOrder, useCard, useWallet } from '../store';
import { C, type } from '../theme';
import { CardFace } from './document';
import { geometry } from './faces/geometry';
import { Tap, useArrival } from './motion';
import { Txt } from './ui';

/** Room above the stack in which a carried card is still drawn. */
const ABOVE = 720;
/** Carried this far above the first slot, a card opens when you let go. */
const OPEN = 34;
/** Thrown upward faster than this, in points a second, it opens from anywhere. */
const FLICK = -1100;
/** Stands in for "no card in front" when working out how much of a card shows. */
const NONE = 9999;

/** How tall the stack is for a number of cards. */
export const stackHeight = (count: number, step: number) => count * step + 12;

/** Past a limit, movement carries on at a fraction of the finger's, as if on a spring. */
function give(v: number, min: number, max: number) {
  return v < min ? min - (min - v) * 0.22 : v > max ? max + (v - max) * 0.22 : v;
}

type Shared = {
  /** The cards back to front, including the gap a carried card has opened. */
  order: SharedValue<CardId[]>;
  /** The slot of the card under the finger, or -1. */
  pressed: SharedValue<number>;
  /** 0 to 1 as that card is pressed, and past 1 as a tapped card slides out. */
  press: SharedValue<number>;
  /** How far above the first slot a card may be carried. */
  reach: SharedValue<number>;
};

type PeekProps = { id: CardId; index: number; count: number; step: number; height: number; shared: Shared; onOpen: (href: CardDef['href'], carried?: boolean) => void };

function PeekCard({ id, index, count, step, height, shared, onOpen }: PeekProps) {
  const card = useCard(id);
  const { order, pressed, press, reach } = shared;
  const { width } = useFrame();
  const frame = geometry(id, width - 40);
  const cardHeight = frame.height;
  const [first] = useState(index);
  const still = useReducedMotion();
  const flat = look().paper;

  const entrance = 300 + first * 85;
  const up = useArrival('card', entrance);
  const rest = useSharedValue(first * step); // its slot's top
  const front = useSharedValue(0); // 1 while it is out of the stack and drawn over the others
  const free = useSharedValue(0); // 0 tucked, 1 in the hand
  const x = useSharedValue(0); // where the hand has taken it
  const y = useSharedValue(first * step);
  const tuck = useSharedValue(0); // 1 shows only what the card in front leaves uncovered, 0 the whole face
  const edge = useSharedValue(NONE); // the top of that card in front
  const zone = useSharedValue(0); // 1 while held high enough to open

  // What is read outside animated styles, on the JS thread, as a gesture runs.
  const dragging = useRef(false);
  const inZone = useRef(false);
  const start = useRef({ x: 0, top: 0 });
  const home = useRef(first); // the slot it was in when it was picked up
  const away = useRef(false); // carried out and opened: it is on its own screen now
  const after = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (after.current) clearTimeout(after.current);
  }, []);

  const isNew = useWallet().fresh === id;
  useFocusEffect(
    useCallback(() => {
      if (!isNew) return;
      const landed = () => {
        feel('tick', 'success');
        sawCard(id);
      };
      if (still) landed();
      else return timeline([[entrance + 600, landed]]);
    }, [entrance, id, isNew, still]),
  );

  // When another card is carried past, this one slides to its new slot.
  useAnimatedReaction(
    () => order.value.indexOf(id),
    (now, was) => {
      if (was !== null && now !== was) rest.set(withSpring(now * step, SPRING.slide));
    },
    [step],
  );
  useEffect(() => {
    rest.set(order.value.indexOf(id) * step);
  }, [order, id, rest, step]);

  /** Slides the card back into the stack at the slot it has reached, behind whatever is in front of it there. */
  const tuckIn = useCallback(
    (thud: boolean) => {
      const slot = order.value.indexOf(id);
      edge.set(slot === count - 1 ? NONE : (slot + 1) * step);
      x.set(withSpring(0, SPRING.card));
      y.set(withSpring(slot * step, SPRING.card));
      free.set(withSpring(0, SPRING.card));
      zone.set(withSpring(0, SPRING.toggle));
      tuck.set(withSpring(1, SPRING.slide));
      inZone.current = false;
      if (thud) feel('cardIn', 'soft');
      setOrder(order.value);
      if (after.current) clearTimeout(after.current);
      // Once it has landed it is an ordinary tucked card again, covered by the real cards in front.
      after.current = setTimeout(() => {
        front.set(0);
        after.current = null;
      }, still ? 0 : 640);
    },
    [count, edge, free, front, id, order, step, still, tuck, x, y, zone],
  );

  // Back from its own screen, a card that was carried out goes home to the slot it was picked up from.
  useFocusEffect(
    useCallback(() => {
      if (!away.current) return;
      away.current = false;
      const now = order.value.indexOf(id);
      if (now !== home.current) order.set(moved(order.value, now, home.current));
      tuckIn(false);
    }, [id, order, tuckIn]),
  );

  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 8,
    activeCursor: 'grabbing',
    onActivate: () => {
      if (after.current) {
        clearTimeout(after.current);
        after.current = null;
      }
      dragging.current = true;
      const slot = order.value.indexOf(id);
      const wasOut = front.value > 0;
      const top = wasOut ? y.value : rest.value + (pressed.value === slot ? -18 * Math.min(1, press.value) : 0);
      start.current = { x: wasOut ? x.value : 0, top };
      home.current = slot;
      // It comes forward showing exactly what already showed, then opens up to its whole face.
      if (!wasOut) {
        edge.set(slot === count - 1 ? NONE : (slot + 1) * step);
        tuck.set(1);
        x.set(0);
      }
      y.set(top);
      front.set(1);
      tuck.set(withSpring(0, SPRING.slide));
      free.set(withSpring(1, SPRING.pop));
      press.set(withSpring(0, SPRING.release));
      pressed.set(-1);
      feel('cardOut', 'medium');
    },
    onUpdate: (e) => {
      x.set(give(start.current.x + e.translationX, -width * 0.42, width * 0.42));
      const top = give(start.current.top + e.translationY, -reach.value, (count - 1) * step + 10);
      y.set(top);

      // High above the pocket it will open. Anywhere else it will tuck in at the nearest slot, once it is clearly
      // past the one it is in, and the others move to leave that slot free.
      const opens = top < -OPEN;
      const now = order.value.indexOf(id);
      let to = now;
      if (opens) to = 0;
      else if (Math.abs(top / step - now) > 0.6) to = Math.max(0, Math.min(count - 1, Math.round(top / step)));
      const changed = to !== now || opens !== inZone.current;
      if (to !== now) order.set(moved(order.value, now, to));
      if (opens !== inZone.current) {
        inZone.current = opens;
        zone.set(withSpring(opens ? 1 : 0, SPRING.toggle));
      }
      if (changed) feel('tick', 'select');
    },
    onDeactivate: (e) => {
      const thrown = Number.isFinite(e.velocityY) && e.velocityY < FLICK;
      if (!e.canceled && (inZone.current || thrown)) {
        // It is out of the pocket and about to open. It goes back to where it came from when you return.
        away.current = true;
        zone.set(withSpring(1, SPRING.toggle));
        if (!still) y.set(withSpring(Math.min(y.value, -OPEN) - 46, SPRING.open));
        feel('tap', 'light');
        onOpen(card.href, true);
        return;
      }
      if (e.canceled) order.set(moved(order.value, order.value.indexOf(id), home.current));
      tuckIn(true);
    },
  });

  const place = useAnimatedStyle(() => {
    const slot = order.value.indexOf(id);
    const out = front.value > 0;
    const held = !out && pressed.value === slot;
    const ahead = !out && pressed.value >= 0 && slot > pressed.value;
    // A pressed card lifts, and the cards in front of it dip so more of it shows.
    const nudge = held ? -18 * press.value : ahead ? 9 * Math.min(1, press.value) : 0;
    const lean = out && !still ? interpolate(x.value, [-170, 170], [-6, 6], Extrapolation.CLAMP) * free.value : 0;
    return {
      zIndex: out ? 100 : slot,
      transform: [
        { translateX: out ? x.value : 0 },
        { translateY: (1 - up.value) * (height - slot * step + 24) + (out ? y.value : rest.value + nudge) },
        { rotate: `${lean}deg` },
        { scale: still ? 1 : 1 + 0.04 * free.value + 0.03 * zone.value + (held ? 0.012 * Math.min(1, press.value) : 0) },
      ],
    };
  });
  // How much of the face shows. Carried, all of it. Sliding back in, only what the card in front leaves uncovered.
  const face = useAnimatedStyle(() => {
    if (front.value === 0) return { height: cardHeight };
    const showing = Math.max(0, Math.min(cardHeight, edge.value - y.value));
    return { height: cardHeight + (showing - cardHeight) * tuck.value };
  });
  // Two shadows: a tight one for a card lying on the others, and a wide soft one for a card held above them.
  const hint = useAnimatedStyle(() => ({ opacity: zone.value }));
  const near = useAnimatedStyle(() => ({ opacity: 1 - 0.6 * free.value }));
  const far = useAnimatedStyle(() => ({ opacity: Math.min(1, free.value), transform: [{ translateX: -x.value * 0.04 }, { translateY: 4 * free.value + 6 * zone.value }] }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[styles.card, { height: cardHeight }, place]}>
        <Animated.View style={[styles.far, flat ? styles.farOnPaper : null, frame.corners, face, far]} />
        <Animated.View style={[styles.near, flat ? styles.nearOnPaper : null, frame.corners, face, near]} />
        <Animated.View style={[styles.window, frame.corners, face]}>
          <View testID={`pocket-${id}`} aria-hidden style={[{ overflow: 'hidden', height: frame.height, pointerEvents: 'none' }, frame.corners]}>
            <CardFace design={id} frame={frame} pocket={step} />
            <View style={[styles.rim, frame.corners]} />
          </View>
          <Tap
            sound={null}
            hap={null}
            scale={1}
            accessibilityRole="button"
            accessibilityLabel={`${card.title}, ${card.issuer}`}
            accessibilityHint="Opens this card. To move it, choose Arrange cards in Account."
            onPressIn={() => {
              dragging.current = false;
              if (after.current) {
                clearTimeout(after.current);
                after.current = null;
                front.set(0);
              }
              if (front.value || still) return;
              pressed.set(order.value.indexOf(id));
              press.set(withSpring(1, SPRING.press));
            }}
            onPressOut={() => {
              if (press.value <= 1.05) press.set(withSpring(0, SPRING.release));
            }}
            onPress={() => {
              // The press that ends a drag is not a tap.
              if (dragging.current || front.value) return;
              feel('cardOut', 'light');
              if (!still) press.set(withSpring(2.6, SPRING.open));
              onOpen(card.href);
            }}
            style={{ position: 'absolute', left: 0, right: 0, top: 0, height: step }}
          />
        </Animated.View>
        <Animated.View aria-hidden style={[styles.hint, hint]}>
          <Txt style={type(12, 18, 600, '#FFFFFF')}>Let go to open</Txt>
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

export function PeekStack({ ids, step }: { ids: CardId[]; step: number }) {
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const order = useSharedValue<CardId[]>(ids);
  useEffect(() => {
    order.set(ids);
  }, [ids, order]);
  const pressed = useSharedValue(-1);
  const press = useSharedValue(0);
  const reach = useSharedValue(260);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const height = stackHeight(ids.length, step);
  // A carried card may go as high as the wallet's title, and no higher: the title and the concept mark stay in view.
  const title = Math.max(insets.top, 10) + 26 + 52 + 44;

  // When you come back from a card's screen, it settles back into the pocket.
  useFocusEffect(
    useCallback(() => {
      press.set(withSpring(0, SPRING.card));
      return () => {
        if (timer.current) clearTimeout(timer.current);
      };
    }, [press]),
  );
  // A tapped card slides up out of the pocket, so its screen shows it rising. A carried one is already in the
  // hand, so its screen shows it being set down.
  const open = useCallback((href: CardDef['href'], carried?: boolean) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => router.push(carried ? { pathname: href, params: { carried: '1' } } : href), still ? 0 : 120);
  }, [still]);

  return (
    <View
      style={{ height, marginBottom: -12, pointerEvents: 'box-none' }}
      onLayout={(e) => {
        reach.set(Math.max(60, e.nativeEvent.layout.y - title));
      }}>
      {/* The pocket's lip cuts the cards off at the bottom. Above it there is room to carry one. */}
      <View nativeID="pocket-stack" style={styles.room}>
        {ids.map((id, i) => (
          <PeekCard key={id} id={id} index={i} count={ids.length} step={step} height={height} shared={{ order, pressed, press, reach }} onOpen={open} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  room: { position: 'absolute', left: 0, right: 0, bottom: 0, top: -ABOVE, overflow: 'hidden', pointerEvents: 'box-none' },
  card: { position: 'absolute', left: 20, right: 20, top: ABOVE },
  near: { position: 'absolute', left: 0, right: 0, top: 0, boxShadow: '0px -2px 7px rgba(3,10,30,0.3), 0px 8px 11px rgba(3,10,30,0.42)' },
  rim: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderTopWidth: 1, borderColor: 'rgba(255,255,255,0.3)' },
  far: { position: 'absolute', left: 0, right: 0, top: 0, boxShadow: '0px 26px 34px rgba(3,10,30,0.62)' },
  // Paper is light, so a card's shadow on it is a fraction of what denim takes.
  nearOnPaper: { boxShadow: '0px -1px 4px rgba(13,20,36,0.10), 0px 6px 12px rgba(13,20,36,0.16)' },
  farOnPaper: { boxShadow: '0px 22px 32px rgba(13,20,36,0.30)' },
  window: { overflow: 'hidden' },
  hint: { position: 'absolute', top: -31, right: 5, borderRadius: 14, backgroundColor: C.navy, paddingVertical: 4, paddingHorizontal: 10, pointerEvents: 'none' },
});
