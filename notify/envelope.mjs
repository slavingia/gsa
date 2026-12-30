const subtle = globalThis.crypto.subtle;
const text = new TextEncoder();

export const b64u = (bytes) => {
  const all = new Uint8Array(bytes);
  let out = '';
  for (let i = 0; i < all.length; i += 0x8000) out += String.fromCharCode(...all.subarray(i, i + 0x8000));
  return btoa(out).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
export const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export const CATEGORIES = ['security', 'action_required', 'status', 'general'];

/** What an envelope is bound to. A reply from a phone has its own label, so it can never be passed off as a notice. */
/**
 * What a person signs when an agency asks for a signature: the label, who asked, the notice, the statement in the words
 * they read, the SHA-256 of each document sent with it, and when. One line each, so nothing can be moved between them.
 */
export function statementOf({ agency, recipient, notice, statement, documents, signedAt }) {
  return ['login-notify/signature/1', agency, recipient, notice, statement.replace(/\s+/g, ' ').trim(), ...documents, signedAt].join('\n');
}

export function contextOf({ agency, recipient, category, template, device, reply }) {
  return reply ? ['login-notify/reply/1', agency, recipient, reply, device].join('\n') : ['login-notify/1', agency, recipient, category, template, device].join('\n');
}

function signed(context, e) {
  return text.encode([context, e.epk, e.salt, e.iv, e.ct].join('\n'));
}

async function contentKey(secret, salt, context, usage) {
  const material = await subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info: text.encode(context) }, material, { name: 'AES-GCM', length: 256 }, false, [usage]);
}

export async function makeDeviceKey(extractable = false) {
  const pair = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, extractable, ['deriveBits']);
  return { privateKey: pair.privateKey, jwk: publicJwk(await subtle.exportKey('jwk', pair.publicKey)) };
}

/** A phone's signing key for its replies. The private half cannot leave the phone. */
export async function makeDeviceSigner() {
  const pair = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
  return { privateKey: pair.privateKey, jwk: publicJwk(await subtle.exportKey('jwk', pair.publicKey)) };
}

/** An agency's key for replies sealed to it. Only the agency holds the private half. */
export async function makeReplyKey() {
  const pair = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  return { privateJwk: await subtle.exportKey('jwk', pair.privateKey), jwk: publicJwk(await subtle.exportKey('jwk', pair.publicKey)) };
}

export async function makeSigningKey() {
  const pair = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  return { privateJwk: await subtle.exportKey('jwk', pair.privateKey), jwk: publicJwk(await subtle.exportKey('jwk', pair.publicKey)) };
}

export function publicJwk({ kty, crv, x, y }) {
  if (kty !== 'EC' || crv !== 'P-256' || typeof x !== 'string' || typeof y !== 'string' || unb64u(x).length !== 32 || unb64u(y).length !== 32) throw new Error('Not a P-256 public key');
  return { kty, crv, x, y };
}

/**
 * Seals `body` to one P-256 key (a phone's, or an agency's for a reply) and signs it. `signingJwk` is a private JWK;
 * `signingKey` is a CryptoKey that may be non-extractable, as a phone's is.
 */
export async function seal({ body, context, deviceJwk, signingJwk, signingKey }) {
  const about = contextOf(context);
  const device = await subtle.importKey('jwk', publicJwk(deviceJwk), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const once = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const secret = await subtle.deriveBits({ name: 'ECDH', public: device }, once.privateKey, 256);
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const key = await contentKey(secret, salt, about, 'encrypt');
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: text.encode(about) }, key, text.encode(JSON.stringify(body)));
  const envelope = { v: 1, epk: b64u(await subtle.exportKey('raw', once.publicKey)), salt: b64u(salt), iv: b64u(iv), ct: b64u(ct) };
  const signer = signingKey ?? (await subtle.importKey('jwk', signingJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']));
  envelope.sig = b64u(await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, signer, signed(about, envelope)));
  return envelope;
}

/** Opens an envelope with the recipient's ECDH key (a CryptoKey, or a private JWK) after checking the sender's signature. */
export async function open({ envelope, context, privateKey, privateJwk, agencyJwk }) {
  if (!privateKey) privateKey = await subtle.importKey('jwk', privateJwk, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
  const about = contextOf(context);
  if (envelope?.v !== 1) throw new Error('Unknown envelope version');
  const verifier = await subtle.importKey('jwk', publicJwk(agencyJwk), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  if (!(await subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, verifier, unb64u(envelope.sig), signed(about, envelope)))) throw new Error('The sender’s signature does not match');
  const once = await subtle.importKey('raw', unb64u(envelope.epk), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const secret = await subtle.deriveBits({ name: 'ECDH', public: once }, privateKey, 256);
  const key = await contentKey(secret, unb64u(envelope.salt), about, 'decrypt');
  const plain = await subtle.decrypt({ name: 'AES-GCM', iv: unb64u(envelope.iv), additionalData: text.encode(about) }, key, unb64u(envelope.ct));
  return JSON.parse(new TextDecoder().decode(plain));
}

export function allowedLink(url, domains) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return false;
  return domains.some((d) => parsed.hostname === d || parsed.hostname.endsWith(`.${d}`));
}
