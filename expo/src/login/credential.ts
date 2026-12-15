import { sha256 } from '@noble/hashes/sha2.js';

export type Attestation = { format: 'none' } | { format: 'android-key'; certificates: Uint8Array[] };

export type Signer = {
  create(id: string, challenge: Uint8Array): Promise<{ publicKey: Uint8Array; attestation: Attestation }>;
  sign(id: string, data: Uint8Array, reason: string): Promise<Uint8Array>;
};

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function base64(bytes: Uint8Array) {
  let out = '';
  for (let at = 0; at < bytes.length; at += 3) {
    const a = bytes[at];
    const b = bytes[at + 1];
    const c = bytes[at + 2];
    out += ALPHABET[a >> 2] + ALPHABET[((a & 3) << 4) | ((b ?? 0) >> 4)] + (b === undefined ? '=' : ALPHABET[((b & 15) << 2) | ((c ?? 0) >> 6)]) + (c === undefined ? '=' : ALPHABET[c & 63]);
  }
  return out;
}

export const base64url = (bytes: Uint8Array) => base64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export function unbase64(text: string) {
  const clean = text.replace(/-/g, '+').replace(/_/g, '/').replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let bits = 0;
  let held = 0;
  let at = 0;
  for (const letter of clean) {
    held = (held << 6) | ALPHABET.indexOf(letter);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[at++] = (held >> bits) & 0xff;
    }
  }
  return out.subarray(0, at);
}

export const utf8 = (text: string) => Uint8Array.from(unescape(encodeURIComponent(text)), (c) => c.charCodeAt(0));

export function concat(...parts: Uint8Array[]) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

const head = (major: number, n: number) => (n < 24 ? Uint8Array.of((major << 5) | n) : n < 0x100 ? Uint8Array.of((major << 5) | 24, n) : Uint8Array.of((major << 5) | 25, n >> 8, n & 0xff));

type Cbor = number | string | Uint8Array | Cbor[] | Map<number | string, Cbor>;

export function cbor(value: Cbor): Uint8Array {
  if (typeof value === 'number') return value >= 0 ? head(0, value) : head(1, -1 - value);
  if (typeof value === 'string') return concat(head(3, utf8(value).length), utf8(value));
  if (value instanceof Uint8Array) return concat(head(2, value.length), value);
  if (Array.isArray(value)) return concat(head(4, value.length), ...value.map(cbor));
  return concat(head(5, value.size), ...[...value].flatMap(([k, v]) => [cbor(k), cbor(v)]));
}

export const FLAGS = { present: 0x01, verified: 0x04, backupEligible: 0x08, backedUp: 0x10, attested: 0x40 };

const AAGUID = new Uint8Array(16);

function clientData(type: 'webauthn.create' | 'webauthn.get', challenge: number[], origin: string) {
  return utf8(JSON.stringify({ type, challenge: base64url(Uint8Array.from(challenge.map((b) => b & 0xff))), origin, crossOrigin: false }));
}

const rpIdHash = (origin: string) => sha256(utf8(new URL(origin).hostname));

export type Registration = {
  webauthn_id: string;
  attestation_object: string;
  client_data_json: string;
  authenticator_data_value: string;
  transports: string;
  platform_authenticator: string;
};

export async function register(signer: Signer, { origin, challenge, id }: { origin: string; challenge: number[]; id: Uint8Array }): Promise<Registration> {
  const client = clientData('webauthn.create', challenge, origin);
  const clientHash = sha256(client);
  const made = await signer.create(base64url(id), clientHash);
  if (made.publicKey.length !== 65 || made.publicKey[0] !== 4) throw new Error('The phone made a key of a kind this app does not use.');
  const key = cbor(new Map<number, Cbor>([[1, 2], [3, -7], [-1, 1], [-2, made.publicKey.subarray(1, 33)], [-3, made.publicKey.subarray(33)]]));
  const flags = FLAGS.present | FLAGS.verified | FLAGS.attested;
  const authData = concat(rpIdHash(origin), Uint8Array.of(flags, 0, 0, 0, 0), AAGUID, Uint8Array.of(id.length >> 8, id.length & 0xff), id, key);
  let statement: Cbor = new Map();
  if (made.attestation.format === 'android-key') {
    const signature = await signer.sign(base64url(id), concat(authData, clientHash), 'Add this phone to your account');
    statement = new Map<string, Cbor>([['alg', -7], ['sig', signature], ['x5c', made.attestation.certificates]]);
  }
  const attestation = cbor(new Map<string, Cbor>([['fmt', made.attestation.format], ['attStmt', statement], ['authData', authData]]));
  return {
    webauthn_id: base64(id),
    attestation_object: base64(attestation),
    client_data_json: base64(client),
    authenticator_data_value: String(flags),
    transports: 'internal',
    platform_authenticator: 'true',
  };
}

export type Assertion = { credential_id: string; authenticator_data: string; client_data_json: string; signature: string };

export async function assert(signer: Signer, { origin, challenge, id }: { origin: string; challenge: number[]; id: Uint8Array }): Promise<Assertion> {
  const client = clientData('webauthn.get', challenge, origin);
  const authData = concat(rpIdHash(origin), Uint8Array.of(FLAGS.present | FLAGS.verified, 0, 0, 0, 0));
  const signature = await signer.sign(base64url(id), concat(authData, sha256(client)), 'Sign in');
  return { credential_id: base64(id), authenticator_data: base64(authData), client_data_json: base64(client), signature: base64(signature) };
}
