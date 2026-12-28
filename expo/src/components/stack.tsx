// The wallet's cards, tucked one behind another: the head of each shows, and the one in front shows whole. The pile
// starts at the top of the screen and runs on down under the glass of the line to ask on and the tab bar. Nothing
// cuts it off.
//
// They behave like cards. Press one and it lifts. Tap it and it is drawn up out of the pile, from behind the cards in
// front of it, to the place it has on its own screen, while the rest leave. Its screen opens around it, already
// there. Come back and it slides home behind them again. Drag one and it comes free in your hand: it follows your
// finger, leans as it moves, and throws a wider shadow. The others make room where it would go, and it tucks in
// there when you let go.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { Extrapolation, interpolate, useAnimatedReaction, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';

import { accountOf, CARDS, moved, orderOf, type CardId, type Held } from '../data';
import { feel, SPRING, timeline } from '../feel';
import { useFrame, useShort } from '../frame';
import { look } from '../look';
import { sawCard, setOrder, useCard, useWallet } from '../store';
import { CardFace } from './document';
import { geometry, SEAT, standing, type Design } from './faces/geometry';
import { Tap, useArrival } from './motion';

/** Stands in for "no card in front" when working out how much of a card shows. */
const NONE = 9999;
/** How long a tapped card takes to reach its place. Its own screen opens then. */
const GLIDE = 320;
/** The least and the most of a tucked card that shows. */
const HEADS = [40, 66] as const;
/** How much of the card in front shows above the line to ask on when the pile is too tall to show it whole. */
const FRONT = 104;

/**
 * How much of each tucked card shows, for a pile of cards in a room: as much as lets the card in front show whole,
 * and when there are too many for that, enough that its head still clears whatever floats over the bottom.
 */
export function pileStep(count: number, room: number, front: number) {
  const [least, most] = HEADS;
  if (count < 2) return most;
  const whole = Math.floor((room - front) / (count - 1));
  if (whole >= 48) return Math.min(most, whole);
  return Math.max(least, Math.min(most, Math.floor((room - Math.min(front, FRONT)) / (count - 1))));
}

/** Past a limit, movement carries on at a fraction of the finger's, as if on a spring. */
function give(v: number, min: number, max: number) {
  return v < min ? min - (min - v) * 0.22 : v > max ? max + (v - max) * 0.22 : v;
}

/** What a card in the pile is called, and for a child's account, whose it is and whether it is still to claim. */
function useHeld(id: Held) {
  const { children, log } = useWallet();
  const index = accountOf(id);
  const card = useCard(index === null ? (id as CardId) : 'family');
  if (index === null) return { title: card.title, issuer: card.issuer, child: undefined, claim: false };
  const child = children[index];
  const claim = child?.trump === 'claim' && !log.some((e) => e.request === 'claim' && e.status === 'Shared');
  return { title: `${child?.first}’s Trump Account`, issuer: claim ? 'Treasury, ready to claim' : 'Treasury', child: child?.name, claim };
}

type Shared = {
  /** The cards back to front, including the gap a carried card has opened. */
  order: SharedValue<Held[]>;
  /** The slot of the card under the finger, or -1. */
  pressed: SharedValue<number>;
  /** 0 to 1 as that card is pressed. */
  press: SharedValue<number>;
  /** The slot of the card that was tapped and is on its way to its own screen, or -1. */
  chosen: SharedValue<number>;
  /** 0 while the cards are in the pile, 1 once the tapped one is in its place and the rest are gone. */
  away: SharedValue<number>;
};

type PeekProps = {
  id: Held; index: number; count: number; step: number; shared: Shared;
  /** It is the card that was tapped: on its way to its own screen, there, or on its way back. */
  picked: boolean;
  onOpen: (id: Held, claim: boolean) => void;
};

