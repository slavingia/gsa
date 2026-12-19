import { bls12_381 } from '@noble/curves/bls12-381.js';
import { bytesToNumberBE } from '@noble/curves/utils.js';
import { randomBytes } from '@noble/hashes/utils.js';

import { b64u, unb64u, utf8 } from '../online/b64';

export const Point = bls12_381.G1.Point;
export const F = bls12_381.fields.Fr;
export const POINT = 48;
export const SCALAR = 32;
export type Element = InstanceType<typeof Point>;

export const generator = (label: string): Element =>
  Point.fromAffine(bls12_381.G1.hashToCurve(utf8(label), { DST: 'LOGIN-SAMPLE-V3_BLS12381G1_XMD:SHA-256_SSWU_RO_' }).toAffine());

export const G = generator('blinding generator');
export const H = generator('message generator 2, attested');

export const scalarFrom = (bytes: Uint8Array) => F.create(bytesToNumberBE(bytes));

export function random() {
  let value: bigint;
  do {
    value = scalarFrom(randomBytes(48));
  } while (!value);
  return value;
}

export const times = (point: Element, n: bigint) => {
  const k = F.create(n);
  return k === 0n ? Point.ZERO : point.multiplyUnsafe(k);
};

export function decode(text: string, length: number) {
  if (typeof text !== 'string' || text.length !== Math.ceil(length * 4 / 3)) throw new Error('Wrong length');
  const bytes = unb64u(text);
  if (b64u(bytes) !== text) throw new Error('Noncanonical bytes');
  return bytes;
}

export function readElement(bytes: Uint8Array) {
  const point = Point.fromBytes(bytes);
  point.assertValidity();
  return point;
}
