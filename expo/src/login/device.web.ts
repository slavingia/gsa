import type { Attestor } from './attested';
import { answerWebauthn, type Signer } from './credential';
import type { Webauthn } from './pages';
import { prf, unsupported } from './passkey';
import { base64, concat, unbase64, utf8 } from './wire';
import { W } from './words';
import { WalletError, type Offered, type PasskeyAsk, type PasskeyMade, type PasskeyOffer, type PasskeyUsed, type Presentation, type Readiness } from './handoff';

const STORE = 'login-device-keys';

/** A browser has no device management. */
export const managedDevice = async (): Promise<string | null> => null;

function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(STORE, 1);
    open.onupgradeneeded = () => open.result.createObjectStore('keys');
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
}

async function stored<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const request = run(db.transaction('keys', mode).objectStore('keys'));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function der(raw: Uint8Array) {
  const part = (bytes: Uint8Array) => {
    let at = 0;
    while (at < bytes.length - 1 && bytes[at] === 0) at += 1;
    const trimmed = bytes.subarray(at);
    const padded = trimmed[0] & 0x80 ? Uint8Array.of(0, ...trimmed) : trimmed;
    return Uint8Array.of(0x02, padded.length, ...padded);
  };
  const r = part(raw.subarray(0, 32));
  const s = part(raw.subarray(32));
  return Uint8Array.of(0x30, r.length + s.length, ...r, ...s);
}

const usable = typeof indexedDB !== 'undefined' && typeof crypto !== 'undefined' && !!crypto.subtle;

export const hardware = { available: usable, kind: 'This browser', attested: false };

export const signer: Signer | null = usable
  ? {
      async create(id) {
        const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
        await stored('readwrite', (store) => store.put(pair.privateKey, id));
        return { publicKey: new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)), attestation: { format: 'none' } };
      },
      async sign(id, data) {
        const key = await stored<CryptoKey | undefined>('readonly', (store) => store.get(id));
        if (!key) throw new Error('This browser holds no sign-in key for this account.');
        return der(new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, data as BufferSource)));
      },
    }
  : null;

export const attestor: Attestor | null = null;

export const hasKey = async (id: string) => (usable ? (await stored<CryptoKey | undefined>('readonly', (store) => store.get(id))) !== undefined : false);

export const removeKey = async (id: string) => {
  if (usable) await stored('readwrite', (store) => store.delete(id));
};

export type Wallet = { id: 'apple' | 'google'; name: string; label: string; added: string; acted: boolean; help: string };

export type Acting = 'id' | 'none' | 'declines';

const APPLE: Wallet = { id: 'apple', name: 'Apple Wallet', label: W.welcome.useWallet, added: 'Digital ID added', acted: true, help: 'https://support.apple.com/en-us/123719' };
const GOOGLE: Wallet = { id: 'google', name: 'Google Wallet', label: 'Verify with Google Wallet', added: 'ID pass added', acted: true, help: 'https://support.google.com/wallet/answer/15284332' };

export const switchable = true;

export const passkeys = true;

const url64 = (text: string) => btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const HELD = 'login-harness-passkey';

const held = {
  get(): string | null {
    try {
      return localStorage.getItem(HELD);
    } catch {
      return null;
    }
  },
  set(id: string) {
    try {
      localStorage.setItem(HELD, id);
    } catch {}
  },
};

export const createPasskey = async (offer: PasskeyOffer): Promise<PasskeyMade | null> => {
  const id = url64(`harness-${offer.user}`);
  held.set(id);
  return { id, clientDataJSON: url64(JSON.stringify({ type: 'webauthn.create', challenge: offer.challenge, origin: 'harness' })), attestationObject: url64('harness') };
};

export const passkeySignIn = true;

/** Browser harness: acts the system's passkey sheet with the last passkey this browser made. Null when it holds none. */
export const signWithPasskey = async (ask: PasskeyAsk): Promise<PasskeyUsed | null> => {
  const id = held.get();
  if (!id) return null;
  return { id, clientDataJSON: url64(JSON.stringify({ type: 'webauthn.get', challenge: ask.challenge, origin: 'harness' })), authenticatorData: url64('harness'), signature: url64('harness') };
};

export async function webauthn(ask: Webauthn, origin: string): Promise<Record<string, string> | null> {
  if (!signer) throw new Error('This browser cannot act a passkey.');
  const refused = unsupported(ask);
  if (refused) throw new Error(refused);
  const answer = await answerWebauthn(signer, ask, typeof location === 'undefined' ? origin : location.origin, hasKey, () => crypto.getRandomValues(new Uint8Array(32)));
  const salt = prf(ask.prf_salt);
  // Acted: a real passkey makes this from a secret that never leaves it.
  if (salt) answer.prf_output = base64(new Uint8Array(await crypto.subtle.digest('SHA-256', concat(utf8(answer.credential_id), unbase64(salt)) as BufferSource)));
  return answer;
}

export const here = (platform: 'ios' | 'android' = 'ios'): Wallet => (platform === 'ios' ? APPLE : GOOGLE);

export const ready = async (wallet: Wallet, offered: Offered, acting: Acting = 'id'): Promise<Readiness> => {
  if (!(wallet.id === 'apple' ? offered.apple : !!offered.openid4vp)) return 'not_offered';
  return acting === 'none' && wallet.id === 'apple' ? 'no_id' : 'ready';
};

export const present = async (wallet: Wallet, _offered: Offered, nonce: string, acting: Acting = 'id'): Promise<Presentation> => {
  if (acting === 'declines') throw new WalletError('cancelled');
  if (acting === 'none') throw new WalletError('no_id');
  return { format: 'harness', response: `${wallet.id}:${nonce}` };
};
