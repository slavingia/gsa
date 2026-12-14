// PACE, Password Authenticated Connection Establishment (ICAO Doc 9303, Part 11, section 4.4), with the generic
// mapping over elliptic curves. Like Basic Access Control it proves the reader knows the photo page, but the key
// it agrees is as strong as the curve, not as weak as the printed dates. Newer passports may answer only to PACE.
//
// The chip lists what it speaks in EF.CardAccess. The reader picks a protocol, then in four General Authenticate
// steps: the chip sends a nonce encrypted under the password key; both sides map it onto a fresh generator with an
// anonymous Diffie-Hellman; they agree a key on that generator; and each proves it holds the key with a token.
import { weierstrass } from '@noble/curves/abstract/weierstrass.js';
import forge from 'node-forge';

import { ascii, berLength, concat, fromBinary, hex, readLength, same, tlv, toBinary, type Bytes } from './bytes';
import { cmac8, decryptAes, deriveAesKey, sha1 } from './crypto';
import { NAMED_CURVES } from './curves';
import { big } from './ec';
import { ChipError, statusOf, type Session, type Transceive } from './session';
import { kids, oid, parse } from './sig';

const PACE_ECDH_GM = '0.4.0.127.0.7.2.2.4.2';

/** The protocols this reader speaks, by object identifier, with their AES key length. */
export const PACE_PROTOCOLS: Record<string, { name: string; cipher: string; keyLength: 16 | 24 | 32 }> = {
  [`${PACE_ECDH_GM}.2`]: { name: 'ECDH, generic mapping, AES-128', cipher: 'AES-128', keyLength: 16 },
  [`${PACE_ECDH_GM}.3`]: { name: 'ECDH, generic mapping, AES-192', cipher: 'AES-192', keyLength: 24 },
  [`${PACE_ECDH_GM}.4`]: { name: 'ECDH, generic mapping, AES-256', cipher: 'AES-256', keyLength: 32 },
};

