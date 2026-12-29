// A shooting star: a thin streak that falls across a corner of Home's night sky and is gone in under a second
// (Sahil, 2026-12-29: “maybe have shooting stars too every once in a while”). What people made goes up in this sky,
// the launch and the satellites. This is the one thing that comes down. Here are its ways, its shape and its timing,
// apart from the drawing (components/america/shooting.tsx) so that they can be tested.

/** How long one lasts, in milliseconds. */
export const LASTS = 760;
/** The streak at its longest and how thick it is, in points, and how clear its head ever is. */
export const LONG = 56;
export const THIN = 1.5;
export const CLEAR = 0.8;
/** The tail is drawn as this many pieces, each fainter than the one before it. */
export const TAIL = 12;

/**
 * How soon the first one falls after Home shows, and how long the sky then waits before each of the next, in turn
 * and round again. The waits are uneven so that they do not come like a clock, and each way down is used in turn.
 */
export const FIRST = 12000;
export const WAITS = [47000, 76000, 58000, 104000] as const;

/**
 * The ways down, each from one place to another: a fraction of the screen's width, and points down from `top` or up
 * from `floor`. The top is the top of the screen's safe area, and the first way falls through the open sky beside
 * the name, under the round button and over whatever Home lists first. The floor is where the open sky ends, at the
 * top of the line to ask on, and the others fall in the strip over it. Anything in front of the sky hides a star as
 * it hides the sky.
 */
export const FALLS = [
  { over: 'top', from: [0.97, 82], to: [0.58, 122] },
  { over: 'floor', from: [0.1, 104], to: [0.44, 50] },
  { over: 'floor', from: [0.92, 98], to: [0.6, 46] },
] as const;

/** Where a star's head is, which way it points, how long its streak is and how clear, `t` of the way down. */
export function falling(way: number, t: number, width: number, floor: number, top: number) {
  'worklet';
  const { over, from, to } = FALLS[way % FALLS.length];
  const y = (v: number) => (over === 'top' ? top + v : floor - v);
  const [x0, y0, x1, y1] = [from[0] * width, y(from[1]), to[0] * width, y(to[1])];
  const run = Math.hypot(x1 - x0, y1 - y0);
  // It slows a little as it burns up.
  const gone = 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 1.5);
  return {
    x: x0 + (x1 - x0) * gone,
    y: y0 + (y1 - y0) * gone,
    turn: Math.atan2(y1 - y0, x1 - x0),
    // The streak is never longer than the way it has come, and it draws in as the star goes out.
    long: Math.min(LONG, run * gone) * Math.min(1, 0.4 + (1 - t) / 0.5),
    clear: CLEAR * Math.max(0, Math.min(1, t / 0.12, (1 - t) / 0.4)),
  };
}
