import { ristretto255, ristretto255_hasher } from '@noble/curves/ed25519.js';
import { bytesToNumberLE } from '@noble/curves/utils.js';
import { sha512 } from '@noble/hashes/sha2.js';
import { concatBytes, randomBytes } from '@noble/hashes/utils.js';

import { b64u, unb64u, utf8 } from '../online/b64';

const { Point } = ristretto255;
const { BASE: G, Fn: F } = Point;
const H = ristretto255_hasher.hashToCurve(utf8('Login sample / value generator / v1'));
type Element = typeof G;
const random = () => F.create(bytesToNumberLE(randomBytes(64)));
const times = (point: Element, n: bigint) => n === 0n ? Point.ZERO : point.multiply(n);
const scalar = (n: bigint) => F.toBytes(n);
const challenge = (context: Uint8Array, i: number, ...points: Element[]) =>
  F.create(bytesToNumberLE(sha512(concatBytes(context, Uint8Array.of(i), ...points.map((p) => p.toBytes())))));

export function decode(text: string, length: number) {
  if (typeof text !== 'string' || text.length !== Math.ceil(length * 4 / 3)) throw new Error('Wrong length');
  const bytes = unb64u(text);
  if (b64u(bytes) !== text) throw new Error('Noncanonical bytes');
  return bytes;
}

const readPoint = (text: string) => Point.fromBytes(decode(text, 32));
const readBlind = (text: string) => F.fromBytes(decode(text, 32));

export function commit(value: number, blind = b64u(scalar(random()))) {
  const commitment = times(G, readBlind(blind)).add(times(H, BigInt(value)));
  return { commitment: b64u(commitment.toBytes()), blind, value };
}

export function proveBit(context: Uint8Array, commitment: string, bit: boolean, blind: string) {
  const publicPoint = readPoint(commitment).subtract(bit ? H : Point.ZERO);
  const k = random();
  const announce = times(G, k);
  const c = challenge(context, 0, publicPoint, announce);
  return b64u(concatBytes(announce.toBytes(), scalar(F.add(k, F.mul(c, readBlind(blind))))));
}

export function checkBit(context: Uint8Array, commitment: string, bit: boolean, proof: string) {
  const publicPoint = readPoint(commitment).subtract(bit ? H : Point.ZERO);
  const bytes = decode(proof, 64);
  const announce = Point.fromBytes(bytes.subarray(0, 32));
  const z = F.fromBytes(bytes.subarray(32));
  const c = challenge(context, 0, publicPoint, announce);
  return times(G, z).equals(announce.add(times(publicPoint, c)));
}

const reconstruct = (point: Element, c: bigint, z: bigint) => times(G, z).subtract(times(point, c));

export function proveRange(context: Uint8Array, bits: number, distance: number, blind: string, below: boolean) {
  if (!Number.isSafeInteger(distance) || distance < 0 || distance >= 2 ** bits) throw new Error('Outside the range');
  let remaining = below ? F.neg(readBlind(blind)) : readBlind(blind);
  let weight = H;
  const proof: Uint8Array[] = [];
  for (let i = 0; i < bits; i++) {
    const one = (distance & 2 ** i) !== 0;
    const r = i === bits - 1 ? remaining : random();
    remaining = F.sub(remaining, r);
    const B = times(G, r).add(one ? weight : Point.ZERO);
    const k = random();
    const real = times(G, k);
    const fakeC = random();
    const fakeZ = random();
    const simulated = reconstruct(one ? B : B.subtract(weight), fakeC, fakeZ);
    const c = challenge(context, i, B, one ? simulated : real, one ? real : simulated);
    const realC = F.sub(c, fakeC);
    const realZ = F.add(k, F.mul(realC, r));
    const branches = one ? [fakeC, fakeZ, realC, realZ] : [realC, realZ, fakeC, fakeZ];
    proof.push(B.toBytes(), ...branches.map(scalar));
    weight = weight.double();
  }
  return b64u(concatBytes(...proof));
}

export function checkRange(context: Uint8Array, bits: number, commitment: string, limit: number, below: boolean, proof: string) {
  const bytes = decode(proof, bits * 5 * 32);
  const C = readPoint(commitment);
  const target = below ? times(H, BigInt(limit - 1)).subtract(C) : C.subtract(times(H, BigInt(limit)));
  let weight = H;
  let sum = Point.ZERO;
  for (let i = 0; i < bits; i++) {
    const block = (j: number) => bytes.subarray((5 * i + j) * 32, (5 * i + j + 1) * 32);
    const B = Point.fromBytes(block(0));
    const [c0, z0, c1, z1] = [1, 2, 3, 4].map((j) => F.fromBytes(block(j)));
    const a0 = reconstruct(B, c0, z0);
    const a1 = reconstruct(B.subtract(weight), c1, z1);
    if (F.add(c0, c1) !== challenge(context, i, B, a0, a1)) return false;
    sum = sum.add(B);
    weight = weight.double();
  }
  return sum.equals(target);
}
