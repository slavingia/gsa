// JWE compact serialization with ECDH-ES direct key agreement (RFC 7516, RFC 7518 4.6) and AES-GCM, the encrypted
// response OpenID4VP asks for with response_mode dc_api.jwt.
import { gcm } from '@noble/ciphers/aes.js';
import { sha256 } from '@noble/hashes/sha2.js';

import { b64u, fromUtf8, unb64u, utf8 } from './b64';
import { ecdh, fromJwk, newKeyPair, randomBytes, toJwk, type KeyPair } from './keys';

const BITS: Record<string, number> = { A128GCM: 128, A256GCM: 256 };

const u32 = (n: number) => new Uint8Array([(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff]);
const lengthPrefixed = (b: Uint8Array) => {
  const out = new Uint8Array(4 + b.length);
  out.set(u32(b.length));
  out.set(b, 4);
  return out;
};

/** The Concat KDF of NIST SP 800-56A as RFC 7518 4.6.2 uses it. One round covers 128 or 256 bits. */
function concatKdf(z: Uint8Array, enc: string, apu: Uint8Array, apv: Uint8Array): Uint8Array {
  const bits = BITS[enc];
  const parts = [u32(1), z, lengthPrefixed(utf8(enc)), lengthPrefixed(apu), lengthPrefixed(apv), u32(bits)];
  const input = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    input.set(p, at);
    at += p.length;
  }
  return sha256(input).slice(0, bits / 8);
}

export type JweHeader = { alg: string; enc: string; kid?: string; epk: { kty: string; crv: string; x: string; y: string }; apu?: string; apv?: string };

/** Encrypts a JSON payload to a P-256 key, as a wallet does. */
export function jweEncrypt(recipient: Uint8Array, payload: unknown, options: { kid?: string; enc?: string; ephemeral?: KeyPair; iv?: Uint8Array } = {}): string {
  const enc = options.enc ?? 'A128GCM';
  if (!BITS[enc]) throw new Error(`Unsupported enc ${enc}`);
  const ephemeral = options.ephemeral ?? newKeyPair(randomBytes);
  const header: JweHeader = { alg: 'ECDH-ES', enc, ...(options.kid ? { kid: options.kid } : {}), epk: toJwk(ephemeral.publicKey) };
  const protectedHeader = b64u(utf8(JSON.stringify(header)));
  const key = concatKdf(ecdh(ephemeral.secret, recipient), enc, new Uint8Array(), new Uint8Array());
  const iv = options.iv ?? randomBytes(12);
  const sealed = gcm(key, iv, utf8(protectedHeader)).encrypt(utf8(JSON.stringify(payload)));
  return [protectedHeader, '', b64u(iv), b64u(sealed.slice(0, -16)), b64u(sealed.slice(-16))].join('.');
}

/** Decrypts a compact JWE with the page's key pair and parses its JSON payload. Throws if anything was changed. */
export function jweDecrypt(recipient: KeyPair, compact: string): { header: JweHeader; payload: unknown } {
  const parts = compact.replace(/\s+/g, '').split('.');
  if (parts.length !== 5) throw new Error('Not a compact JWE');
  const [protectedHeader, encryptedKey, iv, cipherText, tag] = parts;
  const header = JSON.parse(fromUtf8(unb64u(protectedHeader))) as JweHeader;
  if (header.alg !== 'ECDH-ES' || encryptedKey !== '') throw new Error(`Unsupported alg ${header.alg}`);
  if (!BITS[header.enc]) throw new Error(`Unsupported enc ${header.enc}`);
  const z = ecdh(recipient.secret, fromJwk(header.epk));
  const key = concatKdf(z, header.enc, header.apu ? unb64u(header.apu) : new Uint8Array(), header.apv ? unb64u(header.apv) : new Uint8Array());
  const sealed = new Uint8Array([...unb64u(cipherText), ...unb64u(tag)]);
  const plain = gcm(key, unb64u(iv), utf8(protectedHeader)).decrypt(sealed);
  return { header, payload: JSON.parse(fromUtf8(plain)) };
}
