import type { Crypt, Holder, Jwk } from './crypt.types';

const EC = { name: 'ECDH', namedCurve: 'P-256' } as const;
const DSA = { name: 'ECDSA', namedCurve: 'P-256' } as const;
const open = ({ kty, crv, x, y }: Jwk) => ({ kty, crv, x, y });

async function pair(kind: 'box' | 'pen') {
  const made = await crypto.subtle.generateKey(kind === 'box' ? EC : DSA, true, kind === 'box' ? ['deriveBits'] : ['sign', 'verify']);
  return { privateJwk: (await crypto.subtle.exportKey('jwk', made.privateKey)) as Jwk, jwk: open((await crypto.subtle.exportKey('jwk', made.publicKey)) as Jwk) };
}

async function agree(holder: Holder | CryptoKey, peer: Jwk) {
  if (holder === 'kept') throw new Error('This build keeps no key');
  const mine = 'kty' in holder ? await crypto.subtle.importKey('jwk', { ...holder, key_ops: ['deriveBits'] }, EC, false, ['deriveBits']) : holder;
  const theirs = await crypto.subtle.importKey('jwk', open(peer), EC, false, []);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: theirs }, mine, 256));
}

export const crypt: Crypt = {
  native: false,
  random: (length) => crypto.getRandomValues(new Uint8Array(length)),
  sha256: async (data) => new Uint8Array(await crypto.subtle.digest('SHA-256', data)),
  pair,
  agree,
  async once(peer, fixed) {
    const mine = fixed ?? (await pair('box')).privateJwk;
    return { epk: open(mine), secret: await agree(mine, peer) };
  },
  async sign(holder, data) {
    if (holder === 'kept') throw new Error('This build keeps no key');
    const signer = await crypto.subtle.importKey('jwk', { ...holder, key_ops: ['sign'] }, DSA, false, ['sign']);
    return new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, signer, data));
  },
  async verify(jwk, signature, data) {
    const verifier = await crypto.subtle.importKey('jwk', open(jwk), DSA, false, ['verify']);
    return crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, verifier, signature, data);
  },
  async derive(secret, salt, info) {
    const material = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
    return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, material, 256));
  },
  async lock(key, iv, aad, plain) {
    const held = await crypto.subtle.importKey('raw', key, 'AES-GCM', false, ['encrypt']);
    return new Uint8Array(await crypto.subtle.encrypt(aad ? { name: 'AES-GCM', iv, additionalData: aad } : { name: 'AES-GCM', iv }, held, plain));
  },
  async unlock(key, iv, aad, sealed) {
    const held = await crypto.subtle.importKey('raw', key, 'AES-GCM', false, ['decrypt']);
    return new Uint8Array(await crypto.subtle.decrypt(aad ? { name: 'AES-GCM', iv, additionalData: aad } : { name: 'AES-GCM', iv }, held, sealed));
  },
  kept: null,
};
