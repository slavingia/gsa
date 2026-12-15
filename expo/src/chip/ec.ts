// ECDSA signature checking over a prime-field curve, in plain BigInt arithmetic. It only ever verifies public
// data, so it does not need to run in constant time.
import { hex, type Bytes } from './bytes';

export type Curve = { p: bigint; a: bigint; b: bigint; gx: bigint; gy: bigint; n: bigint };

export type Point = [x: bigint, y: bigint, z: bigint];
const INFINITY: Point = [0n, 1n, 0n];

export const big = (b: Bytes) => (b.length ? BigInt('0x' + hex(b)) : 0n);

export const mod = (v: bigint, m: bigint) => {
  const r = v % m;
  return r < 0n ? r + m : r;
};

export function inverse(v: bigint, m: bigint): bigint {
  let [a, b, x, y] = [mod(v, m), m, 1n, 0n];
  while (b) {
    const q = a / b;
    [a, b] = [b, a - q * b];
    [x, y] = [y, x - q * y];
  }
  if (a !== 1n) throw new Error('No inverse');
  return mod(x, m);
}

function double(c: Curve, [x, y, z]: Point): Point {
  if (!z || !y) return INFINITY;
  const { p } = c;
  const yy = mod(y * y, p);
  const s = mod(4n * x * yy, p);
  const zz = mod(z * z, p);
  const m = mod(3n * x * x + c.a * zz * zz, p);
  const x3 = mod(m * m - 2n * s, p);
  return [x3, mod(m * (s - x3) - 8n * yy * yy, p), mod(2n * y * z, p)];
}

export function add(c: Curve, one: Point, two: Point): Point {
  if (!one[2]) return two;
  if (!two[2]) return one;
  const { p } = c;
  const [x1, y1, z1] = one;
  const [x2, y2, z2] = two;
  const z1z1 = mod(z1 * z1, p);
  const z2z2 = mod(z2 * z2, p);
  const u1 = mod(x1 * z2z2, p);
  const u2 = mod(x2 * z1z1, p);
  const s1 = mod(y1 * z2 * z2z2, p);
  const s2 = mod(y2 * z1 * z1z1, p);
  if (u1 === u2) return s1 === s2 ? double(c, one) : INFINITY;
  const h = mod(u2 - u1, p);
  const r = mod(s2 - s1, p);
  const hh = mod(h * h, p);
  const hhh = mod(h * hh, p);
  const v = mod(u1 * hh, p);
  const x3 = mod(r * r - hhh - 2n * v, p);
  return [x3, mod(r * (v - x3) - s1 * hhh, p), mod(h * z1 * z2, p)];
}

export function multiply(c: Curve, k: bigint, point: Point): Point {
  let out = INFINITY;
  let base = point;
  for (let e = k; e > 0n; e >>= 1n) {
    if (e & 1n) out = add(c, out, base);
    base = double(c, base);
  }
  return out;
}

export const onCurve = (c: Curve, x: bigint, y: bigint) => mod(y * y - (x * x * x + c.a * x + c.b), c.p) === 0n;

const bits = (v: bigint) => v.toString(2).length;

/** Checks signature (r, s) on a message digest against an uncompressed public point (04 || X || Y). */
export function verifyEcdsa(c: Curve, publicPoint: Bytes, digest: Bytes, r: bigint, s: bigint): boolean {
  if (publicPoint[0] !== 0x04) return false;
  const half = (publicPoint.length - 1) / 2;
  const qx = big(publicPoint.subarray(1, 1 + half));
  const qy = big(publicPoint.subarray(1 + half));
  if (qx >= c.p || qy >= c.p || !onCurve(c, qx, qy) || !onCurve(c, c.gx, c.gy)) return false;
  if (r <= 0n || r >= c.n || s <= 0n || s >= c.n) return false;
  let e = big(digest);
  const extra = digest.length * 8 - bits(c.n);
  if (extra > 0) e >>= BigInt(extra);
  const w = inverse(s, c.n);
  const sum = add(c, multiply(c, mod(e * w, c.n), [c.gx, c.gy, 1n]), multiply(c, mod(r * w, c.n), [qx, qy, 1n]));
  if (!sum[2]) return false;
  const zInv = inverse(sum[2], c.p);
  return mod(mod(sum[0] * zInv * zInv, c.p), c.n) === r;
}
