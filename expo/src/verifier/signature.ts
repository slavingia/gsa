import { sha512 } from '@noble/hashes/sha2.js';
import { concatBytes } from '@noble/hashes/utils.js';

import { utf8 } from '../online/b64';
import { F, G, Point, POINT, random, readElement, SCALAR, scalarFrom, times } from './pedersen';

const label = utf8('Login sample / transport signature / v2');
export const SIGNED = POINT + SCALAR;

export function keygen() {
  const secret = random();
  return { secret, publicKey: times(G, secret).toBytes() };
}

export function sign(message: Uint8Array, secret: bigint) {
  const k = random();
  const R = times(G, k).toBytes();
  const c = scalarFrom(sha512(concatBytes(label, R, times(G, secret).toBytes(), message)));
  return concatBytes(R, F.toBytes(F.add(k, F.mul(c, secret))));
}

export function verifyOne(signature: Uint8Array, message: Uint8Array, publicKey: Uint8Array) {
  try {
    if (signature.length !== SIGNED) return false;
    const R = readElement(signature.subarray(0, POINT));
    const key = readElement(publicKey);
    if (R.equals(Point.ZERO) || key.equals(Point.ZERO)) return false;
    const c = scalarFrom(sha512(concatBytes(label, signature.subarray(0, POINT), publicKey, message)));
    return times(G, F.fromBytes(signature.subarray(POINT))).equals(R.add(times(key, c)));
  } catch {
    return false;
  }
}
