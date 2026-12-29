// The wallet's cards, tucked one behind another: the head of each shows, and the one in front shows whole. The pile
// starts at the top of the screen and runs on down under the glass of the line to ask on and the tab bar. Nothing
// cuts it off.
//
// They behave like cards. Press one and it lifts. Tap it and it is drawn up out of the pile, from behind the cards in
// front of it, to the place it has on its own screen, while every other card goes down to wait at the foot of the
// screen: a short stack whose heads show above the tab bar and which runs on under it (Sahil, 2026-12-28). Nothing
// fades: a card is there until another card covers it. Its screen opens around it, already there and printed as that
// screen prints it, with the same short stack at its foot, and a tap on that stack goes back. Come back and the card
// slides home as the pile comes up around it again. Drag one and it comes free in your hand: it follows your finger,
// leans as it moves, and throws a wider shadow. The others make room where it would go, and it tucks in there when
// you let go.
import { router, useFocusEffect, usePathname } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { Easing, Extrapolation, interpolate, useAnimatedReaction, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { accountOf, CARDS, moved, orderOf, pileOf, type CardId, type Held } from '../data';
import { feel, SPRING, timeline } from '../feel';
import { useFrame, useShort } from '../frame';
import { look } from '../look';
import { closeFlow } from '../navigation';
import { sawCard, setOrder, useCard, useWallet } from '../store';
import { CardFace } from './document';
import { geometry, headOf, SEAT, standing, type Design } from './faces/geometry';
import { LinearGradient } from './gradient';
import { handOver, opens, useOpened, usePrinted } from './handover';
import { Tap, useArrival } from './motion';
import { TAB_BAR, tabRoom } from './tab-room';

/** The design a card in the pile is drawn in. */
function designOf(id: Held): Design {
  return accountOf(id) === null ? (id as CardId) : 'account';
}

/** Stands in for "no card in front" when working out how much of a card shows. */
const NONE = 9999;
/** How long a tapped card takes to reach its place, on the spring that takes it there. Its own screen opens then. */
const GLIDE = 300;
/**
 * How long the rest of the pile takes to get to the foot of the screen. They set off gently, as things do that are
 * let go, and are set down gently, a moment before the tapped card's own screen opens with them drawn there.
 */
const FALL = 280;
const DROP = Easing.inOut(Easing.sin);
/** The least and the most of a tucked card that shows. */
const HEADS = [40, 66] as const;
/** How much of the card in front shows above the line to ask on when the pile is too tall to show it whole. */
const FRONT = 104;
/**
 * The rest of the pile while one card is on its own screen: how much of the short stack shows above the tab bar, and
 * how far apart the heads in it are.
 */
const SHOWS = 24;
const APART = 8;
/** The clear space over that stack, which is also where a finger can land to go back to the cards. */
const OVER = 12;
/** The other tabs. A card's own screen can be left for one of them without going back through the wallet. */
const ELSEWHERE = ['/', '/benefits', '/inbox'];
/** The room a card's own screen leaves at its foot for that stack, beyond the 16 points it leaves over the tab bar. */
export const FOOT = SHOWS + OVER - 16;
/** How far under the top of the tab bar those cards are still themselves. Below that they are lost in the page. */
const UNDER = 3;
/** Over how many points they go. */
const SINKS = 30;

/**
 * The page, coming up over the cards that wait at the foot of a screen. Their heads stand clear above the tab bar and
 * the rest of them is under it, where the bar's own words have to stay easy to read, as they are over the page.
 */
function Sunk() {
  const insets = useSafeAreaInsets();
  const height = Math.max(insets.bottom, 14) + TAB_BAR - UNDER;
  const page = look().page;
  const rgb = `${parseInt(page.slice(1, 3), 16)},${parseInt(page.slice(3, 5), 16)},${parseInt(page.slice(5, 7), 16)}`;
  return <LinearGradient colors={[`rgba(${rgb},0)`, `rgba(${rgb},0.62)`, page, page]} locations={[0, SINKS * 0.5 / height, SINKS / height, 1]} style={[styles.sunk, { height }]} />;
}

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

/**
 * The pile as the wallet lays it out: the cards back to front, how much of each tucked one shows, where the top of the
 * first one is on the screen, and where the top of the short stack is that the rest make while one card is away.
 */
export function usePile() {
  const { order, children } = useWallet();
  const pile = useMemo(() => pileOf(order, children), [order, children]);
  const frame = useFrame();
  const insets = useSafeAreaInsets();
  const short = useShort();
  const top = Math.max(insets.top, 10) + 78 + SEAT(short);
  // From the top of the first card down to the line to ask on.
  const room = frame.height - top - tabRoom(insets.bottom) - 58;
  const last = pile[pile.length - 1];
  const front = last === undefined ? 0 : geometry(designOf(last), frame.width - 40, standing(designOf(last), short)).height;
  return { pile, step: pileStep(pile.length, room, front), top, waits: frame.height - Math.max(insets.bottom, 14) - TAB_BAR - SHOWS };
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
  /** 0 while the cards are in the pile, 1 once the tapped one is in its place on its own screen. */
  away: SharedValue<number>;
  /** 0 while the cards are in the pile, 1 once the ones that were not tapped are waiting at the foot of the screen. */
  down: SharedValue<number>;
};

type PeekProps = {
  id: Held; index: number; count: number; step: number; shared: Shared;
  /** Where the top of the short stack is that the rest make while one card is away, from the top of the pile. */
  foot: number;
  /** It is the card that was tapped: on its way to its own screen, there, or on its way back. */
  picked: boolean;
  onOpen: (id: Held, claim: boolean) => void;
};

function PeekCard({ id, index, count, step, shared, foot, picked, onOpen }: PeekProps) {
  const card = useHeld(id);
  const design = designOf(id);
  const { order, pressed, press, chosen, away, down } = shared;
  const { width, height: screen } = useFrame();
  const short = useShort();
  const frame = geometry(design, width - 40, standing(design, short));
  const cardHeight = frame.height;
  const [first] = useState(index);
  const still = useReducedMotion();
  const flat = look().paper;
  const tucked = index < count - 1;
  // On its way to its own screen it is printed as that screen prints it, and on the way back as that screen left it.
  const lands = opens(design);
  const left = usePrinted();
  const to = picked ? (left && left.design === lands.design ? left : lands) : null;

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
      if (slot !== chosen.value) {
        // Every other card goes down to wait at the foot of the screen, closing up into a short stack on the way. On
        // the way back they come up to their places, and from there they give with the pile as the tapped card
        // settles into it.
        const waits = foot + (slot < chosen.value ? slot : slot - 1) * APART;
        return { zIndex: slot, opacity: arrived, transform: [{ translateX: 0 }, { translateY: rising + (rest.value + nudge) * (1 - Math.min(0, f)) + (waits - rest.value) * Math.max(0, Math.min(1, down.value)) }, { rotate: '0deg' }, { scale: 1 }] };
      }
      // It is drawn up from behind the cards in front of it, which is why it keeps its place among them, and is set
      // down at the top, where its own screen has it. A spring is never quite there, and its screen draws it exactly
      // there, so the last hair of the way is given to it a frame early.
      const g = f > 0 ? Math.min(1, f / 0.997) : f;
      const lifted = Math.sin(Math.PI * Math.max(0, g));
      return { zIndex: slot, opacity: arrived, transform: [{ translateX: 0 }, { translateY: rising + (rest.value + nudge) * (1 - g) }, { rotate: '0deg' }, { scale: 1 + 0.025 * lifted + (held ? 0.012 * Math.min(1, press.value) * (1 - Math.max(0, g)) : 0) }] };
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
  // A tucked card is printed for its head. On its way to its own screen its head becomes the head that screen prints,
  // over a card that is already printed that way, and on the way back the tucked one again. Only the head changes,
  // so the words on the card are never there twice.
  // It is always this card's to answer for, so that the print comes back whichever way the card does.
  const own = useAnimatedStyle(() => ({ opacity: chosen.value >= 0 && chosen.value === order.value.indexOf(id) ? interpolate(away.value, [0.1, 0.8], [1, 0], Extrapolation.CLAMP) : 1 }));
  // The tapped card gets to its own screen with the shadow it has there, and without the light on its top edge.
  const going = useAnimatedStyle(() => ({ opacity: chosen.value >= 0 && chosen.value === order.value.indexOf(id) ? Math.max(0, Math.min(1, away.value)) : 0 }));
  const lit = useAnimatedStyle(() => ({ opacity: chosen.value >= 0 && chosen.value === order.value.indexOf(id) ? 1 - Math.max(0, Math.min(1, away.value)) : 1 }));
  // Two shadows: a tight one for a card lying on the others, and a wide soft one for a card held above them. The
  // tapped card swaps the tight one for the one it has on its own screen.
  const near = useAnimatedStyle(() => {
    const leaving = chosen.value >= 0 && chosen.value === order.value.indexOf(id) ? Math.max(0, Math.min(1, away.value)) : 0;
    return { opacity: (1 - 0.6 * free.value) * (1 - leaving) };
  });
  const far = useAnimatedStyle(() => {
    const lifted = chosen.value >= 0 && chosen.value === order.value.indexOf(id) ? Math.sin(Math.PI * Math.max(0, Math.min(1, away.value))) : 0;
    return { opacity: Math.min(1, free.value + lifted), transform: [{ translateX: -x.value * 0.04 }, { translateY: 4 * free.value }] };
  });

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[styles.card, { height: cardHeight }, place]}>
        <Animated.View style={[styles.far, flat ? styles.farOnPaper : null, frame.corners, face, far]} />
        <Animated.View style={[styles.near, flat ? styles.nearOnPaper : null, frame.corners, face, near]} />
        <Animated.View style={[styles.near, flat ? styles.standOnPaper : styles.stand, frame.corners, face, going]} />
        <Animated.View style={[styles.window, frame.corners, face]}>
          <View testID={`pocket-${id}`} aria-hidden style={[{ overflow: 'hidden', height: frame.height, pointerEvents: 'none' }, frame.corners]}>
            {to ? (
              <View style={StyleSheet.absoluteFill}>
                <CardFace design={to.design} details={to.details} child={card.child} frame={geometry(to.design, width - 40, standing(to.design, short))} />
              </View>
            ) : null}
            {/* The card in front is whole, so it is printed as it is on its own screen. A tucked one is printed for its head. */}
            <Animated.View style={[styles.own, to ? { height: tucked ? headOf(design, step) : frame.height } : null, own]}>
              <View style={{ height: frame.height }}>
                <CardFace design={design} child={card.child} frame={frame} pocket={tucked ? step : undefined} />
              </View>
            </Animated.View>
            <Animated.View style={[styles.rim, frame.corners, lit]} />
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
export function PeekStack({ ids, step, foot, away }: { ids: Held[]; step: number; foot: number; away: SharedValue<number> }) {
  const short = useShort();
  const still = useReducedMotion();
  const order = useSharedValue<Held[]>(ids);
  useEffect(() => {
    order.set(ids);
  }, [ids, order]);
  const pressed = useSharedValue(-1);
  const press = useSharedValue(0);
  const chosen = useSharedValue(-1);
  const down = useSharedValue(0);
  const [picked, setPicked] = useState<Held | null>(null);
  const out = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  // A pile that has just been laid out has every card in it, whatever the one before it was doing.
  useEffect(() => {
    away.set(0);
  }, [away]);
  // Leaving a card's screen for another tab puts the pile back without a show: nobody is looking at it.
  const path = usePathname();
  useEffect(() => {
    if (!out.current || !ELSEWHERE.includes(path)) return;
    out.current = false;
    clearTimeout(timer.current);
    away.set(0);
    down.set(0);
    chosen.set(-1);
    setPicked(null);
  }, [away, chosen, down, path]);

  // Back from a card's own screen, it goes home and the others come back in around it.
  useFocusEffect(
    useCallback(() => {
      press.set(withSpring(0, SPRING.card));
      if (!out.current) return;
      out.current = false;
      away.set(withSpring(0, SPRING.card));
      // The tapped card comes home with a little life. The rest come up quickly and are set down softly: the one at
      // the top of the pile has nowhere to give.
      down.set(withSpring(0, SPRING.open));
      timer.current = setTimeout(() => {
        chosen.set(-1);
        setPicked(null);
      }, 760);
    }, [away, chosen, down, press]),
  );

  const sinking = useAnimatedStyle(() => ({ opacity: chosen.value >= 0 ? Math.max(0, Math.min(1, down.value)) : 0 }));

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
    const design = designOf(id);
    if (still) {
      // Nothing travels and nothing dissolves. Its screen has it at once, printed as that screen prints it.
      handOver(opens(design));
      router.push(to);
      return;
    }
    out.current = true;
    // The press that chose it is left to let go by itself, so the card starts from where the finger had it.
    chosen.set(order.value.indexOf(id));
    handOver(opens(design));
    setPicked(id);
    away.set(withSpring(1, SPRING.open));
    down.set(withTiming(1, { duration: FALL, easing: DROP }));
    timer.current = setTimeout(() => router.push(to), GLIDE);
  }, [away, chosen, down, order, still]);

  return (
    <View nativeID="pocket-stack" style={[styles.pile, { top: SEAT(short) }]}>
      {ids.map((id, i) => (
        <PeekCard key={id} id={id} index={i} count={ids.length} step={step} shared={{ order, pressed, press, chosen, away, down }} foot={foot} picked={picked === id} onOpen={open} />
      ))}
      {/* As the rest of the pile gets to the foot of the screen, the page comes up over what is under the tab bar. */}
      <Animated.View style={[styles.sinking, sinking]}>
        <Sunk />
      </Animated.View>
    </View>
  );
}

