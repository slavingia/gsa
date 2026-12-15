// The groups a chip agrees keys in: an elliptic curve over a prime field, or a prime-order subgroup of the
// integers modulo a prime (classic Diffie-Hellman). PACE and Chip Authentication are written once against this,
// so each runs over either kind. Plain BigInt arithmetic: fine for a concept, but not constant time.
import { hex, unhex, type Bytes } from './bytes';
import { DH_GROUPS, NAMED_CURVES } from './curves';
import { add, big, inverse, mod, multiply, onCurve, type Curve, type Point } from './ec';

export type Group = {
  kind: 'ECDH' | 'DH';
  name: string;
  /** The order of the generator. Private keys are drawn below it. */
  order: bigint;
  /** The comparable strength in bits: half the order's length for a curve, and by the modulus for DH. */
  bits: number;
  /** The generator, encoded as the chip sends group elements: 04 || X || Y, or an integer as long as p. */
  generator: Bytes;
  /** base to the power k. Refuses a base that is not in the group. */
  power: (base: Bytes, k: bigint) => Bytes;
  /** The group operation on two elements. */
  combine: (one: Bytes, two: Bytes) => Bytes;
  /** The shared secret a key derivation takes from an agreed element: the X coordinate, or the whole integer. */
  secret: (element: Bytes) => Bytes;
  /** The integrated mapping's encoding of a field element into the group (Part 11, appendix B, or x^((p-1)/q)). */
  encode: (x: bigint) => Bytes;
  /** The prime of the field, which the integrated mapping reduces by, and its length in bytes. */
  p: bigint;
  size: number;
};

export class GroupError extends Error {}

/** An integer as exactly `size` bytes, big end first. */
export const fixed = (v: bigint, size: number) => unhex(v.toString(16).padStart(size * 2, '0'));

function power(base: bigint, exponent: bigint, m: bigint): bigint {
  let out = 1n;
  let b = mod(base, m);
  for (let e = exponent; e > 0n; e >>= 1n) {
    if (e & 1n) out = (out * b) % m;
    b = (b * b) % m;
  }
  return out;
}

export function curveGroup(c: Curve, name: string): Group {
  const size = Math.ceil(c.p.toString(2).length / 8);
  if (!onCurve(c, c.gx, c.gy)) throw new GroupError('The curve’s base point is not on the curve');
  const encode = (point: Point): Bytes => {
    if (!point[2]) throw new GroupError('The point at infinity');
    const z = inverse(point[2], c.p);
    const zz = mod(z * z, c.p);
    const out = new Uint8Array(1 + 2 * size);
    out[0] = 0x04;
    out.set(fixed(mod(point[0] * zz, c.p), size), 1);
    out.set(fixed(mod(point[1] * zz * z, c.p), size), 1 + size);
    return out;
  };
  const decode = (b: Bytes): Point => {
    if (b[0] !== 0x04 || b.length !== 1 + 2 * size) throw new GroupError('Not an uncompressed point on this curve');
    const x = big(b.subarray(1, 1 + size));
    const y = big(b.subarray(1 + size));
    if (x >= c.p || y >= c.p || !onCurve(c, x, y)) throw new GroupError('The point is not on the curve');
    return [x, y, 1n];
  };
  return {
    kind: 'ECDH',
    name,
    order: c.n,
    bits: Math.floor(c.n.toString(2).length / 2),
    p: c.p,
    size,
    generator: encode([c.gx, c.gy, 1n]),
    power: (base, k) => encode(multiply(c, mod(k, c.n), decode(base))),
    combine: (one, two) => encode(add(c, decode(one), decode(two))),
    secret: (element) => decode(element) && element.slice(1, 1 + size),
    encode: (t) => {
      if (c.p % 4n !== 3n) throw new GroupError('The integrated mapping is not defined on this curve');
      const { p } = c;
      const alpha = mod(-t * t, p);
      const x2 = mod(-c.b * inverse(c.a, p) * (1n + inverse(mod(alpha + alpha * alpha, p), p)), p);
      const x3 = mod(alpha * x2, p);
      const h2 = mod(x2 * x2 * x2 + c.a * x2 + c.b, p);
      const u = mod(t * t * t * h2, p);
      const a = power(h2, p - 1n - (p + 1n) / 4n, p);
      return mod(a * a * h2, p) === 1n ? encode([x2, mod(a * h2, p), 1n]) : encode([x3, mod(a * u, p), 1n]);
    },
  };
}

