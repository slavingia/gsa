export const BACK = 0.8;
export const OPEN = 100;
export const SQUARE = 90;
export const SWING = 103;
export const STRIDE = 125;
export const STEP = 0.22;
export const SIGHT = 4;
export const WAIT = 60;
export const RISE = 260;
export const PULL = 18;
export const GRIP = 0.5;
export const REST = 140;
export const TOTAL = 620;
export const FADE = 180;
export const SHADE = 0.7;
export const CAST = 0.55;
export const REACH = 0.3;
export const DIM = 0.42;
export const LATCH = 12;
export const LET = 120;
export const PAINT = 2;
export const BOUND = 300;
export const KEYS = 400;
export const LEAD = 0.6;

function unit(value: number) {
  'worklet';
  return Math.min(1, Math.max(0, value));
}

function smooth(value: number) {
  'worklet';
  const at = unit(value);
  return at * at * (3 - 2 * at);
}

function radians(angle: number) {
  'worklet';
  return (angle * Math.PI) / 180;
}

function lagged(t: number, lag: number) {
  'worklet';
  if (t <= 0) return 0;
  const x = t / lag;
  return 1 - Math.exp(-x) * (1 + x + (x * x) / 2);
}

function towed(s: number) {
  'worklet';
  if (s <= 0) return 0;
  const beat = PULL * Math.sqrt(1 - GRIP * GRIP);
  return s - (2 * GRIP) / PULL + Math.exp(-GRIP * PULL * s) * (((2 * GRIP) / PULL) * Math.cos(beat * s) + ((2 * GRIP * GRIP - 1) / beat) * Math.sin(beat * s));
}

function sprung(t: number) {
  'worklet';
  return ((towed(t / 1000) - towed((t - RISE) / 1000)) * 1000) / RISE;
}

export function turn(t: number) {
  'worklet';
  return OPEN * lagged(t, SWING);
}

export function lean(t: number) {
  'worklet';
  return Math.min(turn(t), SQUARE - 1);
}

export function walk(t: number) {
  'worklet';
  return lagged(t, STRIDE);
}

export function wide(t: number) {
  'worklet';
  return 1 + STEP * walk(t);
}

export function hinge(t: number) {
  'worklet';
  return 1 - wide(t);
}

export function far(t: number) {
  'worklet';
  return SIGHT / (SIGHT + Math.sin(radians(turn(t))));
}

export function edge(t: number) {
  'worklet';
  return hinge(t) + wide(t) * Math.cos(radians(turn(t))) * far(t);
}

export function gone(t: number) {
  'worklet';
  return edge(t) <= 0;
}

export function near(t: number) {
  'worklet';
  return 1 - (1 - BACK) * (1 - sprung(t - WAIT)) * (1 - smooth((t - (TOTAL - REST)) / REST));
}

export function away(t: number) {
  'worklet';
  return 1 - Math.cos(radians(Math.min(turn(t), SQUARE)));
}

export function latch(t: number) {
  'worklet';
  return unit(turn(t) / LATCH);
}

export function pressed(t: number) {
  'worklet';
  return 1 - smooth(t / LET);
}

export function shadow(t: number) {
  'worklet';
  return Math.sin(radians(Math.min(turn(t), SQUARE))) * unit(edge(t) / REACH);
}

export function gloom(t: number) {
  'worklet';
  return 1 - smooth(1 - edge(t));
}

export type Plan = { move: number; fade: number; open: number };

export function plan(still: boolean): Plan {
  if (still) return { move: 0, fade: FADE, open: FADE };
  return { move: TOTAL, fade: 0, open: TOTAL };
}

export type Wait = { laid: boolean; drawn: number; typing: boolean; waited: number };

export function ready({ laid, drawn, typing, waited }: Wait) {
  if (typing && waited < KEYS) return false;
  return (laid && drawn >= PAINT) || waited >= BOUND;
}

export function cleared(slide: number) {
  return Math.min(KEYS, Math.max(0, slide) * LEAD);
}

export type Entry = { arriving: boolean; home: boolean };

export function entry(was: Entry, page: { turns: boolean; signedIn: boolean }): Entry {
  return { arriving: page.turns ? was.arriving || !was.home : false, home: page.signedIn && (was.home || page.turns) };
}
