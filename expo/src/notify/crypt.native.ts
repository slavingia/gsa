import { requireOptionalNativeModule } from 'expo';

import type { Crypt, Holder, Jwk } from './crypt.types';

type Native = {
  mailSupported?: boolean;
  mailMake(): Promise<{ box: string; pen: string }>;
  mailForget(): Promise<void>;
  mailLoad(): Promise<string | null>;
  mailSave(value: string | null): Promise<void>;
  mailAgree(scalar: string | null, peer: string): Promise<string>;
  mailOnce(peer: string, scalar: string | null): Promise<{ epk: string; secret: string }>;
  mailSign(scalar: string | null, data: string): Promise<string>;
  mailVerify(point: string, signature: string, data: string): Promise<boolean>;
  mailDerive(secret: string, salt: string, info: string): Promise<string>;
  mailLock(key: string, iv: string, aad: string | null, plain: string): Promise<string>;
  mailUnlock(key: string, iv: string, aad: string | null, sealed: string): Promise<string>;
  mailDigest(data: string): Promise<string>;
  mailRandom(length: number): string;
};

const found = requireOptionalNativeModule<Native>('LoginDevice');
const native = found?.mailSupported ? found : null;

const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function b64(bytes: Uint8Array) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += ABC[n >> 18] + ABC[(n >> 12) & 63] + (i + 1 < bytes.length ? ABC[(n >> 6) & 63] : '=') + (i + 2 < bytes.length ? ABC[n & 63] : '=');
  }
  return out;
}

function un64(value: string) {
  const clean = value.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let at = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const n = (ABC.indexOf(clean[i]) << 18) | (ABC.indexOf(clean[i + 1]) << 12) | ((i + 2 < clean.length ? ABC.indexOf(clean[i + 2]) : 0) << 6) | (i + 3 < clean.length ? ABC.indexOf(clean[i + 3]) : 0);
    if (at < out.length) out[at++] = n >> 16;
    if (at < out.length) out[at++] = (n >> 8) & 255;
    if (at < out.length) out[at++] = n & 255;
  }
  return out;
}

const url = (bytes: Uint8Array) => b64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const point = ({ x, y }: Jwk) => b64(Uint8Array.from([4, ...un64(x), ...un64(y)]));
const jwk = (raw: string): Jwk => {
  const bytes = un64(raw);
  return { kty: 'EC', crv: 'P-256', x: url(bytes.slice(1, 33)), y: url(bytes.slice(33, 65)) };
};
const scalar = (holder: Holder) => (holder === 'kept' ? null : b64(un64(holder.d ?? '')));

function need() {
  if (!native) throw new Error('This build has no cryptography for messages');
  return native;
}

export const crypt: Crypt = {
  native: true,
  random: (length) => un64(need().mailRandom(length)),
  sha256: async (data) => un64(await need().mailDigest(b64(data))),
  pair: async () => {
    throw new Error('Keys are made in the keychain on this build');
  },
  agree: async (holder, peer) => un64(await need().mailAgree(scalar(holder as Holder), point(peer))),
  async once(peer, fixed) {
    const made = await need().mailOnce(point(peer), fixed ? scalar(fixed) : null);
    return { epk: jwk(made.epk), secret: un64(made.secret) };
  },
  sign: async (holder, data) => un64(await need().mailSign(scalar(holder), b64(data))),
  verify: (key, signature, data) => need().mailVerify(point(key), b64(signature), b64(data)),
  derive: async (secret, salt, info) => un64(await need().mailDerive(b64(secret), b64(salt), b64(info))),
  lock: async (key, iv, aad, plain) => un64(await need().mailLock(b64(key), b64(iv), aad ? b64(aad) : null, b64(plain))),
  unlock: async (key, iv, aad, sealed) => un64(await need().mailUnlock(b64(key), b64(iv), aad ? b64(aad) : null, b64(sealed))),
  kept: native
    ? {
        async make() {
          const made = await native.mailMake();
          return { box: jwk(made.box), pen: jwk(made.pen) };
        },
        forget: () => native.mailForget(),
        load: () => native.mailLoad(),
        save: (value) => native.mailSave(value),
      }
    : null,
};
