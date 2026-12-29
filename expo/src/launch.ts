// A rocket going up at dusk, a long way off (Sahil, 2026-12-29: “Add starship launch at dusk”). A small light leaves
// the horizon over the line to ask on, climbs, leans over and goes away downrange. Low down its trail is thin and
// warm, the colour the last of the sunset gives it. Higher, where the sun still shines, the exhaust spreads into a
// pale fan and thins out. This is its way up, its timing and how its trail ages, apart from the drawing
// (components/america/launch.tsx) so that they can be tested. It is nobody's rocket and carries no name.

/**
 * How soon after Home shows the light leaves the ground, how long it climbs before it is lost, how long its trail
 * then hangs in the air, and how long before another may go.
 */
export const FIRST = 4000;
export const FLIGHT = 27000;
export const HANGS = 11000;
export const SHOW = FLIGHT + HANGS;
export const AGAIN = 8 * 60000;

/**
 * Where it leaves the ground and how far across it gets, as fractions of the screen's width, and how high it gets
 * over `floor`, in points. The floor is where Home's open sky ends, at the top of the line to ask on. It starts a
 * little under the floor, behind the haze the sky ends in, so it comes up out of that haze. It stays in the strip of
 * sky just over that line, as the satellites begin in it: a launch this far away is low on the horizon.
 */
export const PAD = 0.15;
export const REACH = 0.9;
export const HIGH = 100;
export const UNDER = 6;

/** The light: how big it is on the ground and where it is lost, in points, and how clear it ever is. */
export const HEAD = [3.2, 1.8] as const;
export const BRIGHT = 0.9;
/** How clear the trail is where it is thin and low, and where it has spread into the fan. */
export const TRAIL = 0.42;
export const FAN = 0.26;
/** How wide the trail is when it is new, and how wide the fan gets, in points. */
export const THIN = 1.6;
export const WIDE = 26;
/** The trail is drawn as this many pieces, end to end. */
export const PIECES = 30;

const clamp = (v: number) => {
  'worklet';
  return Math.max(0, Math.min(1, v));
};

const smooth = (from: number, to: number, v: number) => {
  'worklet';
  const t = clamp((v - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/**
 * How far along its way the light is, `t` milliseconds after it left the ground. It lifts off slowly, is quickest in
 * the middle of the climb and seems to slow again as it gets far away.
 */
export function flown(t: number) {
  'worklet';
  const u = clamp(t / FLIGHT);
  return 1.6 * Math.pow(u, 1.5) - 0.6 * u * u * u;
}

/** Where the light is, `p` of the way along: straight up at first, then leaning over until it is nearly level. */
export function climb(p: number, width: number, floor: number) {
  'worklet';
  const q = clamp(p);
  return {
    x: width * (PAD + REACH * Math.pow(q, 1.6)),
    y: floor + UNDER - (HIGH + UNDER) * (0.86 * (1 - Math.pow(1 - q, 2.3)) + 0.14 * q),
  };
}

/** How far the sun's light has reached a part of the way: none low down, where the ground's shadow is, and all of it high up. */
export function sunlit(p: number) {
  'worklet';
  return smooth(0.3, 0.62, p);
}

/** The light itself: where it is, how big and how clear, and how much of it is the sun's white and not the engine's gold. */
export function rocket(t: number, width: number, floor: number) {
  'worklet';
  const p = flown(t);
  const at = climb(p, width, floor);
  return {
    x: at.x,
    y: at.y,
    size: HEAD[0] + (HEAD[1] - HEAD[0]) * p,
    // It comes on over its first second and is lost over the last fifth of the way.
    clear: BRIGHT * clamp(t / 1000) * (1 - smooth(0.8, 1, p)),
    lit: sunlit(p),
  };
}

/** When the light is `p` of the way along, in milliseconds after it left the ground. */
function when(p: number) {
  if (p <= 0) return 0;
  if (p >= 1) return FLIGHT;
  let [low, high] = [0, FLIGHT];
  for (let i = 0; i < 40; i++) {
    const mid = (low + high) / 2;
    if (flown(mid) < p) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

/** When the light reaches the start of each piece of its trail, and the end of the last. */
export const BORN = Array.from({ length: PIECES + 1 }, (_, i) => when(i / PIECES));

/** A piece of the trail as it lies on the screen: where it starts, which way it runs and how long it is. */
export function piece(i: number, width: number, floor: number) {
  const [a, b] = [climb(i / PIECES, width, floor), climb((i + 1) / PIECES, width, floor)];
  return { x: a.x, y: a.y, turn: Math.atan2(b.y - a.y, b.x - a.x), long: Math.hypot(b.x - a.x, b.y - a.y), lit: sunlit((i + 0.5) / PIECES) };
}

/**
 * A piece of the trail `t` milliseconds after the launch: how much of its length the light has drawn, how wide it
 * has spread and how clear it is. Low pieces stay thin and last. High ones spread into the fan and are gone sooner.
 * The wider a piece gets the fainter it is, because it is the same exhaust over more sky.
 */
export function wake(i: number, t: number) {
  'worklet';
  const age = t - BORN[i];
  if (age <= 0) return { drawn: 0, wide: THIN, clear: 0 };
  const p = (i + 0.5) / PIECES;
  const lit = sunlit(p);
  const wide = THIN + (2.2 + (WIDE - THIN - 2.2) * lit) * (1 - Math.exp(-age / (5200 - 1700 * lit)));
  const fade = Math.pow(clamp(1 - age / (15000 - 5000 * lit)), 1.4);
  // The far end of the way is far away: what is left there is dimmer.
  const peak = (TRAIL + (FAN - TRAIL) * lit) * (1 - 0.65 * smooth(0.7, 1, p));
  return { drawn: clamp(age / (BORN[i + 1] - BORN[i])), wide, clear: peak * fade * Math.pow(THIN / wide, 0.35) };
}
