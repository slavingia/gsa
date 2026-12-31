export type Request = { url: string; method: 'GET' | 'POST' | 'PUT' | 'DELETE'; form?: [string, string][]; json?: unknown; headers?: Record<string, string>; challenge?: string; redirect?: 'refuse' };
export type Response = { url: string; status: number; body: string; type?: string | null; attestation?: string | null; redirected?: boolean; csrf?: string | null };

export const encodeForm = (pairs: [string, string][]) => pairs.map(([name, value]) => `${encodeURIComponent(name)}=${encodeURIComponent(value)}`).join('&');

export const bodyOf = (request: Request) => (request.form ? encodeForm(request.form) : request.json === undefined ? '' : JSON.stringify(request.json));
export type Transport = (request: Request) => Promise<Response>;

export class ServerError extends Error {
  code: string;
  field?: string;
  retryAfter?: number;
  attemptsRemaining?: number;
  link?: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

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
