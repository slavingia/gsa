// The group the sealed amount lives in: P-256, with generators nobody knows a relation between.
import { pippenger } from '@noble/curves/abstract/curve.js';
import { p256 } from '@noble/curves/nist.js';
import { sha256 } from '@noble/hashes/sha2.js';

export const Point = p256.Point;
export type Pt = InstanceType<typeof Point>;
export const q = Point.Fn.ORDER;
const p = Point.Fp.ORDER;

/** Bits in a range proof. A proof shows a number is between 0 and 2^32 − 1. */
export const BITS = 32;
export const DOMAIN = 'login.gov sealed fact v1';

const text = new TextEncoder();
export const utf8 = (value: string) => text.encode(value);

export function concat(...parts: (Uint8Array | number[])[]) {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

export function toBig(bytes: Uint8Array) {
  let value = 0n;
  for (const byte of bytes) value = (value << 8n) | BigInt(byte);
  return value;
}

export function toBytes(value: bigint, length = 32) {
  const out = new Uint8Array(length);
  for (let i = length - 1; i >= 0; i--) {
    out[i] = Number(value & 0xffn);
    value >>= 8n;
  }
  if (value) throw new Error('Too large');
  return out;
}

export const mod = (value: bigint) => {
  const r = value % q;
  return r < 0n ? r + q : r;
};
export const inv = (value: bigint) => Point.Fn.inv(mod(value));
export const dot = (a: bigint[], b: bigint[]) => mod(a.reduce((sum, x, i) => sum + x * b[i], 0n));

/** A secret number below the group order, never zero. Sixteen spare bytes keep the reduction even. */
export function randomScalar(): bigint {
  const value = mod(toBig(crypto.getRandomValues(new Uint8Array(48))));
  return value || randomScalar();
}

/** The sum of each point times its number. Not constant time: see SEALED.md. */
export function msm(points: Pt[], scalars: bigint[]): Pt {
  if (points.length !== scalars.length) throw new Error('Lengths differ');
  return points.length ? pippenger(Point, points, scalars.map(mod)) : Point.ZERO;
}

/**
 * A point made from a label alone: hash the label and a counter, take the first hash that is the x of a point, and
 * use the point with an even y. Nobody chose it, so nobody knows how it relates to any other generator.
 */
export function generator(label: string): Pt {
  for (let counter = 0; ; counter++) {
    const x = sha256(utf8(`${DOMAIN} ${label} ${counter}`));
    if (toBig(x) >= p) continue;
    try {
      return Point.fromBytes(concat([2], x));
    } catch {
      // Not on the curve. Try the next counter.
    }
  }
}

let table: { G: Pt; H: Pt; U: Pt; Gs: Pt[]; Hs: Pt[] } | undefined;

/** G carries the amount, H the blinding, and the rest belong to the range proof. Made once, on first use. */
export function bases() {
  table ??= {
    G: Point.BASE,
    H: generator('H'),
    U: generator('U'),
    Gs: Array.from({ length: BITS }, (_, i) => generator('G' + i)),
    Hs: Array.from({ length: BITS }, (_, i) => generator('H' + i)),
  };
  return table;
}

export function readPoint(bytes: Uint8Array): Pt {
  if (bytes.length !== 33 || (bytes[0] !== 2 && bytes[0] !== 3)) throw new Error('Not a point');
  return Point.fromBytes(bytes);
}

export function readScalar(bytes: Uint8Array): bigint {
  const value = toBig(bytes);
  if (bytes.length !== 32 || value >= q) throw new Error('Not a scalar');
  return value;
}

/**
 * What both sides have seen so far, hashed. Every challenge comes from it, so a proof made for one request and one
 * seal cannot be shown for another.
 */
export class Transcript {
  private state: Uint8Array;

  constructor(label: string) {
    this.state = sha256(utf8(label));
  }

  absorb(tag: string, data: Uint8Array) {
    const name = utf8(tag);
    this.state = sha256(concat(this.state, toBytes(BigInt(name.length), 4), name, toBytes(BigInt(data.length), 4), data));
  }

  point(tag: string, point: Pt) {
    this.absorb(tag, point.toBytes(true));
  }

  scalar(tag: string, value: bigint) {
    this.absorb(tag, toBytes(value));
  }

  /** A number below the group order that depends on everything absorbed so far. Zero is refused. */
  challenge(tag: string): bigint {
    const name = utf8(tag);
    const wide = concat(sha256(concat(this.state, name, [0])), sha256(concat(this.state, name, [1])));
    this.state = sha256(concat(this.state, name, [2]));
    const value = mod(toBig(wide));
    if (!value) throw new Error('Zero challenge');
    return value;
  }
}
