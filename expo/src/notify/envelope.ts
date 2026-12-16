export type Jwk = { kty: string; crv: string; x: string; y: string; d?: string };
export type Envelope = { v: 1; epk: string; salt: string; iv: string; ct: string; sig: string };
export type Context = { agency: string; recipient: string; category: string; template: string; device: string; thread?: string };

const text = new TextEncoder();

export const b64u = (bytes: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export function contextOf({ agency, recipient, category, template, device, thread }: Context) {
  return ['login-notify/1', agency, recipient, category, template, device, ...(thread ? [thread] : [])].join('\n');
}

export const replyContext = ({ agency, recipient, device, thread }: { agency: string; recipient: string; device: string; thread: string }): Context => ({ agency, recipient, category: 'reply', template: 'reply', device, thread });

function signed(context: string, e: Omit<Envelope, 'sig'>) {
  return text.encode([context, e.epk, e.salt, e.iv, e.ct].join('\n'));
}

async function contentKey(secret: ArrayBuffer, salt: Uint8Array<ArrayBuffer>, context: string, usage: 'encrypt' | 'decrypt') {
  const material = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info: text.encode(context) }, material, { name: 'AES-GCM', length: 256 }, false, [usage]);
}

export function publicJwk({ kty, crv, x, y }: Jwk): Jwk {
  if (kty !== 'EC' || crv !== 'P-256' || typeof x !== 'string' || typeof y !== 'string' || unb64u(x).length !== 32 || unb64u(y).length !== 32) throw new Error('Not a P-256 public key');
  return { kty, crv, x, y };
}

export async function makeDeviceKey() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
  return { privateKey: pair.privateKey, jwk: publicJwk((await crypto.subtle.exportKey('jwk', pair.publicKey)) as Jwk) };
}

export async function makeBoxKey() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  return { privateKey: pair.privateKey, jwk: publicJwk((await crypto.subtle.exportKey('jwk', pair.publicKey)) as Jwk) };
}

export async function makeKeptKey() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  return { privateJwk: (await crypto.subtle.exportKey('jwk', pair.privateKey)) as Jwk, jwk: publicJwk((await crypto.subtle.exportKey('jwk', pair.publicKey)) as Jwk) };
}

export function importBoxKey(privateJwk: Jwk) {
  return crypto.subtle.importKey('jwk', { ...privateJwk, key_ops: ['deriveBits'] }, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
}

export async function makeSigningKey() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  return { privateJwk: (await crypto.subtle.exportKey('jwk', pair.privateKey)) as Jwk, jwk: publicJwk((await crypto.subtle.exportKey('jwk', pair.publicKey)) as Jwk) };
}

export async function seal({ body, context, deviceJwk, signingJwk }: { body: unknown; context: Context; deviceJwk: Jwk; signingJwk: Jwk }): Promise<Envelope> {
  const about = contextOf(context);
  const device = await crypto.subtle.importKey('jwk', publicJwk(deviceJwk), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const once = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const secret = await crypto.subtle.deriveBits({ name: 'ECDH', public: device }, once.privateKey, 256);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await contentKey(secret, salt, about, 'encrypt');
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: text.encode(about) }, key, text.encode(JSON.stringify(body)));
  const envelope = { v: 1 as const, epk: b64u(await crypto.subtle.exportKey('raw', once.publicKey)), salt: b64u(salt), iv: b64u(iv), ct: b64u(ct) };
  const signer = await crypto.subtle.importKey('jwk', signingJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  return { ...envelope, sig: b64u(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, signer, signed(about, envelope))) };
}

export async function open({ envelope, context, privateKey, agencyJwk }: { envelope: Envelope; context: Context; privateKey: CryptoKey; agencyJwk: Jwk }): Promise<unknown> {
  const about = contextOf(context);
  if (envelope?.v !== 1) throw new Error('Unknown envelope version');
  const verifier = await crypto.subtle.importKey('jwk', publicJwk(agencyJwk), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  if (!(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, verifier, unb64u(envelope.sig), signed(about, envelope)))) throw new Error('The sender’s signature does not match');
  const once = await crypto.subtle.importKey('raw', unb64u(envelope.epk), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const secret = await crypto.subtle.deriveBits({ name: 'ECDH', public: once }, privateKey, 256);
  const key = await contentKey(secret, unb64u(envelope.salt), about, 'decrypt');
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64u(envelope.iv), additionalData: text.encode(about) }, key, unb64u(envelope.ct));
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

export type Note = { v: 1; room: string; id: string; kind: string; from: string; at: string; [field: string]: unknown };
export type SignedNote = { note: Note; sig: string };
export type FileRef = { name: string; type: string; size: number; sha256: string; blob: string; lock: { key: string; iv: string } };

export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    const fields = value as Record<string, unknown>;
    return `{${Object.keys(fields).filter((k) => fields[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonical(fields[k])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

const NOTE = 'login-notify-note/1\n';

export async function signNote(note: Note, signingJwk: Jwk): Promise<SignedNote> {
  const signer = await crypto.subtle.importKey('jwk', signingJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  return { note, sig: b64u(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, signer, text.encode(NOTE + canonical(note)))) };
}

export async function verifyNote(signedNote: SignedNote, signerJwk: Jwk) {
  try {
    const verifier = await crypto.subtle.importKey('jwk', publicJwk(signerJwk), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    return await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, verifier, unb64u(signedNote.sig), text.encode(NOTE + canonical(signedNote.note)));
  } catch {
    return false;
  }
}

export const digest = async (bytes: string | Uint8Array<ArrayBuffer>) => b64u(await crypto.subtle.digest('SHA-256', typeof bytes === 'string' ? text.encode(bytes) : bytes));

export const noteDigest = (signedNote: SignedNote) => digest(canonical({ note: signedNote.note, sig: signedNote.sig }));

export const roomContext = ({ room, to, from }: { room: string; to: string; from: string }): Context => ({ agency: room, recipient: to, category: 'room', template: 'note', device: from });

export async function sealFile(bytes: Uint8Array<ArrayBuffer>) {
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes));
  return { ct, lock: { key: b64u(await crypto.subtle.exportKey('raw', key)), iv: b64u(iv) }, sha256: await digest(bytes), size: bytes.byteLength };
}

export async function openFile(file: Pick<FileRef, 'lock' | 'size' | 'sha256'>, ct: Uint8Array<ArrayBuffer>) {
  const key = await crypto.subtle.importKey('raw', unb64u(file.lock.key), 'AES-GCM', false, ['decrypt']);
  const bytes = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64u(file.lock.iv) }, key, ct));
  if (bytes.byteLength !== file.size || (await digest(bytes)) !== file.sha256) throw new Error('The file is not the one that was signed');
  return bytes;
}
