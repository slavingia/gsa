export const BACK = 0.8;
export const LATCH = 120;
export const SWING = 580;
export const RISE = 0.85;
export const SETTLE = 420;
export const FADE = 180;
export const SLACK = 48;

const PUSH = 0.35;

export const VIEW = BACK / (1 - BACK);

const ASIDE = 1 / (2 * VIEW);

export const CLEAR = 90 + (Math.atan(ASIDE) * 180) / Math.PI;

function radians(angle: number) {
  'worklet';
  return (Math.min(CLEAR, Math.max(0, angle)) * Math.PI) / 180;
}

export function ease(t: number) {
  'worklet';
  const at = Math.min(1, Math.max(0, t));
  return at < PUSH ? (at * at) / (PUSH * (2 - PUSH)) : (2 * at - PUSH) / (2 - PUSH);
}

export function turn(t: number) {
  'worklet';
  return CLEAR * Math.min(1, Math.max(0, t));
}

export function edge(angle: number) {
  'worklet';
  const a = radians(angle);
  return Math.max(0, 0.5 + ((Math.cos(a) - 0.5) * VIEW) / (VIEW + Math.sin(a)));
}

export function far(angle: number) {
  'worklet';
  return VIEW / (VIEW + Math.sin(radians(angle)));
}

export function lean(angle: number) {
  'worklet';
  const a = radians(angle);
  return (Math.atan2(Math.sin(a), Math.max(0, Math.cos(a) + ASIDE * Math.sin(a))) * 180) / Math.PI;
}

export function reach(angle: number) {
  'worklet';
  const a = radians(angle);
  return Math.hypot(Math.sin(a), Math.max(0, Math.cos(a) + ASIDE * Math.sin(a)));
}

export function away(angle: number) {
  'worklet';
  return 1 - Math.cos(Math.min(Math.PI / 2, radians(angle)));
}

export type Plan = { latch: number; swing: number; rise: number; fade: number; gone: number; open: number };

export function plan(still: boolean): Plan {
  if (still) return { latch: 0, swing: 0, rise: 0, fade: FADE, gone: FADE, open: FADE };
  const rise = LATCH + SWING * RISE;
  return { latch: LATCH, swing: SWING, rise, fade: 0, gone: LATCH + SWING + SLACK, open: rise + SETTLE };
}