function PeekCard({ id, index, count, step, shared, picked, onOpen }: PeekProps) {
  const card = useHeld(id);
  const design: Design = accountOf(id) === null ? (id as CardId) : 'account';
  const { order, pressed, press, chosen, away } = shared;
  const { width, height: screen } = useFrame();
  const short = useShort();
  const frame = geometry(design, width - 40, standing(design, short));
  const cardHeight = frame.height;
  const [first] = useState(index);
  const still = useReducedMotion();
  const flat = look().paper;

  const fresh = useWallet().fresh;
  const isNew = accountOf(id) === null && fresh === id;
  const entrance = isNew ? 420 : 90 + Math.min(first, 5) * 70;
  const up = useArrival('card', entrance);
  const rest = useSharedValue(first * step); // its slot's top
  const front = useSharedValue(0); // 1 while it is out of the pile and drawn over the others
  const free = useSharedValue(0); // 0 tucked, 1 in the hand
  const x = useSharedValue(0); // where the hand has taken it
  const y = useSharedValue(first * step);
  const tuck = useSharedValue(0); // 1 shows only what the card in front leaves uncovered, 0 the whole face
  const edge = useSharedValue(NONE); // the top of that card in front

  // What is read outside animated styles, on the JS thread, as a gesture runs.
  const dragging = useRef(false);
  const start = useRef({ x: 0, top: 0 });
  const home = useRef(first); // the slot it was in when it was picked up
  const after = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (after.current) clearTimeout(after.current);
  }, []);

  // A card that has just been added says so once, when it lands.
  useFocusEffect(
    useCallback(() => {
      if (!isNew) return;
      const landed = () => {
        feel('tick', 'success');
        sawCard(id as CardId);
      };
      if (still) landed();
      else return timeline([[entrance + 520, landed]]);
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

  /** Slides the card back into the pile at the slot it has reached, behind whatever is in front of it there. */
  const tuckIn = useCallback(
    (thud: boolean) => {
      const slot = order.value.indexOf(id);
      edge.set(slot === count - 1 ? NONE : (slot + 1) * step);
      x.set(withSpring(0, SPRING.card));
      y.set(withSpring(slot * step, SPRING.card));
      free.set(withSpring(0, SPRING.card));
      tuck.set(withSpring(1, SPRING.slide));
      if (thud) feel('cardIn', 'soft');
      setOrder(orderOf(order.value));
      if (after.current) clearTimeout(after.current);
      // Once it has landed it is an ordinary tucked card again, covered by the real cards in front.
      after.current = setTimeout(() => {
        front.set(0);
        after.current = null;
      }, still ? 0 : 640);
    },
    [count, edge, free, front, id, order, step, still, tuck, x, y],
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
      const top = wasOut ? y.value : rest.value + (pressed.value === slot ? -14 * Math.min(1, press.value) : 0);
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
      const top = give(start.current.top + e.translationY, -10, (count - 1) * step + 10);
      y.set(top);
      // It will tuck in at the nearest slot, once it is clearly past the one it is in, and the others move to leave that slot free.
      const now = order.value.indexOf(id);
      if (Math.abs(top / step - now) <= 0.6) return;
      const to = Math.max(0, Math.min(count - 1, Math.round(top / step)));
      if (to === now) return;
      order.set(moved(order.value, now, to));
      feel('tick', 'select');
    },
    onDeactivate: (e) => {
      // A drag that was called off puts the card back in the slot it came from.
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
    const nudge = held ? -14 * press.value : ahead ? 8 * Math.min(1, press.value) : 0;
    const lean = out && !still ? interpolate(x.value, [-170, 170], [-6, 6], Extrapolation.CLAMP) * free.value : 0;
    const rising = (1 - up.value) * Math.min(220, screen * 0.26);
    const arrived = Math.min(1, up.value * 2.2);
    const f = away.value;
    if (chosen.value >= 0 && !out) {
      if (chosen.value === slot) {
        // It is drawn up from behind the cards in front of it, which is why it keeps its place among them, and is
        // set down at the top, where its own screen has it.
        const lifted = Math.sin(Math.PI * Math.max(0, Math.min(1, f)));
        return { zIndex: slot, opacity: 1, transform: [{ translateX: 0 }, { translateY: rest.value * (1 - f) }, { rotate: '0deg' }, { scale: 1 + 0.025 * lifted }] };
      }
      // The cards behind it go up with it and are gone. The cards in front of it drop out of the way.
      const gone = slot < chosen.value ? rest.value * (1 - f) - 40 * f : rest.value + screen * 0.6 * f;
      return { zIndex: slot, opacity: interpolate(f, [0.05, slot < chosen.value ? 0.5 : 0.8], [1, 0], Extrapolation.CLAMP), transform: [{ translateX: 0 }, { translateY: gone }, { rotate: '0deg' }, { scale: 1 - 0.04 * Math.max(0, f) }] };
    }
    return {
      zIndex: out ? 100 : slot,
      opacity: arrived,
      transform: [
        { translateX: out ? x.value : 0 },
        { translateY: rising + (out ? y.value : rest.value + nudge) },
        { rotate: `${lean}deg` },
        { scale: still ? 1 : 1 + 0.04 * free.value + (held ? 0.012 * Math.min(1, press.value) : 0) },
      ],
    };
  });
  // How much of the face shows. Carried, all of it. Sliding back in, only what the card in front leaves uncovered.
  const face = useAnimatedStyle(() => {
    if (front.value === 0) return { height: cardHeight };
    const showing = Math.max(0, Math.min(cardHeight, edge.value - y.value));
    return { height: cardHeight + (showing - cardHeight) * tuck.value };
  });
  // A tucked card is printed for its head. On its way to its own screen it becomes the whole card that screen
  // shows, and on the way back the tucked one again, so nothing changes at either end.
  const whole = useAnimatedStyle(() => ({ opacity: interpolate(away.value, [0.1, 0.8], [0, 1], Extrapolation.CLAMP) }));
  // Two shadows: a tight one for a card lying on the others, and a wide soft one for a card held above them.
  const near = useAnimatedStyle(() => ({ opacity: 1 - 0.6 * free.value }));
  const far = useAnimatedStyle(() => {
    const lifted = chosen.value >= 0 && chosen.value === order.value.indexOf(id) ? Math.sin(Math.PI * Math.max(0, Math.min(1, away.value))) : 0;
    return { opacity: Math.min(1, free.value + lifted), transform: [{ translateX: -x.value * 0.04 }, { translateY: 4 * free.value }] };
  });

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[styles.card, { height: cardHeight }, place]}>
        <Animated.View style={[styles.far, flat ? styles.farOnPaper : null, frame.corners, face, far]} />
        <Animated.View style={[styles.near, flat ? styles.nearOnPaper : null, frame.corners, face, near]} />
        <Animated.View style={[styles.window, frame.corners, face]}>
          <View testID={`pocket-${id}`} aria-hidden style={[{ overflow: 'hidden', height: frame.height, pointerEvents: 'none' }, frame.corners]}>
            {/* The card in front is whole, so it is printed as it is on its own screen. A tucked one is printed for its head. */}
            <CardFace design={design} child={card.child} frame={frame} pocket={index === count - 1 ? undefined : step} />
            {picked && index < count - 1 ? (
              <Animated.View style={[StyleSheet.absoluteFill, whole]}>
                <CardFace design={design} child={card.child} frame={frame} />
              </Animated.View>
            ) : null}
            <View style={[styles.rim, frame.corners]} />
          </View>
          <Tap
            sound={null}
            hap={null}
            scale={1}
            accessibilityRole="button"
            accessibilityLabel={`${card.title}, ${card.issuer}`}
            accessibilityHint="Opens this card. To move it, choose Arrange cards in Profile."
            onPressIn={() => {
              dragging.current = false;
              if (after.current) {
                clearTimeout(after.current);
                after.current = null;
                front.set(0);
              }
              if (front.value || still || chosen.value >= 0) return;
              pressed.set(order.value.indexOf(id));
              press.set(withSpring(1, SPRING.press));
            }}
            onPressOut={() => {
              press.set(withSpring(0, SPRING.release));
            }}
            onPress={() => {
              // The press that ends a drag is not a tap.
              if (dragging.current || front.value || chosen.value >= 0) return;
              onOpen(id, card.claim);
            }}
            // The card in front is whole, and all of it opens it. A tucked one answers where it shows.
            style={{ position: 'absolute', left: 0, right: 0, top: 0, height: index === count - 1 ? cardHeight : step }}
          />
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

/**
 * `step` is how much of each tucked card shows (see `pileStep`). `away` goes to 1 as a tapped card leaves for its own
 * screen, so the screen around the pile can clear the way for it.
 */
export function PeekStack({ ids, step, away }: { ids: Held[]; step: number; away: SharedValue<number> }) {
  const short = useShort();
  const still = useReducedMotion();
  const order = useSharedValue<Held[]>(ids);
  useEffect(() => {
    order.set(ids);
  }, [ids, order]);
  const pressed = useSharedValue(-1);
  const press = useSharedValue(0);
  const chosen = useSharedValue(-1);
  const [picked, setPicked] = useState<Held | null>(null);
  const out = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  // Back from a card's own screen, it goes home and the others come back in around it.
  useFocusEffect(
    useCallback(() => {
      press.set(withSpring(0, SPRING.card));
      if (!out.current) return;
      out.current = false;
      away.set(withSpring(0, SPRING.card));
      timer.current = setTimeout(() => {
        chosen.set(-1);
        setPicked(null);
      }, 760);
    }, [away, chosen, press]),
  );

  // A tapped card glides to the top, where its own screen draws it, and that screen opens once it is there.
  const open = useCallback((id: Held, claim: boolean) => {
    if (out.current) return;
    const child = accountOf(id);
    // An account that is still to claim opens Treasury's request, which has no card to glide to.
    if (claim) {
      feel('tap', 'light');
      router.push('/claim');
      return;
    }
    const to = child === null ? { pathname: CARDS[id as CardId].href, params: { from: id } } : { pathname: '/family-record' as const, params: { child: String(child), record: 'account', from: 'account' } };
    clearTimeout(timer.current);
    feel('cardOut', 'light');
    if (still) {
      router.push(to);
      return;
    }
    out.current = true;
    pressed.set(-1);
    press.set(0);
    chosen.set(order.value.indexOf(id));
    setPicked(id);
    away.set(withSpring(1, SPRING.open));
    timer.current = setTimeout(() => router.push(to), GLIDE);
  }, [away, chosen, order, press, pressed, still]);

  return (
    <View nativeID="pocket-stack" style={[styles.pile, { top: SEAT(short) }]}>
      {ids.map((id, i) => (
        <PeekCard key={id} id={id} index={i} count={ids.length} step={step} shared={{ order, pressed, press, chosen, away }} picked={picked === id} onOpen={open} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  // The pile takes no room of its own: it lies over the screen from the top of its content, and nothing clips it.
  pile: { position: 'absolute', left: 0, right: 0, bottom: 0, pointerEvents: 'box-none' },
  card: { position: 'absolute', left: 20, right: 20, top: 0 },
  near: { position: 'absolute', left: 0, right: 0, top: 0, boxShadow: '0px -2px 7px rgba(3,10,30,0.3), 0px 8px 11px rgba(3,10,30,0.42)' },
  rim: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderTopWidth: 1, borderColor: 'rgba(255,255,255,0.3)' },
  far: { position: 'absolute', left: 0, right: 0, top: 0, boxShadow: '0px 26px 34px rgba(3,10,30,0.62)' },
  // Paper is light, so a card's shadow on it is a fraction of what denim takes.
  nearOnPaper: { boxShadow: '0px -1px 4px rgba(13,20,36,0.10), 0px 6px 12px rgba(13,20,36,0.16)' },
  farOnPaper: { boxShadow: '0px 22px 32px rgba(13,20,36,0.30)' },
  window: { overflow: 'hidden' },
});
