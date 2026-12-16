const subtle = globalThis.crypto.subtle;
const text = new TextEncoder();

export const b64u = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export const CATEGORIES = ['security', 'action_required', 'status', 'general'];

export function contextOf({ agency, recipient, category, template, device, thread }) {
  return ['login-notify/1', agency, recipient, category, template, device, ...(thread ? [thread] : [])].join('\n');
}

export const replyContext = ({ agency, recipient, device, thread }) => ({ agency, recipient, category: 'reply', template: 'reply', device, thread });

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

export async function makeSigningKey() {
  const pair = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  return { privateJwk: await subtle.exportKey('jwk', pair.privateKey), jwk: publicJwk(await subtle.exportKey('jwk', pair.publicKey)) };
}

export async function makeBoxKey() {
  const pair = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  return { privateJwk: await subtle.exportKey('jwk', pair.privateKey), jwk: publicJwk(await subtle.exportKey('jwk', pair.publicKey)) };
}

export function importBoxKey(privateJwk) {
  return subtle.importKey('jwk', { ...privateJwk, key_ops: ['deriveBits'] }, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
}

export async function signedBy({ envelope, context, signerJwk }) {
  const verifier = await subtle.importKey('jwk', publicJwk(signerJwk), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  return subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, verifier, unb64u(envelope.sig), signed(contextOf(context), envelope));
}

export function publicJwk({ kty, crv, x, y }) {
  if (kty !== 'EC' || crv !== 'P-256' || typeof x !== 'string' || typeof y !== 'string' || unb64u(x).length !== 32 || unb64u(y).length !== 32) throw new Error('Not a P-256 public key');
  return { kty, crv, x, y };
}

export async function seal({ body, context, deviceJwk, signingJwk, fixed }) {
  const about = contextOf(context);
  const device = await subtle.importKey('jwk', publicJwk(deviceJwk), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const once = fixed
    ? { privateKey: await subtle.importKey('jwk', { ...fixed.once, key_ops: ['deriveBits'] }, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']), publicKey: await subtle.importKey('jwk', publicJwk(fixed.once), { name: 'ECDH', namedCurve: 'P-256' }, true, []) }
    : await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const secret = await subtle.deriveBits({ name: 'ECDH', public: device }, once.privateKey, 256);
  const salt = fixed?.salt ?? globalThis.crypto.getRandomValues(new Uint8Array(16));
  const iv = fixed?.iv ?? globalThis.crypto.getRandomValues(new Uint8Array(12));
  const key = await contentKey(secret, salt, about, 'encrypt');
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: text.encode(about) }, key, text.encode(JSON.stringify(body)));
  const envelope = { v: 1, epk: b64u(await subtle.exportKey('raw', once.publicKey)), salt: b64u(salt), iv: b64u(iv), ct: b64u(ct) };
  const signer = await subtle.importKey('jwk', signingJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  envelope.sig = b64u(await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, signer, signed(about, envelope)));
  return envelope;
}

export async function open({ envelope, context, privateKey, agencyJwk }) {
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

export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).filter((k) => value[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
  return JSON.stringify(value);
}

const NOTE = 'login-notify-note/1\n';

export async function signNote(note, signingJwk) {
  const signer = await subtle.importKey('jwk', signingJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  return { note, sig: b64u(await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, signer, text.encode(NOTE + canonical(note)))) };
}

export async function verifyNote(signedNote, signerJwk) {
  try {
    const verifier = await subtle.importKey('jwk', publicJwk(signerJwk), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    return await subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, verifier, unb64u(signedNote.sig), text.encode(NOTE + canonical(signedNote.note)));
  } catch {
    return false;
  }
}

export const digest = async (bytes) => b64u(await subtle.digest('SHA-256', typeof bytes === 'string' ? text.encode(bytes) : bytes));

export const noteDigest = (signedNote) => digest(canonical({ note: signedNote.note, sig: signedNote.sig }));

export const roomContext = ({ room, to, from }) => ({ agency: room, recipient: to, category: 'room', template: 'note', device: from });

export async function sealFile(bytes, fixed) {
  const key = fixed ? await subtle.importKey('raw', fixed.key, 'AES-GCM', true, ['encrypt']) : await subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']);
  const iv = fixed?.iv ?? globalThis.crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes));
  return { ct, lock: { key: b64u(await subtle.exportKey('raw', key)), iv: b64u(iv) }, sha256: await digest(bytes), size: bytes.byteLength };
}

export async function openFile(file, ct) {
  const key = await subtle.importKey('raw', unb64u(file.lock.key), 'AES-GCM', false, ['decrypt']);
  const bytes = new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: unb64u(file.lock.iv) }, key, ct));
  if (bytes.byteLength !== file.size || (await digest(bytes)) !== file.sha256) throw new Error('The file is not the one that was signed');
  return bytes;
}
