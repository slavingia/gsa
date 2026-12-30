import { gcm } from '@noble/ciphers/aes.js';
import { p256 } from '@noble/curves/nist.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { concatBytes as concat } from '@noble/hashes/utils.js';

export type Jwk = { kty: string; crv: string; x: string; y: string; d?: string };
export type Envelope = { v: 1; epk: string; salt: string; iv: string; ct: string; sig: string };
export type Context =
  | { agency: string; recipient: string; category: string; template: string; device: string; reply?: undefined }
  | { agency: string; recipient: string; reply: string; device: string; category?: undefined; template?: undefined };


const text = new TextEncoder();

export const b64u = (bytes: ArrayBuffer | Uint8Array) => {
  const all = new Uint8Array(bytes);
  let out = '';
  for (let i = 0; i < all.length; i += 0x8000) out += String.fromCharCode(...all.subarray(i, i + 0x8000));
  return btoa(out).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
export const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** What an envelope is bound to. A reply from a phone has its own label, so it can never be passed off as a notice. */
/**
 * What a person signs when an agency asks for a signature: the label, who asked, the notice, the statement in the words
 * they read, the SHA-256 of each document sent with it, and when. One line each, so nothing can be moved between them.
 */
export function statementOf({ agency, recipient, notice, statement, documents, signedAt }: { agency: string; recipient: string; notice: string; statement: string; documents: string[]; signedAt: string }) {
  return ['login-notify/signature/1', agency, recipient, notice, statement.replace(/\s+/g, ' ').trim(), ...documents, signedAt].join('\n');
}

export function contextOf({ agency, recipient, category, template, device, reply }: Context) {
  return reply ? ['login-notify/reply/1', agency, recipient, reply, device].join('\n') : ['login-notify/1', agency, recipient, category, template, device].join('\n');
}

function signed(context: string, e: Omit<Envelope, 'sig'>) {
  return text.encode([context, e.epk, e.salt, e.iv, e.ct].join('\n'));
}

const key = (secret: Uint8Array, salt: Uint8Array, context: string) => hkdf(sha256, secret, salt, text.encode(context), 32);
const point = (jwk: Jwk) => {
  const { x, y } = publicJwk(jwk);
  return concat(new Uint8Array([4]), unb64u(x), unb64u(y));
};
const jwkOf = (uncompressed: Uint8Array): Jwk => ({ kty: 'EC', crv: 'P-256', x: b64u(uncompressed.slice(1, 33)), y: b64u(uncompressed.slice(33, 65)) });
/** The x coordinate of the shared point, which is what Web Crypto's deriveBits gives for ECDH. */
const shared = (secret: Uint8Array, publicPoint: Uint8Array) => p256.getSharedSecret(secret, publicPoint, true).slice(1);

export function publicJwk({ kty, crv, x, y }: Jwk): Jwk {
  if (kty !== 'EC' || crv !== 'P-256' || typeof x !== 'string' || typeof y !== 'string' || unb64u(x).length !== 32 || unb64u(y).length !== 32) throw new Error('Not a P-256 public key');
  return { kty, crv, x, y };
}

/**
 * This phone's key for the notices sealed to it. Hermes has no Web Crypto, so the key is @noble's and lives in this
 * process's memory only: it is made again, and the phone enrols again, each time the app starts.
 */
export async function makeDeviceKey() {
  const privateKey = p256.utils.randomSecretKey();
  return { privateKey, jwk: jwkOf(p256.getPublicKey(privateKey, false)) };
}

/** This phone's key for signing its replies, held the same way. */
export async function makeDeviceSigner() {
  const privateKey = p256.utils.randomSecretKey();
  return { privateKey, jwk: jwkOf(p256.getPublicKey(privateKey, false)) };
}

export async function makeSigningKey() {
  const secret = p256.utils.randomSecretKey();
  const jwk = jwkOf(p256.getPublicKey(secret, false));
  return { privateJwk: { ...jwk, d: b64u(secret) }, jwk };
}

/** Seals `body` to one P-256 key and signs it, in the format `notify/envelope.mjs` reads and writes. */
export async function seal({ body, context, deviceJwk, signingJwk, signingKey }: { body: unknown; context: Context; deviceJwk: Jwk; signingJwk?: Jwk; signingKey?: Uint8Array }): Promise<Envelope> {
  const about = contextOf(context);
  const once = p256.utils.randomSecretKey();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = gcm(key(shared(once, point(deviceJwk)), salt, about), iv, text.encode(about)).encrypt(text.encode(JSON.stringify(body)));
  const envelope = { v: 1 as const, epk: b64u(p256.getPublicKey(once, false)), salt: b64u(salt), iv: b64u(iv), ct: b64u(ct) };
  const signer = signingKey ?? unb64u(signingJwk!.d!);
  return { ...envelope, sig: b64u(p256.sign(signed(about, envelope), signer)) };
}

export async function open({ envelope, context, privateKey, agencyJwk }: { envelope: Envelope; context: Context; privateKey: Uint8Array; agencyJwk: Jwk }): Promise<unknown> {
  const about = contextOf(context);
  if (envelope?.v !== 1) throw new Error('Unknown envelope version');
  let good = false;
  try {
    good = p256.verify(unb64u(envelope.sig), signed(about, envelope), point(agencyJwk), { lowS: false });
  } catch {
    good = false;
  }
  if (!good) throw new Error('The sender’s signature does not match');
  const plain = gcm(key(shared(privateKey, unb64u(envelope.epk)), unb64u(envelope.salt), about), unb64u(envelope.iv), text.encode(about)).decrypt(unb64u(envelope.ct));
  return JSON.parse(new TextDecoder().decode(plain));
}

export function allowedLink(url: string, domains: string[]) {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return false;
  return domains.some((d) => parsed.hostname === d || parsed.hostname.endsWith(`.${d}`));
}
