// The reader's ephemeral P-256 key pair, made in the page for one request and dropped with it.
import { p256 } from '@noble/curves/nist.js';
import forge from 'node-forge';

import { b64u, unb64u } from './b64';

export type KeyPair = { secret: Uint8Array; publicKey: Uint8Array /* uncompressed, 65 bytes */ };

/** Random bytes from forge, which seeds itself the same way in a browser and in React Native. */
export function randomBytes(n: number): Uint8Array {
  return Uint8Array.from(forge.random.getBytesSync(n), (c) => c.charCodeAt(0) & 0xff);
}

export function newKeyPair(random: (n: number) => Uint8Array = randomBytes): KeyPair {
  for (;;) {
    const secret = random(32);
    if (p256.utils.isValidSecretKey(secret)) return { secret, publicKey: p256.getPublicKey(secret, false) };
  }
}

/** The x coordinate of the shared point: the ECDH secret that HPKE and JWE both use. */
export const ecdh = (secret: Uint8Array, publicKey: Uint8Array) => p256.getSharedSecret(secret, publicKey, false).slice(1, 33);

/** COSE_Key (RFC 9052) for an EC2 P-256 public key, as ISO 18013-7 Annex C puts it in EncryptionInfo. */
export const coseKey = (publicKey: Uint8Array) =>
  new Map<number, unknown>([
    [1, 2],
    [-1, 1],
    [-2, publicKey.slice(1, 33)],
    [-3, publicKey.slice(33, 65)],
  ]);

export function fromCoseKey(key: unknown): Uint8Array {
  if (!(key instanceof Map) || key.get(1) !== 2 || key.get(-1) !== 1) throw new Error('Expected a P-256 COSE key');
  const out = new Uint8Array(65);
  out[0] = 4;
  out.set(key.get(-2), 1);
  out.set(key.get(-3), 33);
  return out;
}

export type Jwk = { kty: 'EC'; crv: 'P-256'; x: string; y: string; kid?: string; use?: string; alg?: string; d?: string };

export const toJwk = (publicKey: Uint8Array): Jwk => ({ kty: 'EC', crv: 'P-256', x: b64u(publicKey.slice(1, 33)), y: b64u(publicKey.slice(33, 65)) });

export function fromJwk(jwk: { kty?: string; crv?: string; x?: string; y?: string }): Uint8Array {
  if (jwk.kty !== 'EC' || jwk.crv !== 'P-256' || !jwk.x || !jwk.y) throw new Error('Expected a P-256 JWK');
  const out = new Uint8Array(65);
  out[0] = 4;
  out.set(unb64u(jwk.x), 1);
  out.set(unb64u(jwk.y), 33);
  return out;
}
