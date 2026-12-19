import { pippenger } from '@noble/curves/abstract/curve.js';
import { ristretto255_hasher } from '@noble/curves/ed25519.js';
import { bytesToNumberLE } from '@noble/curves/utils.js';
import { sha512 } from '@noble/hashes/sha2.js';
import { concatBytes } from '@noble/hashes/utils.js';

import { utf8 } from '../online/b64';
import { Reader } from './bytes';
import { F, G, H, Point, random, readBlind, readPoint, times, type Element } from './pedersen';

export type Range = { commitment: string; limit: number; below: boolean; bits: number };
export type Opening = Range & { value: number; blind: string };

const vector = <T>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i));
const sum = (v: bigint[]) => v.reduce((s, x) => F.add(s, x), 0n);
const dot = (a: bigint[], b: bigint[]) => sum(a.map((x, i) => F.mul(x, b[i])));
const plus = (a: bigint[], x: bigint, b: bigint[]) => a.map((v, i) => F.add(v, F.mul(x, b[i])));
const mult = (points: Element[], scalars: bigint[]) =>
  points.reduce((s, p, i) => s.add(times(p, scalars[i])), Point.ZERO);

function powers(x: bigint, n: number) {
  const out = [1n];
  for (let i = 1; i < n; i++) out.push(F.mul(out[i - 1], x));
  return out;
}

function generators(name: string) {
  const points: Element[] = [];
  return (n: number) => {
    while (points.length < n) {
      points.push(ristretto255_hasher.hashToCurve(utf8(`Login sample / Bulletproof / ${name} / ${points.length}`)));
    }
    return points.slice(0, n);
  };
}

const left = generators('G');
const right = generators('H');

function distance({ commitment, limit, below }: Range) {
  const point = readPoint(commitment);
  return below ? times(H, BigInt(limit - 1)).subtract(point) : point.subtract(times(H, BigInt(limit)));
}

function transcript(context: Uint8Array, ranges: Range[]) {
  const widths = ranges.map((r) => r.bits);
  const total = widths.reduce((s, width) => s + width, 0);
  if (!total || total > 64 || !widths.every((w) => w === 8 || w === 16 || w === 24) || context.length !== 32) {
    throw new Error('Bad range domains');
  }
  const n = 2 ** Math.ceil(Math.log2(total));
  const values = ranges.map(distance);
  let state = sha512(concatBytes(utf8('Login sample / Bulletproof / v1'), context, Uint8Array.of(...widths), ...values.map((p) => p.toBytes())));
  function challenge(tag: string, ...parts: Uint8Array[]) {
    state = sha512(concatBytes(state, utf8(tag), ...parts));
    const scalar = F.create(bytesToNumberLE(state));
    if (!scalar) throw new Error('Zero challenge');
    return scalar;
  }
  function weights(A: Element, S: Element) {
    const y = challenge('y', A.toBytes(), S.toBytes());
    const z = challenge('z');
    const Y = powers(y, n);
    const Z = powers(z, values.length + 2).slice(2);
    const W = widths.flatMap((bits, j) => vector(bits, (i) => F.mul(Z[j], 1n << BigInt(i))));
    while (W.length < n) W.push(0n);
    return { y, z, Y, Z, W };
  }
  return { n, values, weights, challenge };
}

function bases(n: number, y: bigint) {
  const inverses = powers(F.inv(y), n);
  return { g: left(n), h: right(n).map((p, i) => times(p, inverses[i])) };
}

function split<T>(v: T[]) {
  return [v.slice(0, v.length / 2), v.slice(v.length / 2)];
}

function fold(points: Element[], x: bigint, inverse: bigint) {
  const [a, b] = split(points);
  return a.map((p, i) => times(p, inverse).add(times(b[i], x)));
}

