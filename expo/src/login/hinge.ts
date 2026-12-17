export const BACK = 0.8;
export const SETTLE = 60;
export const SWING = 800;
export const FADE = 180;
export const SQUARE = 90;
export const IN = 0.3;
export const OUT = 0.4;
export const LEAVE = 72;

export const VIEW = BACK / (1 - BACK);

function unit(value: number) {
  'worklet';
  return Math.min(1, Math.max(0, value));
}

function radians(angle: number) {
  'worklet';
  return (Math.min(SQUARE, Math.max(0, angle)) * Math.PI) / 180;
}

function along(u: number, first: number, second: number) {
  'worklet';
  const v = 1 - u;
  return 3 * v * v * u * first + 3 * v * u * u * second + u * u * u;
}

export function ease(t: number) {
  'worklet';
  const at = unit(t);
  if (at <= 0) return 0;
  if (at >= 1) return 1;
  let low = 0;
  let high = 1;
  for (let n = 0; n < 32; n++) {
    const mid = (low + high) / 2;
    if (along(mid, IN, OUT) < at) low = mid;
    else high = mid;
  }
  return along((low + high) / 2, 0, 1);
}

export function turn(progress: number) {
  'worklet';
  return SQUARE * unit(progress);
}

export function walk(progress: number) {
  'worklet';
  return unit(progress);
}

export function sight(step: number) {
  'worklet';
  return VIEW - unit(step);
}

export function wide(step: number) {
  'worklet';
  return VIEW / sight(step);
}

export function near(step: number) {
  'worklet';
  return VIEW / (sight(step) + 1);
}

export function hinge(step: number) {
  'worklet';
  return (1 - wide(step)) / 2;
}

export function edge(angle: number, step = 0) {
  'worklet';
  const a = radians(angle);
  return Math.max(0, 0.5 + ((Math.cos(a) - 0.5) * VIEW) / (sight(step) + Math.sin(a)));
}

export function far(angle: number, step = 0) {
  'worklet';
  return VIEW / (sight(step) + Math.sin(radians(angle)));
}

export function lean(angle: number, step = 0) {
  'worklet';
  const a = radians(angle);
  return (Math.atan2(Math.sin(a), Math.cos(a) + Math.sin(a) / (2 * sight(step))) * 180) / Math.PI;
}

export function reach(angle: number, step = 0) {
  'worklet';
  const a = radians(angle);
  return Math.hypot(Math.sin(a), Math.cos(a) + Math.sin(a) / (2 * sight(step)));
}

export function away(angle: number) {
  'worklet';
  return 1 - Math.cos(radians(angle));
}

export function gone(angle: number) {
  'worklet';
  const left = unit((SQUARE - angle) / (SQUARE - LEAVE));
  return left * left * (3 - 2 * left);
}

export type Plan = { settle: number; swing: number; fade: number; open: number };

export function plan(still: boolean): Plan {
  if (still) return { settle: 0, swing: 0, fade: FADE, open: FADE };
  return { settle: SETTLE, swing: SWING, fade: 0, open: SETTLE + SWING };
}
