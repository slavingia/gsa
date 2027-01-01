import { sha256 } from '@noble/hashes/sha2.js';

import { b64u, unb64u, type Envelope } from '../../notify/envelope';
import { utf8 } from '../wire';
import type { Rsa, Sent, Started } from './client';

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
const big = (bytes: Uint8Array) => BigInt(`0x${hex(bytes) || '0'}`);

/** The start of every SHA-256 signature block: what PKCS #1 v1.5 puts between the padding and the hash. */
const SHA256 = '3031300d060960864801650304020105000420';

/**
 * RS256, the way Login.gov signs. Hermes has no Web Crypto, and the block a good signature opens to is known in full
 * beforehand, so this compares the whole of it and has nothing to parse.
 */
export function rs256(text: string, signature: Uint8Array, key: Rsa): boolean {
  const modulus = unb64u(key.n);
  const size = modulus.length;
  const n = big(modulus);
  let base = big(signature);
  if (size < 256 || signature.length !== size || base >= n) return false;
  let out = 1n;
  for (let e = big(unb64u(key.e)); e > 0n; e >>= 1n) {
    if (e & 1n) out = (out * base) % n;
    base = (base * base) % n;
  }
  const end = `00${SHA256}${hex(sha256(utf8(text)))}`;
  return out.toString(16).padStart(size * 2, '0') === `0001${end.padStart(size * 2 - 4, 'f')}`;
}

/** How Login.gov's statement names an envelope: the hash of its parts, as they were sent. */
export const nameOf = ({ epk, salt, iv, ct, sig }: Envelope) => b64u(sha256(utf8([epk, salt, iv, ct, sig].join('\n'))));

const json = (part: string): Record<string, unknown> => JSON.parse(new TextDecoder().decode(unb64u(part)));

/**
 * Whether the receipt is Login.gov's word that it has exactly what this phone sealed, for this agency, this form and this
 * person. It doesn't say the agency has it.
 */
export function proves(sent: Sent, { origin, started, device, envelopes, keys }: { origin: string; started: Started; device: string; envelopes: Record<string, Envelope>; keys: Rsa[] }): boolean {
  try {
    const [head, claims, signature, more] = sent.statement.split('.');
    if (more !== undefined) return false;
    const { alg, typ, kid } = json(head);
    const key = keys.find((k) => k.kid === kid);
    if (alg !== 'RS256' || typ !== 'form-statement+jwt' || !key || !rs256(`${head}.${claims}`, unb64u(signature), key)) return false;
    const said = json(claims);
    const form = said.form as Record<string, unknown>;
    const named = said.envelopes as Record<string, unknown>;
    return `${said.iss}`.replace(/\/$/, '') === origin && said.aud === started.issuer && said.sub === started.subject && said.submission === started.id && said.device === device
      && form.id === started.form.id && form.version === started.form.version && form.digest === started.form.digest
      && Object.keys(named).length === Object.keys(envelopes).length && Object.entries(envelopes).every(([kid, envelope]) => named[kid] === nameOf(envelope));
  } catch {
    return false;
  }
}