export function proveRange(context: Uint8Array, ranges: Opening[]) {
  const { n, weights, challenge } = transcript(context, ranges);
  const bits = ranges.flatMap(({ value, limit, below, bits }) => {
    const d = below ? limit - 1 - value : value - limit;
    if (!Number.isSafeInteger(d) || d < 0 || d >= 2 ** bits) throw new Error('Outside the range');
    return vector(bits, (i) => BigInt(Math.floor(d / 2 ** i) % 2));
  });
  while (bits.length < n) bits.push(0n);
  const aR = bits.map((v) => F.sub(v, 1n));
  const alpha = random();
  const rho = random();
  const sL = vector(n, random);
  const sR = vector(n, random);
  const commit = (l: bigint[], r: bigint[], blind: bigint) =>
    mult(left(n), l).add(mult(right(n), r)).add(times(G, blind));
  const A = commit(bits, aR, alpha);
  const S = commit(sL, sR, rho);
  const { y, z, Y, Z, W } = weights(A, S);
  const l0 = bits.map((v) => F.sub(v, z));
  const r0 = aR.map((v, i) => F.add(F.mul(Y[i], F.add(v, z)), W[i]));
  const r1 = sR.map((v, i) => F.mul(Y[i], v));
  const tau1 = random();
  const tau2 = random();
  const T1 = times(H, F.add(dot(l0, r1), dot(sL, r0))).add(times(G, tau1));
  const T2 = times(H, dot(sL, r1)).add(times(G, tau2));
  const x = challenge('x', T1.toBytes(), T2.toBytes());
  let a = plus(l0, x, sL);
  let b = plus(r0, x, r1);
  const t = dot(a, b);
  const blinds = ranges.map((r) => r.below ? F.neg(readBlind(r.blind)) : readBlind(r.blind));
  const tau = F.add(dot(Z, blinds), F.mul(x, F.add(tau1, F.mul(x, tau2))));
  const mu = F.add(alpha, F.mul(x, rho));
  const scalars = [t, tau, mu].map((s) => F.toBytes(s));
  const proof = [A.toBytes(), S.toBytes(), T1.toBytes(), T2.toBytes(), ...scalars];
  const U = times(H, challenge('w', ...scalars));
  let { g, h } = bases(n, y);
  while (a.length > 1) {
    const [aL, aR] = split(a);
    const [bL, bR] = split(b);
    const [gL, gR] = split(g);
    const [hL, hR] = split(h);
    const L = mult(gR, aL).add(mult(hL, bR)).add(times(U, dot(aL, bR)));
    const R = mult(gL, aR).add(mult(hR, bL)).add(times(U, dot(aR, bL)));
    proof.push(L.toBytes(), R.toBytes());
    const u = challenge('u', L.toBytes(), R.toBytes());
    const inv = F.inv(u);
    a = aL.map((v, i) => F.add(F.mul(v, u), F.mul(aR[i], inv)));
    b = bL.map((v, i) => F.add(F.mul(v, inv), F.mul(bR[i], u)));
    g = fold(g, u, inv);
    h = fold(h, inv, u);
  }
  return concatBytes(...proof, F.toBytes(a[0]), F.toBytes(b[0]));
}

export function checkRange(context: Uint8Array, ranges: Range[], proof: Uint8Array) {
  const { n, values, weights, challenge } = transcript(context, ranges);
  const reader = new Reader(proof);
  const point = () => {
    const element = Point.fromBytes(reader.take(32));
    if (element.equals(Point.ZERO)) throw new Error('Invalid proof point');
    return element;
  };
  const scalar = () => F.fromBytes(reader.take(32));
  const A = point(), S = point(), T1 = point(), T2 = point();
  const { y, z, Y, Z, W } = weights(A, S);
  const x = challenge('x', T1.toBytes(), T2.toBytes());
  const t = scalar(), tau = scalar(), mu = scalar();
  const delta = F.sub(F.mul(F.sub(z, F.sqr(z)), sum(Y)), F.mul(z, sum(W)));
  const polynomial = mult(values, Z).add(times(H, delta)).add(times(T1, x)).add(times(T2, F.sqr(x)));
  if (!polynomial.equals(times(H, t).add(times(G, tau)))) return false;

  const w = challenge('w', F.toBytes(t), F.toBytes(tau), F.toBytes(mu));
  const points = [A, S, G];
  const coefficients = [1n, x, F.neg(mu)];
  let folds = [1n];
  while (folds.length < n) {
    const L = point(), R = point();
    const u = challenge('u', L.toBytes(), R.toBytes());
    const inv = F.inv(u);
    points.push(L, R);
    coefficients.push(F.sqr(u), F.sqr(inv));
    folds = folds.flatMap((v) => [F.mul(v, inv), F.mul(v, u)]);
  }
  const a = scalar(), b = scalar();
  reader.end();
  const inverses = powers(F.inv(y), n);
  const g = folds.map((s) => F.neg(F.add(z, F.mul(a, s))));
  const h = plus(W, z, Y).map((v, i) => F.mul(inverses[i], F.sub(v, F.mul(b, folds[n - 1 - i]))));
  const inner = F.mul(w, F.sub(t, F.mul(a, b)));
  return pippenger(Point, [...points, H, ...left(n), ...right(n)], [...coefficients, inner, ...g, ...h]).equals(Point.ZERO);
}