/** How strong a Diffie-Hellman modulus of this many bits is held to be (NIST SP 800-57). */
const dhBits = (modulus: number) => (modulus >= 3072 ? 128 : modulus >= 2048 ? 112 : modulus >= 1024 ? 80 : 0);

export function dhGroup(p: bigint, g: bigint, q: bigint, name: string): Group {
  const size = Math.ceil(p.toString(2).length / 8);
  const decode = (b: Bytes): bigint => {
    const y = big(b);
    if (y <= 1n || y >= p - 1n || power(y, q, p) !== 1n) throw new GroupError('The value is not in the Diffie-Hellman group');
    return y;
  };
  return {
    kind: 'DH',
    name,
    order: q,
    bits: dhBits(p.toString(2).length),
    p,
    size,
    generator: fixed(g, size),
    power: (base, k) => fixed(power(decode(base), k, p), size),
    combine: (one, two) => fixed((decode(one) * decode(two)) % p, size),
    secret: (element) => fixed(decode(element), size),
    encode: (x) => {
      const mapped = power(x, (p - 1n) / q, p);
      if (mapped === 1n) throw new GroupError('The mapped generator is 1');
      return fixed(mapped, size);
    },
  };
}

/** The standardized domain parameters of Part 11, section 9.5.1, by their id. */
export const STANDARD_PARAMETERS: Record<number, { name: string; oid?: string }> = {
  0: { name: '1024-bit MODP, 160-bit subgroup' },
  1: { name: '2048-bit MODP, 224-bit subgroup' },
  2: { name: '2048-bit MODP, 256-bit subgroup' },
  8: { name: 'NIST P-192', oid: '1.2.840.10045.3.1.1' },
  9: { name: 'Brainpool P192r1', oid: '1.3.36.3.3.2.8.1.1.3' },
  10: { name: 'NIST P-224', oid: '1.3.132.0.33' },
  11: { name: 'Brainpool P224r1', oid: '1.3.36.3.3.2.8.1.1.5' },
  12: { name: 'NIST P-256', oid: '1.2.840.10045.3.1.7' },
  13: { name: 'Brainpool P256r1', oid: '1.3.36.3.3.2.8.1.1.7' },
  14: { name: 'Brainpool P320r1', oid: '1.3.36.3.3.2.8.1.1.9' },
  15: { name: 'NIST P-384', oid: '1.3.132.0.34' },
  16: { name: 'Brainpool P384r1', oid: '1.3.36.3.3.2.8.1.1.11' },
  17: { name: 'Brainpool P512r1', oid: '1.3.36.3.3.2.8.1.1.13' },
  18: { name: 'NIST P-521', oid: '1.3.132.0.35' },
};

export function namedCurve(oid: string): Curve | null {
  const named = NAMED_CURVES[oid];
  if (!named) return null;
  const [p, a, b, gx, gy, n] = named.map((h) => BigInt('0x' + h));
  return { p, a, b, gx, gy, n };
}

const standard = new Map<number, Group>();
export function standardGroup(id: number): Group {
  let group = standard.get(id);
  if (!group) {
    const known = STANDARD_PARAMETERS[id];
    if (!known) throw new GroupError(`Domain parameters ${id} are not standardized`);
    if (known.oid) group = curveGroup(namedCurve(known.oid)!, known.name);
    else {
      const [p, g, q] = DH_GROUPS[id].map((h) => BigInt('0x' + h));
      group = dhGroup(p, g, q, known.name);
    }
    standard.set(id, group);
  }
  return group;
}

/** A private key in [1, order - 1], from random bytes. Draws again rather than reduce, so it stays uniform. */
export function privateKey(group: Group, random: (n: number) => Bytes): bigint {
  const bits = group.order.toString(2).length;
  for (;;) {
    const bytes = random(Math.ceil(bits / 8));
    if (bits % 8) bytes[0] &= 0xff >> (8 - (bits % 8));
    const k = big(bytes);
    if (k > 0n && k < group.order) return k;
  }
}

export const sameElement = (one: Bytes, two: Bytes) => hex(one) === hex(two);
