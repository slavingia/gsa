import { bls12_381 } from '@noble/curves/bls12-381.js';
import { sha512 } from '@noble/hashes/sha2.js';
import { concatBytes } from '@noble/hashes/utils.js';

import { utf8 } from '../online/b64';
import { F, G, generator, H, Point, POINT, random, readElement, SCALAR, scalarFrom, times, type Element } from './pedersen';

const G2 = bls12_381.G2.Point;
export const KEY = 96;
export const SIGNATURE = POINT + SCALAR;
export const P1 = generator('BBS / P1');
export const Q = generator('BBS / Q, domain');
export const TAG = generator('message generator 0, holder tag');
export const VALUE = generator('message generator 1, value');
export const ATTESTED = H;
export const UNTIL = generator('message generator 3, valid until');
export const BASES = [TAG, VALUE, ATTESTED, UNTIL];
export { G as BLIND };

export function keygen() {
  const secret = random();
  return { secret, publicKey: G2.BASE.multiply(secret).toBytes() };
}

export const publicKey = (secret: bigint) => G2.BASE.multiply(secret).toBytes();

export function domain(key: Uint8Array, header: Uint8Array) {
  if (key.length !== KEY) throw new Error('Wrong key');
  return scalarFrom(sha512(concatBytes(utf8('Login sample / BBS domain / v1'), key, header)));
}

export function base(key: Uint8Array, header: Uint8Array, messages: bigint[]): Element {
  if (messages.length < 3 || messages.length > BASES.length) throw new Error('Wrong messages');
  return messages.reduce((sum, m, i) => sum.add(times(BASES[i], m)), P1.add(times(Q, domain(key, header))));
}

export function sign(secret: bigint, header: Uint8Array, messages: bigint[]) {
  const key = publicKey(secret);
  const e = scalarFrom(sha512(concatBytes(utf8('Login sample / BBS e / v1'), F.toBytes(secret), header, ...messages.map((m) => F.toBytes(F.create(m))))));
  const A = times(base(key, header, messages), F.inv(F.add(secret, e)));
  return concatBytes(A.toBytes(), F.toBytes(e));
}

export function readSignature(signature: Uint8Array) {
  if (signature.length !== SIGNATURE) throw new Error('Wrong signature');
  const A = readElement(signature.subarray(0, POINT));
  if (A.equals(Point.ZERO)) throw new Error('Wrong signature');
  return { A, e: F.fromBytes(signature.subarray(POINT)) };
}

export type Pair = { g1: Element; key: Uint8Array | null };

export function paired(pairs: Pair[]) {
  const byKey = new Map<string, { g1: Element; g2: InstanceType<typeof G2> }>();
  for (const { g1, key } of pairs) {
    const name = key ? Array.from(key).join() : '';
    const found = byKey.get(name);
    if (found) found.g1 = found.g1.add(g1);
    else byKey.set(name, { g1, g2: key ? G2.fromBytes(key) : G2.BASE });
  }
  const list = [...byKey.values()].filter((p) => !p.g1.equals(Point.ZERO));
  if (!list.length) return true;
  const { Fp12 } = bls12_381.fields;
  return Fp12.eql(bls12_381.pairingBatch(list), Fp12.ONE);
}

export function verify(key: Uint8Array, header: Uint8Array, messages: bigint[], signature: Uint8Array) {
  try {
    const { A, e } = readSignature(signature);
    const B = base(key, header, messages);
    return paired([{ g1: A, key }, { g1: times(A, e).subtract(B), key: null }]);
  } catch {
    return false;
  }
}
