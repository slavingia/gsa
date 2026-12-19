import { ristretto255, ristretto255_hasher } from '@noble/curves/ed25519.js';
import { bytesToNumberLE } from '@noble/curves/utils.js';
import { sha512 } from '@noble/hashes/sha2.js';
import { concatBytes, randomBytes } from '@noble/hashes/utils.js';

import { b64u, unb64u, utf8 } from '../online/b64';

export const { Point } = ristretto255;
export const { BASE: G, Fn: F } = Point;
export const H = ristretto255_hasher.hashToCurve(utf8('Login sample / value generator / v1'));
export type Element = typeof G;

export function random() {
  let value: bigint;
  do {
    value = F.create(bytesToNumberLE(randomBytes(64)));
  } while (!value);
  return value;
}

export const times = (point: Element, n: bigint) => n === 0n ? Point.ZERO : point.multiply(n);

export function decode(text: string, length: number) {
  if (typeof text !== 'string' || text.length !== Math.ceil(length * 4 / 3)) throw new Error('Wrong length');
  const bytes = unb64u(text);
  if (b64u(bytes) !== text) throw new Error('Noncanonical bytes');
  return bytes;
}

export const readPoint = (text: string) => Point.fromBytes(decode(text, 32));
export const readBlind = (text: string) => F.fromBytes(decode(text, 32));

export function commit(value: number, blind = b64u(F.toBytes(random()))) {
  const commitment = times(G, readBlind(blind)).add(times(H, BigInt(value)));
  return { commitment: b64u(commitment.toBytes()), blind, value };
}

export type Shown = { commitment: string; value: number };

function combine(context: Uint8Array, shown: Shown[]) {
  const points = shown.map(({ commitment, value }) => readPoint(commitment).subtract(times(H, BigInt(value))));
  const seed = sha512(concatBytes(utf8('Login sample / openings / v1'), context, ...points.map((p) => p.toBytes())));
  const weights = points.map((_, i) => F.create(bytesToNumberLE(sha512(concatBytes(seed, Uint8Array.of(i))))) || 1n);
  const point = points.reduce((sum, p, i) => sum.add(times(p, weights[i])), Point.ZERO);
  return { point, weights, seed };
}

function challenge(seed: Uint8Array, publicPoint: Element, announce: Element) {
  return F.create(bytesToNumberLE(sha512(concatBytes(seed, publicPoint.toBytes(), announce.toBytes()))));
}

export function proveOpenings(context: Uint8Array, shown: (Shown & { blind: string })[]) {
  const { point, weights, seed } = combine(context, shown);
  const blind = shown.reduce((sum, s, i) => F.add(sum, F.mul(weights[i], readBlind(s.blind))), 0n);
  const k = random();
  const announce = times(G, k);
  return concatBytes(announce.toBytes(), F.toBytes(F.add(k, F.mul(challenge(seed, point, announce), blind))));
}

export function checkOpenings(context: Uint8Array, shown: Shown[], proof: Uint8Array) {
  if (!shown.length || proof.length !== 64) return false;
  const { point, seed } = combine(context, shown);
  const announce = Point.fromBytes(proof.subarray(0, 32));
  if (announce.equals(Point.ZERO)) return false;
  const z = F.fromBytes(proof.subarray(32));
  return times(G, z).equals(announce.add(times(point, challenge(seed, point, announce))));
}
