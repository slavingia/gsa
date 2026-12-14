// CBOR as ISO 18013-5 writes it: maps keep their integer keys, byte strings stay plain byte strings (no typed-array
// tags), and maps use the shortest length header.
import { Decoder, Encoder, Tag } from 'cbor-x';

export type Bytes = Uint8Array;

const encoder = new Encoder({ useRecords: false, mapsAsObjects: false, tagUint8Array: false, variableMapSize: true });
const decoder = new Decoder({ useRecords: false, mapsAsObjects: false });

export const encode = (value: unknown): Bytes => Uint8Array.from(encoder.encode(value));
export const decode = (bytes: Bytes): unknown => decoder.decode(bytes);

/** #6.24(bstr .cbor X): a CBOR item wrapped as bytes, so its exact encoding travels with it. */
export const wrap = (inner: Bytes) => new Tag(inner, 24);

/** The bytes inside a #6.24 tag. */
export function unwrap(value: unknown): Bytes {
  if (value instanceof Tag && value.tag === 24 && value.value instanceof Uint8Array) return value.value;
  throw new Error('Expected embedded CBOR (tag 24)');
}

export function asMap(value: unknown, what: string): Map<unknown, unknown> {
  if (value instanceof Map) return value;
  throw new Error(`${what} is not a CBOR map`);
}

export function asBytes(value: unknown, what: string): Bytes {
  if (value instanceof Uint8Array) return value;
  throw new Error(`${what} is not a byte string`);
}

export const hex = (b: Bytes) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

export function unhex(s: string): Bytes {
  const clean = s.replace(/\s+/g, '');
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export function concat(...parts: Bytes[]): Bytes {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Base64, or base64url with url true and no padding. Written out so it runs the same in Hermes, a browser and Node. */
export function toBase64(b: Bytes, url = false): string {
  let s = '';
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i] << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    s += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < b.length ? B64[(n >> 6) & 63] : '=') + (i + 2 < b.length ? B64[n & 63] : '=');
  }
  return url ? s.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : s;
}

export function fromBase64(s: string): Bytes {
  const clean = s.replace(/-/g, '+').replace(/_/g, '/').replace(/[=\s]/g, '');
  const out: number[] = [];
  let bits = 0;
  let acc = 0;
  for (const c of clean) {
    const v = B64.indexOf(c);
    if (v < 0) throw new Error('Not base64');
    acc = (acc << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((acc >> bits) & 0xff);
    }
  }
  return Uint8Array.from(out);
}

export const same = (a: Bytes, b: Bytes) => a.length === b.length && a.every((x, i) => x === b[i]);
