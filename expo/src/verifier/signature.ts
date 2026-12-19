import { bytesToNumberLE } from '@noble/curves/utils.js';
import { sha512 } from '@noble/hashes/sha2.js';
import { concatBytes } from '@noble/hashes/utils.js';

import { utf8 } from '../online/b64';
import { F, G, Point, random, times, type Element } from './pedersen';

const scalar = (...parts: Uint8Array[]) => F.create(bytesToNumberLE(sha512(concatBytes(...parts))));
const one = utf8('Login sample / issuer signature / v1');
const many = utf8('Login sample / joined signatures / v1');

export function keygen() {
  const secret = random();
  return { secret, publicKey: times(G, secret).toBytes() };
}

export function sign(message: Uint8Array, secret: bigint) {
  const k = random();
  const R = times(G, k).toBytes();
  const c = scalar(one, R, times(G, secret).toBytes(), message);
  return concatBytes(R, F.toBytes(F.add(k, F.mul(c, secret))));
}

export type Signed = { nonce: Uint8Array; publicKey: Uint8Array; message: Uint8Array };

function parts(items: Signed[]) {
  const seed = sha512(concatBytes(many, ...items.flatMap((s) => [s.nonce, s.publicKey, sha512(s.message)])));
  return items.map(({ nonce, publicKey, message }, i) => {
    const R = Point.fromBytes(nonce);
    const key = Point.fromBytes(publicKey);
    if (R.equals(Point.ZERO) || key.equals(Point.ZERO)) throw new Error('Invalid signature');
    const point: Element = R.add(times(key, scalar(one, nonce, publicKey, message)));
    return { point, weight: scalar(seed, Uint8Array.of(i)) || 1n };
  });
}

export function join(items: (Signed & { response: Uint8Array })[]) {
  const weights = parts(items);
  return F.toBytes(items.reduce((sum, s, i) => F.add(sum, F.mul(weights[i].weight, F.fromBytes(s.response))), 0n));
}

export function verifyJoined(items: Signed[], joined: Uint8Array) {
  try {
    if (!items.length) return false;
    const sum = parts(items).reduce((total, { point, weight }) => total.add(times(point, weight)), Point.ZERO);
    return times(G, F.fromBytes(joined)).equals(sum);
  } catch {
    return false;
  }
}

export function verifyOne(signature: Uint8Array, message: Uint8Array, publicKey: Uint8Array) {
  const item = { nonce: signature.subarray(0, 32), publicKey, message };
  return signature.length === 64 && verifyJoined([item], join([{ ...item, response: signature.subarray(32) }]));
}
