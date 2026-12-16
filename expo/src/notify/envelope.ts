import { crypt } from './crypt';
import type { Holder, Jwk } from './crypt.types';

export type { Holder, Jwk };
export type Envelope = { v: 1; epk: string; salt: string; iv: string; ct: string; sig: string };
export type Context = { agency: string; recipient: string; category: string; template: string; device: string; thread?: string };

const text = new TextEncoder();

function utf8(bytes: Uint8Array) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 4096) out += String.fromCharCode(...bytes.subarray(i, i + 4096));
  return decodeURIComponent(escape(out));
}

export const b64u = (bytes: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export function contextOf({ agency, recipient, category, template, device, thread }: Context) {
  return ['login-notify/1', agency, recipient, category, template, device, ...(thread ? [thread] : [])].join('\n');
}

export const replyContext = ({ agency, recipient, device, thread }: { agency: string; recipient: string; device: string; thread: string }): Context => ({ agency, recipient, category: 'reply', template: 'reply', device, thread });

function signed(context: string, e: Omit<Envelope, 'sig'>): Uint8Array<ArrayBuffer> {
  return text.encode([context, e.epk, e.salt, e.iv, e.ct].join('\n'));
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

export const makeKeptKey = () => crypt.pair('box');

export const makeSigningKey = () => crypt.pair('pen');

const raw = ({ x, y }: Jwk) => Uint8Array.from([4, ...unb64u(x), ...unb64u(y)]);
const point = (bytes: Uint8Array): Jwk => {
  if (bytes.length !== 65 || bytes[0] !== 4) throw new Error('Not a P-256 point');
  return { kty: 'EC', crv: 'P-256', x: b64u(bytes.slice(1, 33)), y: b64u(bytes.slice(33, 65)) };
};

export type Fixed = { once: Jwk; salt: Uint8Array<ArrayBuffer>; iv: Uint8Array<ArrayBuffer> };

export async function seal({ body, context, deviceJwk, signingJwk, fixed }: { body: unknown; context: Context; deviceJwk: Jwk; signingJwk: Holder; fixed?: Fixed }): Promise<Envelope> {
  const about = text.encode(contextOf(context));
  const { epk, secret } = await crypt.once(publicJwk(deviceJwk), fixed?.once);
  const salt = fixed?.salt ?? crypt.random(16);
  const iv = fixed?.iv ?? crypt.random(12);
  const key = await crypt.derive(secret, salt, about);
  const ct = await crypt.lock(key, iv, about, text.encode(JSON.stringify(body)));
  const envelope = { v: 1 as const, epk: b64u(raw(epk)), salt: b64u(salt), iv: b64u(iv), ct: b64u(ct) };
  return { ...envelope, sig: b64u(await crypt.sign(signingJwk, signed(contextOf(context), envelope))) };
}

export async function open({ envelope, context, privateKey, agencyJwk }: { envelope: Envelope; context: Context; privateKey: CryptoKey | Holder; agencyJwk: Jwk }): Promise<unknown> {
  const about = contextOf(context);
  if (envelope?.v !== 1) throw new Error('Unknown envelope version');
  if (!(await crypt.verify(publicJwk(agencyJwk), unb64u(envelope.sig), signed(about, envelope)))) throw new Error('The sender’s signature does not match');
  const secret = await crypt.agree(privateKey, point(unb64u(envelope.epk)));
  const key = await crypt.derive(secret, unb64u(envelope.salt), text.encode(about));
  const plain = await crypt.unlock(key, unb64u(envelope.iv), text.encode(about), unb64u(envelope.ct));
  return JSON.parse(utf8(plain));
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

export async function signNote(note: Note, signingJwk: Holder): Promise<SignedNote> {
  return { note, sig: b64u(await crypt.sign(signingJwk, text.encode(NOTE + canonical(note)))) };
}

export async function verifyNote(signedNote: SignedNote, signerJwk: Jwk) {
  try {
    return await crypt.verify(publicJwk(signerJwk), unb64u(signedNote.sig), text.encode(NOTE + canonical(signedNote.note)));
  } catch {
    return false;
  }
}

export const digest = async (bytes: string | Uint8Array<ArrayBuffer>) => b64u(await crypt.sha256(typeof bytes === 'string' ? text.encode(bytes) : bytes));

export const noteDigest = (signedNote: SignedNote) => digest(canonical({ note: signedNote.note, sig: signedNote.sig }));

export const roomContext = ({ room, to, from }: { room: string; to: string; from: string }): Context => ({ agency: room, recipient: to, category: 'room', template: 'note', device: from });

export async function sealFile(bytes: Uint8Array<ArrayBuffer>, fixed?: { key: Uint8Array<ArrayBuffer>; iv: Uint8Array<ArrayBuffer> }) {
  const key = fixed?.key ?? crypt.random(32);
  const iv = fixed?.iv ?? crypt.random(12);
  return { ct: await crypt.lock(key, iv, null, bytes), lock: { key: b64u(key), iv: b64u(iv) }, sha256: await digest(bytes), size: bytes.byteLength };
}

export async function openFile(file: Pick<FileRef, 'lock' | 'size' | 'sha256'>, ct: Uint8Array<ArrayBuffer>) {
  const bytes = await crypt.unlock(unb64u(file.lock.key), unb64u(file.lock.iv), null, ct);
  if (bytes.byteLength !== file.size || (await digest(bytes)) !== file.sha256) throw new Error('The file is not the one that was signed');
  return bytes;
}

export const random = (length: number) => crypt.random(length);

export const kept = () => crypt.kept;
