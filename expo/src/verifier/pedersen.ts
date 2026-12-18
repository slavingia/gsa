import { ristretto255, ristretto255_hasher } from '@noble/curves/ed25519.js';
import { bytesToNumberLE } from '@noble/curves/utils.js';
import { sha256, sha512 } from '@noble/hashes/sha2.js';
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

export const setDigest = (commitments: string[]) => sha256(utf8(JSON.stringify(commitments)));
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

function challenge(context: Uint8Array, publicPoint: Element, announce: Element) {
  const bytes = concatBytes(utf8('Login sample / bit / v2'), context, publicPoint.toBytes(), announce.toBytes());
  return F.create(bytesToNumberLE(sha512(bytes)));
}

export function proveBit(context: Uint8Array, commitment: string, bit: boolean, blind: string) {
  const publicPoint = readPoint(commitment).subtract(bit ? H : Point.ZERO);
  const k = random();
  const announce = times(G, k);
  const c = challenge(context, publicPoint, announce);
  return concatBytes(announce.toBytes(), F.toBytes(F.add(k, F.mul(c, readBlind(blind)))));
}

export function checkBit(context: Uint8Array, commitment: string, bit: boolean, proof: Uint8Array) {
  const publicPoint = readPoint(commitment).subtract(bit ? H : Point.ZERO);
  const announce = Point.fromBytes(proof.subarray(0, 32));
  if (announce.equals(Point.ZERO)) return false;
  const z = F.fromBytes(proof.subarray(32));
  return times(G, z).equals(announce.add(times(publicPoint, challenge(context, publicPoint, announce))));
}
