// HPKE (RFC 9180), base mode, single shot, with the one suite ISO 18013-7 Annex C uses:
// DHKEM(P-256, HKDF-SHA256), HKDF-SHA256, AES-128-GCM.
import { gcm } from '@noble/ciphers/aes.js';
import { expand, extract } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';

import { utf8 } from './b64';
import { ecdh, newKeyPair, randomBytes, type KeyPair } from './keys';

const i2osp = (n: number, length: number) => Uint8Array.from({ length }, (_, i) => (n >> (8 * (length - 1 - i))) & 0xff);

function join(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

const KEM = join(utf8('KEM'), i2osp(0x0010, 2));
const SUITE = join(utf8('HPKE'), i2osp(0x0010, 2), i2osp(0x0001, 2), i2osp(0x0001, 2));
const V1 = utf8('HPKE-v1');

const labeledExtract = (suite: Uint8Array, salt: Uint8Array, label: string, ikm: Uint8Array) => extract(sha256, join(V1, suite, utf8(label), ikm), salt);
const labeledExpand = (suite: Uint8Array, prk: Uint8Array, label: string, info: Uint8Array, length: number) => expand(sha256, prk, join(i2osp(length, 2), V1, suite, utf8(label), info), length);

function sharedSecret(dh: Uint8Array, enc: Uint8Array, recipient: Uint8Array) {
  const prk = labeledExtract(KEM, new Uint8Array(), 'eae_prk', dh);
  return labeledExpand(KEM, prk, 'shared_secret', join(enc, recipient), 32);
}

function keySchedule(shared: Uint8Array, info: Uint8Array) {
  const empty = new Uint8Array();
  const context = join(new Uint8Array([0]), labeledExtract(SUITE, empty, 'psk_id_hash', empty), labeledExtract(SUITE, empty, 'info_hash', info));
  const secret = labeledExtract(SUITE, shared, 'secret', empty);
  return { key: labeledExpand(SUITE, secret, 'key', context, 16), nonce: labeledExpand(SUITE, secret, 'base_nonce', context, 12) };
}

/** Encrypts to the recipient's public key, as a wallet does. `ephemeral` is only for tests that replay a vector. */
export function hpkeSeal(recipient: Uint8Array, info: Uint8Array, aad: Uint8Array, plaintext: Uint8Array, ephemeral: KeyPair = newKeyPair(randomBytes)) {
  const enc = ephemeral.publicKey;
  const { key, nonce } = keySchedule(sharedSecret(ecdh(ephemeral.secret, recipient), enc, recipient), info);
  return { enc, cipherText: gcm(key, nonce, aad).encrypt(plaintext) };
}

/** Decrypts with the recipient's key pair, as the page does. Throws if anything was changed. */
export function hpkeOpen(recipient: KeyPair, enc: Uint8Array, info: Uint8Array, aad: Uint8Array, cipherText: Uint8Array): Uint8Array {
  const { key, nonce } = keySchedule(sharedSecret(ecdh(recipient.secret, enc), enc, recipient.publicKey), info);
  return gcm(key, nonce, aad).decrypt(cipherText);
}
