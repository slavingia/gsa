// Active Authentication (ICAO Doc 9303, Part 11, section 6.1). The chip holds a private key it never gives up,
// and publishes the public half in data group 15, which the issuing country signed. The reader sends eight random
// bytes and the chip signs them. A copy of the chip's files cannot.

import { concat, fromBinary, readLength, same, toBinary, type Bytes } from './bytes';
import { big, verifyEcdsa } from './ec';
import type { SecurityInfos } from './secinfo';
import { exchange, type Session, type Transceive } from './session';
import { bin, curveOf, digest, ECDSA_PLAIN_WITH, kids, oid, parse, SHA, type Node } from './sig';

const RSA = '1.2.840.113549.1.1.1';
const EC = '1.2.840.10045.2.1';

/** The hash a two-byte trailer names (ISO/IEC 10118-3 identifiers), or SHA-1 for the one-byte trailer BC. */
const TRAILER: Record<number, string> = { 0x33: SHA[1], 0x34: SHA[256], 0x35: SHA[512], 0x36: SHA[384], 0x38: SHA[224] };
const HASH_LENGTH: Record<string, number> = { [SHA[1]]: 20, [SHA[224]]: 28, [SHA[256]]: 32, [SHA[384]]: 48, [SHA[512]]: 64 };

/** The public key in data group 15: tag 6F around a SubjectPublicKeyInfo. */
export function activeAuthenticationKey(dg15: Bytes): Node {
  const { start, length } = readLength(dg15, 1);
  if (dg15[0] !== 0x6f) throw new Error('Data group 15 is not an Active Authentication key');
  return parse(toBinary(dg15.subarray(start, start + length)));
}

/**
 * Checks a recovered ISO/IEC 9796-2 message representative: header 6A, then the chip's own random part M1, the
 * hash of M1 followed by the reader's challenge, and a trailer naming the hash.
 */
export function checkRecovered(f: Bytes, challenge: Bytes): { ok: boolean; hash: string | null } {
  const last = f[f.length - 1];
  const t = last === 0xbc ? 1 : last === 0xcc ? 2 : 0;
  const hash = t === 1 ? SHA[1] : t === 2 ? TRAILER[f[f.length - 2]] : undefined;
  if (!hash || (f[0] & 0xc0) !== 0x40 || (f[0] & 0x0f) !== 0x0a) return { ok: false, hash: null };
  const m1 = f.subarray(1, f.length - t - HASH_LENGTH[hash]);
  const d = f.subarray(f.length - t - HASH_LENGTH[hash], f.length - t);
  return { ok: same(fromBinary(digest(hash, toBinary(concat(m1, challenge)))), d), hash };
}

function verifyRsa(spki: Node, signature: Bytes, challenge: Bytes): { ok: boolean; hash: string | null } {
  const key = kids(parse(bin(kids(spki)[1]).slice(1)));
  const n = big(fromBinary(bin(key[0])));
  const e = big(fromBinary(bin(key[1])));
  let out = 1n;
  let base = big(signature) % n;
  for (let x = e; x > 0n; x >>= 1n) {
    if (x & 1n) out = (out * base) % n;
    base = (base * base) % n;
  }
  const size = Math.ceil(n.toString(2).length / 8);
  const bytes = (v: bigint) => Uint8Array.from(v.toString(16).padStart(size * 2, '0').match(/../g)!, (h) => parseInt(h, 16));
  const direct = checkRecovered(bytes(out), challenge);
  // ISO/IEC 9796-2 lets the signer send the smaller of the result and the modulus less the result.
  return direct.ok ? direct : checkRecovered(bytes(n - out), challenge).ok ? checkRecovered(bytes(n - out), challenge) : direct;
}

const BY_ORDER: [bits: number, hash: string][] = [
  [160, SHA[1]],
  [224, SHA[224]],
  [256, SHA[256]],
  [384, SHA[384]],
  [10000, SHA[512]],
];

function verifyEc(spki: Node, signature: Bytes, challenge: Bytes, declared: string | undefined): { ok: boolean; hash: string | null } {
  const curve = curveOf(kids(kids(spki)[0])[1]);
  const point = fromBinary(bin(kids(spki)[1]).slice(1));
  const half = signature.length / 2;
  const r = big(signature.subarray(0, half));
  const s = big(signature.subarray(half));
  // The hash is named in data group 14. Without that, try the one that fits the curve first and then the others.
  const fits = BY_ORDER.find(([bits]) => curve.n.toString(2).length <= bits)![1];
  const candidates = declared ? [declared] : [fits, ...Object.values(SHA).filter((h) => h !== fits)];
  for (const hash of candidates) if (verifyEcdsa(curve, point, fromBinary(digest(hash, toBinary(challenge))), r, s)) return { ok: true, hash };
  return { ok: false, hash: null };
}

export type ActiveAuthenticationResult = { ok: boolean; scheme: 'RSA' | 'ECDSA' | 'unsupported'; hash: string | null; signature?: Bytes };

const HASH_NAME: Record<string, string> = { [SHA[1]]: 'SHA-1', [SHA[224]]: 'SHA-224', [SHA[256]]: 'SHA-256', [SHA[384]]: 'SHA-384', [SHA[512]]: 'SHA-512' };

/** Checks the chip's signature over the reader's challenge with the key from data group 15. */
export function verifyActiveAuthentication(spki: Node, signature: Bytes, challenge: Bytes, infos?: SecurityInfos): ActiveAuthenticationResult {
  const algorithm = oid(kids(kids(spki)[0])[0]);
  try {
    if (algorithm === RSA) {
      const { ok, hash } = verifyRsa(spki, signature, challenge);
      return { ok, scheme: 'RSA', hash: hash && HASH_NAME[hash] };
    }
    if (algorithm === EC) {
      const declared = infos?.activeAuthentication.map((i) => ECDSA_PLAIN_WITH[i.signatureAlgorithm]).find(Boolean);
      const { ok, hash } = verifyEc(spki, signature, challenge, declared);
      return { ok, scheme: 'ECDSA', hash: hash && HASH_NAME[hash] };
    }
  } catch {
    return { ok: false, scheme: algorithm === RSA ? 'RSA' : 'ECDSA', hash: null };
  }
  return { ok: false, scheme: 'unsupported', hash: null };
}

/** Sends INTERNAL AUTHENTICATE with a fresh challenge and checks the answer. */
export async function activeAuthenticate(send: Transceive, session: Session, dg15: Bytes, random: (n: number) => Bytes, infos?: SecurityInfos, bound?: Bytes): Promise<ActiveAuthenticationResult> {
  const spki = activeAuthenticationKey(dg15);
  if (bound && bound.length !== 8) throw new Error('An Active Authentication challenge is eight bytes');
  const challenge = bound ?? random(8);
  const rsa = oid(kids(kids(spki)[0])[0]) === RSA;
  const modulus = rsa ? bin(kids(parse(bin(kids(spki)[1]).slice(1)))[0]).length : 0;
  // A signature of 2048 bits or more does not fit a short answer once secure messaging has wrapped it.
  const signature = await exchange(send, session, Uint8Array.of(0x00, 0x88, 0x00, 0x00), challenge, modulus > 0xe0 ? 0x0200 : 0, 'Active Authentication');
  const result = verifyActiveAuthentication(spki, signature, challenge, infos);
  return bound ? { ...result, signature } : result;
}

