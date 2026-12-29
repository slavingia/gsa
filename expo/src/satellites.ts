// A line of satellites that crosses Home's night sky now and then, the kind seen for a few evenings after a launch:
// small, faint, evenly strung and slow. This is its shape, its ways across and its timing, apart from the drawing
// (components/america/satellites.tsx) so that they can be tested. It is nobody's mark and carries no name.

/** How many are in a train, how far apart they ride and how big each is, in points. */
export const COUNT = 16;
export const APART = 9;
export const DOT = 2;
/** At its clearest a train is still faint: this much of an ivory dot. */
export const FAINT = 0.5;
/** How long a train takes to cross, how long the sky is then empty, and how soon the first one comes. */
export const PASS = 28000;
export const BETWEEN = 150000;
export const FIRST = 5000;

/** Each one catches a little more or less light than the next. The pattern is fixed: nothing twinkles. */
export const LIGHT = [1, 0.82, 0.94, 0.7, 0.9, 1, 0.76, 0.88, 0.96, 0.72, 0.9, 0.8, 1, 0.74, 0.86, 0.68] as const;

/**
 * The ways across, each from one side of the screen to the other, as heights above `floor`. The floor is where
 * Home's open sky ends, at the top of the line to ask on. A train stays low, in the strip just over that line,
 * because it is the one part of Home that is sky whatever else is on the screen: higher up, the chats stand in
 * front of the sky, and a train goes behind them like anything else in it. On a short screen that strip is about
 * a hundred points tall, and the last 34 of them fade into the line to ask on, so the ways keep between the two.
 */
export const WAYS = [
  { from: [0, 38], to: [1, 88] },
  { from: [1, 92], to: [0, 46] },
] as const;

/** Where the head of a train is, which way it points and how clear it is, `t` of the way across. */
export function passing(way: number, t: number, width: number, floor: number) {
  'worklet';
  const { from, to } = WAYS[way % WAYS.length];
  const length = (COUNT - 1) * APART;
  const x0 = from[0] * width;
  const x1 = to[0] * width;
  const y0 = floor - from[1];
  const y1 = floor - to[1];
  const run = Math.hypot(x1 - x0, y1 - y0);
  const ux = (x1 - x0) / run;
  const uy = (y1 - y0) / run;
  // The head starts just off the screen and stops when the last of the train has left it.
  const along = -8 + t * (run + length + 16);
  return {
    x: x0 + ux * along,
    y: y0 + uy * along,
    turn: Math.atan2(uy, ux),
    // It comes out of nothing and goes back into it, over the first and the last tenth of the way.
    clear: FAINT * Math.max(0, Math.min(1, t / 0.1, (1 - t) / 0.1)),
  };
}
