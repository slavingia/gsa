// COSE_Sign1 (RFC 9052) with ECDSA, the only kind ISO 18013-5 uses for an issuer's or a phone's signature, and
// COSE_Key for the phone's public key. Signatures are r || s, as COSE writes them, not DER.
import { p256, p384, p521 } from '@noble/curves/nist.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { hmac } from '@noble/hashes/hmac.js';
import { sha256, sha384, sha512 } from '@noble/hashes/sha2.js';

import { ascii } from '../chip/bytes';
import { decode, encode, Tagged } from './cbor';

export type Sign1 = {
  /** The protected header as the bytes it was sent in, and decoded. */
  protectedBytes: Uint8Array;
  protectedHeader: Map<unknown, unknown>;
  unprotectedHeader: Map<unknown, unknown>;
  /** Null when the payload is detached, as it is for the phone's signature. */
  payload: Uint8Array | null;
  signature: Uint8Array;
};

/** COSE algorithm identifiers for ECDSA, with the hash each names. */
const ALGORITHMS: Record<number, { name: string; hash: (m: Uint8Array) => Uint8Array }> = {
  [-7]: { name: 'ES256', hash: sha256 },
  [-35]: { name: 'ES384', hash: sha384 },
  [-36]: { name: 'ES512', hash: sha512 },
};

type NobleCurve = typeof p256;
const CURVES: Record<string, NobleCurve> = { p256, p384: p384 as unknown as NobleCurve, p521: p521 as unknown as NobleCurve };

/** COSE curve identifiers (crv) and X.509 curve object identifiers, to the curves noble knows. */
export const COSE_CURVES: Record<number, string> = { 1: 'p256', 2: 'p384', 3: 'p521' };
export const CURVE_OIDS: Record<string, string> = { '1.2.840.10045.3.1.7': 'p256', '1.3.132.0.34': 'p384', '1.3.132.0.35': 'p521' };

/** An EC public key: which curve, and the uncompressed point 04 || X || Y. */
export type PublicKey = { curve: string; point: Uint8Array };

export function readSign1(v: unknown): Sign1 {
  const value = v instanceof Tagged && v.tag === 18 ? v.value : v;
  if (!Array.isArray(value) || value.length !== 4) throw new Error('Not a COSE_Sign1');
  const [p, u, payload, signature] = value;
  if (!(p instanceof Uint8Array) || !(u instanceof Map) || !(signature instanceof Uint8Array)) throw new Error('Not a COSE_Sign1');
  if (payload !== null && !(payload instanceof Uint8Array)) throw new Error('Not a COSE_Sign1');
  const decoded = p.length ? decode(p) : new Map();
  if (!(decoded instanceof Map)) throw new Error('The protected header is not a map');
  return { protectedBytes: p, protectedHeader: decoded, unprotectedHeader: u, payload, signature };
}

/** The bytes a COSE_Sign1 signs: ["Signature1", protected, external_aad, payload]. */
export const toBeSigned = (protectedBytes: Uint8Array, payload: Uint8Array) => encode(['Signature1', protectedBytes, new Uint8Array(0), payload]);

/** The algorithm a COSE_Sign1 names in its protected header, such as "ES256". */
export function algorithmOf(s: Sign1): string | undefined {
  const alg = s.protectedHeader.get(1);
  return typeof alg === 'number' ? ALGORITHMS[alg]?.name : undefined;
}

/** True if the signature is good. `payload` is given when the COSE_Sign1 carries it detached. Never throws. */
export function verifySign1(s: Sign1, key: PublicKey, payload?: Uint8Array): boolean {
  try {
    const alg = ALGORITHMS[s.protectedHeader.get(1) as number];
    const curve = CURVES[key.curve];
    const body = payload ?? s.payload;
    if (!alg || !curve || !body) return false;
    const digest = alg.hash(toBeSigned(s.protectedBytes, body));
    return curve.verify(s.signature, digest, key.point, { prehash: false, lowS: false });
  } catch {
    return false;
  }
}

/** The phone's public key, from the COSE_Key in the security object. */
export function readCoseKey(v: unknown): PublicKey {
  if (!(v instanceof Map) || v.get(1) !== 2) throw new Error('The device key is not an EC2 COSE_Key');
  const curve = COSE_CURVES[v.get(-1) as number];
  const x = v.get(-2);
  const y = v.get(-3);
  if (!curve || !(x instanceof Uint8Array) || !(y instanceof Uint8Array)) throw new Error('The device key is not on a supported curve');
  const point = new Uint8Array(1 + x.length + y.length);
  point[0] = 4;
  point.set(x, 1);
  point.set(y, 1 + x.length);
  return { curve, point };
}

/** A COSE_Key for an uncompressed P-256 point. */
export function coseKey(point: Uint8Array): Map<number, unknown> {
  const half = (point.length - 1) / 2;
  return new Map<number, unknown>([
    [1, 2],
    [-1, 1],
    [-2, point.slice(1, 1 + half)],
    [-3, point.slice(1 + half)],
  ]);
}

/**
 * Signs with ES256 and returns the COSE_Sign1 as a value ready to encode. With `detached`, the payload is signed but
 * sent as null. Used only by the sample issuer and holder.
 */
export function signSign1(privateKey: Uint8Array, payload: Uint8Array, unprotectedHeader: Map<number, unknown>, detached = false): unknown[] {
  const protectedBytes = encode(new Map([[1, -7]]));
  const signature = p256.sign(sha256(toBeSigned(protectedBytes, payload)), privateKey, { prehash: false, extraEntropy: false });
  return [protectedBytes, unprotectedHeader, detached ? null : payload, signature];
}

/**
 * Checks a deviceMac (COSE_Mac0 with HMAC 256/256, ISO 18013-5 9.1.3.5): the MAC key comes from ECDH between the
 * reader's ephemeral private key and the phone's device key, through HKDF with the SessionTranscriptBytes. Never throws.
 */
export function verifyDeviceMac(mac0: unknown, readerPrivateKey: Uint8Array, deviceKey: PublicKey, sessionTranscript: Uint8Array, payload: Uint8Array): boolean {
  try {
    const s = readSign1(mac0);
    if (s.protectedHeader.get(1) !== 5 || deviceKey.curve !== 'p256') return false;
    const shared = p256.getSharedSecret(readerPrivateKey, deviceKey.point).slice(1);
    const salt = sha256(encode(new Tagged(24, sessionTranscript)));
    const key = hkdf(sha256, shared, salt, ascii('EMacKey'), 32);
    const tag = hmac(sha256, key, encode(['MAC0', s.protectedBytes, new Uint8Array(0), payload]));
    return tag.length === s.signature.length && tag.every((b, i) => b === s.signature[i]);
  } catch {
    return false;
  }
}

/** A COSE_Mac0 made the same way, for the sample holder and tests. */
export function macDevice(devicePrivateKey: Uint8Array, readerPublicKey: Uint8Array, sessionTranscript: Uint8Array, payload: Uint8Array): unknown[] {
  const protectedBytes = encode(new Map([[1, 5]]));
  const shared = p256.getSharedSecret(devicePrivateKey, readerPublicKey).slice(1);
  const key = hkdf(sha256, shared, sha256(encode(new Tagged(24, sessionTranscript))), ascii('EMacKey'), 32);
  return [protectedBytes, new Map(), null, hmac(sha256, key, encode(['MAC0', protectedBytes, new Uint8Array(0), payload]))];
}