/** One of the cards that wait at the foot of a screen, drawn as the wallet left it there. */
function FootCard({ id, top, pocket }: { id: Held; top: number; pocket?: number }) {
  const card = useHeld(id);
  const design = designOf(id);
  const { width } = useFrame();
  const frame = geometry(design, width - 40, standing(design, useShort()));
  const flat = look().paper;
  return (
    <View testID={`foot-${id}`} style={[styles.card, { top, height: frame.height }]}>
      <View style={[styles.near, flat ? styles.nearOnPaper : null, frame.corners, { height: frame.height }]} />
      <View style={[styles.window, frame.corners, { height: frame.height }]}>
        <CardFace design={design} child={card.child} frame={frame} pocket={pocket} />
        <View style={[styles.rim, frame.corners]} />
      </View>
    </View>
  );
}

/** Whether a screen has the rest of the pile at its foot: it is the screen of a card taken out of a pile of several. */
export function useFoot() {
  const open = useOpened();
  const { pile } = usePile();
  return !!open && pile.length > 1 && pile.includes(open);
}

/**
 * The rest of the pile, at the foot of the screen of the card that was taken out of it: the short stack the wallet
 * left there, head for head. The tab bar floats over it. A tap on what shows of it goes back to the cards.
 */
export function PileFoot() {
  const open = useOpened();
  const { pile, step, waits } = usePile();
  if (!open || pile.length < 2 || !pile.includes(open)) return null;
  const at = pile.indexOf(open);
  return (
    <View style={[styles.foot, { top: waits }]}>
      <View aria-hidden style={styles.waiting}>
        {pile.map((id, i) => (id === open ? null : <FootCard key={id} id={id} top={(i < at ? i : i - 1) * APART} pocket={i < pile.length - 1 ? step : undefined} />))}
        <Sunk />
      </View>
      <Tap accessibilityRole="button" accessibilityLabel="Back to your cards" onPress={() => closeFlow('/wallet')} sound="cardIn" hap="light" scale={1} style={styles.back} />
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
  // The shadow a card throws on its own screen, which it has by the time it gets there.
  stand: { boxShadow: '0px 8px 11px rgba(3,10,30,0.42)' },
  standOnPaper: { boxShadow: '0px 1px 2px rgba(13,20,36,0.10), 0px 9px 20px rgba(13,20,36,0.16)' },
  window: { overflow: 'hidden' },
  own: { position: 'absolute', left: 0, right: 0, top: 0, overflow: 'hidden' },
  // The short stack starts where the wallet set it down and runs off the bottom of the screen.
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  waiting: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, pointerEvents: 'none' },
  sunk: { position: 'absolute', left: 0, right: 0, bottom: 0, pointerEvents: 'none' },
  // Over every card in the pile, and under one that is in the hand.
  sinking: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 90, pointerEvents: 'none' },
  // What shows of it above the tab bar, and the clear space over that, takes the tap.
  back: { position: 'absolute', left: 20, right: 20, top: -OVER, height: SHOWS + OVER },
});
