// This phone as a sign-in method: it answers "Is this you signing in?" with a key made here that never leaves it,
// so no code is texted. In this browser build the keys are Web Crypto keys that cannot be exported, kept in
// IndexedDB. A phone build would keep them in the Secure Enclave or StrongBox behind the face or fingerprint
// check; that has not been written. `idp-mock/core.mjs` is the other side and names what is signed.
import { API, IdpError } from './client';

export type Asked = { id: string; nonce: string; choices: string[]; asked_at: string; expires_in: number; account: string };
type Device = { id: string; name: string; signing: CryptoKey; secret: ArrayBuffer };
type Pending = { signing: CryptoKeyPair; agreement: CryptoKeyPair; name: string };

const subtle = () => globalThis.crypto?.subtle;
/** Whether this build can hold a key. Where it cannot, the method is not offered. */
export const canHoldKey = () => typeof indexedDB !== 'undefined' && !!subtle();

const b64u = (bytes: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const utf8 = (text: string) => new TextEncoder().encode(text);

function store<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((done, fail) => {
    const open = indexedDB.open('login-app-phone', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('device');
    open.onerror = () => fail(open.error);
    open.onsuccess = () => {
      const request = work(open.result.transaction('device', mode).objectStore('device'));
      request.onsuccess = () => done(request.result);
      request.onerror = () => fail(request.error);
    };
  });
}

let lastAsk = 0;
let pending: Pending | null = null;
let cached: Device | null | undefined;

export async function device(): Promise<Device | null> {
  if (!canHoldKey()) return null;
  if (cached === undefined) cached = (await store<Device | undefined>('readonly', (s) => s.get('device'))) ?? null;
  return cached;
}

const sign = async (key: CryptoKey, message: string) => b64u(await subtle().sign({ name: 'ECDSA', hash: 'SHA-256' }, key, utf8(message)));

/** Makes the keys and signs the server's challenge. The private halves cannot be read back out, even by this page. */
export async function begin(challenge: string, name: string) {
  const signing = await subtle().generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
  const agreement = await subtle().generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
  pending = { signing, agreement, name };
  return {
    name,
    signing_key: await subtle().exportKey('jwk', signing.publicKey),
    agreement_key: await subtle().exportKey('jwk', agreement.publicKey),
    signature: await sign(signing.privateKey, `login-app enrol\n${challenge}`),
  };
}

/** After the server accepts the phone: derive the offline code's secret from the key agreement and keep the device. */
export async function finish(id: string, serverKey: JsonWebKey) {
  if (!pending) return;
  const theirs = await subtle().importKey('jwk', serverKey, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await subtle().deriveBits({ name: 'ECDH', public: theirs }, pending.agreement.privateKey, 256));
  const label = utf8(`login-app offline code\n${id}`);
  const both = new Uint8Array(shared.length + label.length);
  both.set(shared);
  both.set(label, shared.length);
  const secret = (await subtle().digest('SHA-256', both)).slice(0, 20);
  cached = { id, name: pending.name, signing: pending.signing.privateKey, secret };
  pending = null;
  await store('readwrite', (s) => s.put(cached, 'device'));
}

export async function forget() {
  cached = null;
  if (canHoldKey()) await store('readwrite', (s) => s.delete('device'));
}

async function post<T>(path: string, body: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(API + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    throw new IdpError('api_unreachable', 'The sign-in server did not answer.');
  }
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw new IdpError(json.error?.code ?? 'client_error', json.error?.message ?? 'Something went wrong.');
  return json as T;
}

/** What is waiting for an answer. The server only tells the phone that holds the key. */
export async function waiting(): Promise<Asked[]> {
  const mine = await device();
  if (!mine) return [];
  // Only has to rise each time, so a phone with the wrong time still works.
  lastAsk = Math.max(Date.now(), lastAsk + 1);
  const at = lastAsk;
  return (await post<{ approvals: Asked[] }>('/api/v1/app/approvals/pending', { device_id: mine.id, at, signature: await sign(mine.signing, `login-app pending\n${mine.id}\n${at}`) })).approvals;
}

export async function answer(asked: Asked, decision: 'approve' | 'deny', number = '') {
  const mine = await device();
  if (!mine) throw new IdpError('device_unknown', 'This phone is not set up.');
  return post<{ state: 'approved' | 'denied'; next?: string }>(`/api/v1/app/approvals/${asked.id}`, { device_id: mine.id, decision, number, signature: await sign(mine.signing, `login-app answer\n${asked.id}\n${asked.nonce}\n${decision}\n${number}`) });
}

/** The six digits for when the phone has no signal (RFC 6238, 30 seconds). Made here; nothing is fetched. */
export async function offlineCode(now = Date.now()) {
  const mine = await device();
  if (!mine) return null;
  const key = await subtle().importKey('raw', mine.secret, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const counter = new DataView(new ArrayBuffer(8));
  counter.setUint32(4, Math.floor(now / 30000));
  const mac = new Uint8Array(await subtle().sign('HMAC', key, counter.buffer));
  const at = mac[19] & 15;
  const value = (((mac[at] & 127) << 24) | (mac[at + 1] << 16) | (mac[at + 2] << 8) | mac[at + 3]) % 1000000;
  return String(value).padStart(6, '0');
}