/** The standardized domain parameters (Part 11, section 9.5.1, table 12) this reader has curves for. */
export const PACE_CURVES: Record<number, { name: string; oid: string }> = {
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

/** One PACEInfo from EF.CardAccess. `parameterId` is null when the chip leaves it out. */
export type PaceInfo = { protocol: string; version: number; parameterId: number | null };

/** The PACEInfos in EF.CardAccess, a SET OF SecurityInfo. Other kinds of SecurityInfo are skipped. */
export function parseCardAccess(cardAccess: Bytes): PaceInfo[] {
  const { length, start } = readLength(cardAccess, 1);
  const infos: PaceInfo[] = [];
  for (const info of kids(parse(toBinary(cardAccess.subarray(0, start + length))))) {
    const fields = kids(info);
    const protocol = oid(fields[0]);
    if (!protocol.startsWith('0.4.0.127.0.7.2.2.4.')) continue;
    const int = (i: number) => (fields[i] ? Number(big(fromBinary(fields[i].value as string))) : null);
    infos.push({ protocol, version: int(1) ?? 0, parameterId: int(2) });
  }
  return infos;
}

/** The first PACEInfo this reader can run, or null if there is none and Basic Access Control is the way in. */
export const choosePace = (infos: PaceInfo[]) => infos.find((i) => i.version === 2 && PACE_PROTOCOLS[i.protocol] && i.parameterId !== null && PACE_CURVES[i.parameterId]) ?? null;

type Point = ReturnType<typeof weierstrass<bigint>>['BASE'];
export type PaceCurve = { Point: ReturnType<typeof weierstrass<bigint>>; G: Point; n: bigint; size: number };

const curves = new Map<number, PaceCurve>();
export function paceCurve(parameterId: number): PaceCurve {
  let c = curves.get(parameterId);
  if (!c) {
    const known = PACE_CURVES[parameterId] && NAMED_CURVES[PACE_CURVES[parameterId].oid];
    if (!known) throw new ChipError(`PACE domain parameters ${parameterId} are not supported`);
    const [p, a, b, Gx, Gy, n] = known.map((h) => BigInt('0x' + h));
    const Point = weierstrass<bigint>({ p, n, h: 1n, a, b, Gx, Gy });
    c = { Point, G: Point.BASE, n, size: Math.ceil(p.toString(16).length / 2) };
    curves.set(parameterId, c);
  }
  return c;
}

/** A private key in [1, n - 1], from random bytes. Draws again rather than reduce, so it stays uniform. */
export function privateKey(curve: PaceCurve, random: (n: number) => Bytes): bigint {
  const bits = curve.n.toString(2).length;
  for (;;) {
    const bytes = random(Math.ceil(bits / 8));
    if (bits % 8) bytes[0] &= 0xff >> (8 - (bits % 8));
    const k = big(bytes);
    if (k > 0n && k < curve.n) return k;
  }
}

const toBytes = (point: Point) => point.toBytes(false);
const fromBytes = (curve: PaceCurve, bytes: Bytes): Point => {
  const point = curve.Point.fromBytes(bytes);
  point.assertValidity();
  if (point.is0()) throw new ChipError('The chip sent the point at infinity');
  return point;
};
const xOf = (curve: PaceCurve, point: Point) => {
  const x = point.toAffine().x.toString(16).padStart(curve.size * 2, '0');
  return Uint8Array.from(x.match(/../g)!, (h) => parseInt(h, 16));
};

/** The password key K_pi from the photo page: KDF(SHA-1(document number, birth date, expiry date), 3). */
export const passwordKey = (mrzInformation: string, keyLength: 16 | 24 | 32) => deriveAesKey(sha1(ascii(mrzInformation)), 3, keyLength);

/** Decrypts the chip's nonce: AES in CBC mode with a zero IV under the password key. */
export const decryptNonce = (kPi: Bytes, z: Bytes) => decryptAes(kPi, new Uint8Array(16), z);

/** The generic mapping: G' = s * G + H, where H is the anonymous Diffie-Hellman of the two mapping keys. */
export function mapGenerator(curve: PaceCurve, s: Bytes, privateMap: bigint, otherMap: Bytes) {
  const h = fromBytes(curve, otherMap).multiply(privateMap);
  const nonce = big(s) % curve.n;
  if (nonce === 0n) throw new ChipError('The PACE nonce is zero');
  const mapped = curve.G.multiply(nonce).add(h);
  if (mapped.is0()) throw new ChipError('The mapped generator is the point at infinity');
  return { h, mapped };
}

/** The public key for a private key on a generator. */
export const publicKey = (generator: Point, k: bigint) => toBytes(generator.multiply(k));

/** The shared secret: the x coordinate of k times the other side's point. */
export const sharedSecret = (curve: PaceCurve, k: bigint, other: Bytes) => xOf(curve, fromBytes(curve, other).multiply(k));

/** The authentication token: CMAC over the other side's ephemeral public key as a public key data object (7F49). */
export function authToken(ksMac: Bytes, protocol: string, otherPublic: Bytes): Bytes {
  const oidBytes = fromBinary(forge.asn1.oidToDer(protocol).getBytes());
  const body = concat(tlv(0x06, oidBytes), tlv(0x86, otherPublic));
  return cmac8(ksMac, concat(Uint8Array.of(0x7f, 0x49), berLength(body.length), body));
}

/** MSE:Set AT, which tells the chip which protocol and which password (01, the MRZ) the reader will use. */
export function setAuthenticationTemplate(info: PaceInfo, withParameterId: boolean): Bytes {
  const oidBytes = fromBinary(forge.asn1.oidToDer(info.protocol).getBytes());
  const data = concat(tlv(0x80, oidBytes), Uint8Array.of(0x83, 0x01, 0x01), withParameterId && info.parameterId !== null ? Uint8Array.of(0x84, 0x01, info.parameterId) : new Uint8Array(0));
  return concat(Uint8Array.of(0x00, 0x22, 0xc1, 0xa4, data.length), data);
}

/** One General Authenticate step. Every step but the last is chained (CLA 10). Returns the object in the reply. */
async function generalAuthenticate(send: Transceive, tag: number, value: Bytes, last: boolean, doing: string): Promise<Bytes> {
  const data = tlv(0x7c, value.length ? tlv(tag, value) : new Uint8Array(0));
  const response = await send(concat(Uint8Array.of(last ? 0x00 : 0x10, 0x86, 0x00, 0x00, data.length), data, Uint8Array.of(0x00)));
  const status = statusOf(response);
  if (status !== 0x9000) {
    const wrongKey = (status & 0xfff0) === 0x63c0 || status === 0x6300;
    throw new ChipError(wrongKey ? 'The chip refused the key. The document number, birth date or expiry date is wrong.' : `${doing}: the chip answered ${hex(Uint8Array.of(status >> 8, status & 0xff))}`, status);
  }
  const body = response.subarray(0, response.length - 2);
  if (body[0] !== 0x7c) throw new ChipError(`${doing}: the chip’s answer is not dynamic authentication data`);
  const outer = readLength(body, 1);
  const inner = readLength(body, outer.start + 1);
  if (body[outer.start] !== (tag === 0x80 ? 0x80 : tag + 1)) throw new ChipError(`${doing}: the chip answered with the wrong object`);
  return body.subarray(inner.start, inner.start + inner.length);
}

export type PaceSession = Session & { protocol: string; parameterId: number };

/**
 * Runs PACE with the key from the photo page. The chip must not have the passport application selected yet: PACE
 * runs at the top of the card, and the reader selects the application afterwards, over secure messaging.
 */
export async function pace(send: Transceive, info: PaceInfo, mrzInformation: string, random: (n: number) => Bytes, withParameterId = false): Promise<PaceSession> {
  const protocol = PACE_PROTOCOLS[info.protocol];
  if (!protocol || info.parameterId === null) throw new ChipError('This PACE protocol is not supported');
  const curve = paceCurve(info.parameterId);
  const mse = await send(setAuthenticationTemplate(info, withParameterId));
  if (statusOf(mse) !== 0x9000) throw new ChipError(`Starting PACE: the chip answered ${hex(mse.subarray(mse.length - 2))}`, statusOf(mse));

  const z = await generalAuthenticate(send, 0x80, new Uint8Array(0), false, 'Asking for the PACE nonce');
  const s = decryptNonce(passwordKey(mrzInformation, protocol.keyLength), z);

  const mapKey = privateKey(curve, random);
  const chipMap = await generalAuthenticate(send, 0x81, publicKey(curve.G, mapKey), false, 'Mapping the nonce');
  const { mapped } = mapGenerator(curve, s, mapKey, chipMap);

  const key = privateKey(curve, random);
  const mine = publicKey(mapped, key);
  const chipPublic = await generalAuthenticate(send, 0x83, mine, false, 'Agreeing a key');
  if (same(chipPublic, mine)) throw new ChipError('The chip echoed the reader’s key');
  const secret = sharedSecret(curve, key, chipPublic);
  const ksEnc = deriveAesKey(secret, 1, protocol.keyLength);
  const ksMac = deriveAesKey(secret, 2, protocol.keyLength);

  const chipToken = await generalAuthenticate(send, 0x85, authToken(ksMac, info.protocol, chipPublic), true, 'Proving the key');
  if (!same(chipToken, authToken(ksMac, info.protocol, mine))) throw new ChipError('The chip’s PACE token is wrong');
  return { ksEnc, ksMac, ssc: new Uint8Array(16), aes: true, protocol: info.protocol, parameterId: info.parameterId };
}
