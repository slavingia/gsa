// A small CBOR (RFC 8949) reader and writer for mobile IDs. Signatures and digests in ISO 18013-5 are made over
// exact bytes, so the reader keeps maps as Maps (their keys may be numbers), keeps every tag, and remembers the
// bytes each tagged item was read from. The writer can splice in bytes that are already encoded (Raw), so a
// structure built around received bytes, such as DeviceAuthentication, is signed over exactly those bytes.
import forge from 'node-forge';

import { fromBinary, toBinary } from '../chip/bytes';

export class Tagged {
  constructor(
    public tag: number,
    public value: unknown,
    /** The bytes this item was read from, tag included. Set by decode. */
    public raw?: Uint8Array,
  ) {}
}

/** Bytes that are already CBOR, written as they are. */
export class Raw {
  constructor(public bytes: Uint8Array) {}
}

export class CborError extends Error {}

// UTF-8 through node-forge rather than TextDecoder, which Hermes does not have in every React Native version.
const fromUtf8 = (b: Uint8Array) => forge.util.decodeUtf8(toBinary(b));
const toUtf8 = (s: string) => fromBinary(forge.util.encodeUtf8(s));

/** Reads one CBOR item. Throws CborError on bytes that are not CBOR, or that carry more after the item. */
export function decode(bytes: Uint8Array): unknown {
  let at = 0;
  const need = (n: number) => {
    if (at + n > bytes.length) throw new CborError('The CBOR ends too soon');
  };
  const uint = (info: number): number | bigint => {
    if (info < 24) return info;
    const size = info === 24 ? 1 : info === 25 ? 2 : info === 26 ? 4 : info === 27 ? 8 : 0;
    if (!size) throw new CborError(`Unsupported CBOR length ${info}`);
    need(size);
    let v = 0n;
    for (let i = 0; i < size; i++) v = (v << 8n) | BigInt(bytes[at + i]);
    at += size;
    return v <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(v) : v;
  };
  const length = (info: number) => {
    const n = uint(info);
    if (typeof n !== 'number') throw new CborError('A CBOR length too long to read');
    return n;
  };
  const chunks = (major: number): Uint8Array => {
    const parts: Uint8Array[] = [];
    while (bytes[at] !== 0xff) {
      need(1);
      const head = bytes[at++];
      if (head >> 5 !== major) throw new CborError('A broken indefinite-length string');
      const n = length(head & 31);
      need(n);
      parts.push(bytes.subarray(at, at + n));
      at += n;
    }
    at += 1;
    const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
    let o = 0;
    for (const p of parts) {
      out.set(p, o);
      o += p.length;
    }
    return out;
  };
  const item = (depth: number): unknown => {
    if (depth > 64) throw new CborError('The CBOR nests too deep');
    const start = at;
    need(1);
    const head = bytes[at++];
    const major = head >> 5;
    const info = head & 31;
    switch (major) {
      case 0:
        return uint(info);
      case 1: {
        const n = uint(info);
        return typeof n === 'number' ? -1 - n : -1n - n;
      }
      case 2:
      case 3: {
        let b: Uint8Array;
        if (info === 31) b = chunks(major);
        else {
          const n = length(info);
          need(n);
          b = bytes.slice(at, at + n);
          at += n;
        }
        if (major === 2) return b;
        try {
          return fromUtf8(b);
        } catch {
          throw new CborError('A CBOR text string that is not UTF-8');
        }
      }
      case 4: {
        const out: unknown[] = [];
        if (info === 31) {
          while ((need(1), bytes[at]) !== 0xff) out.push(item(depth + 1));
          at += 1;
        } else for (let n = length(info); n > 0; n--) out.push(item(depth + 1));
        return out;
      }
      case 5: {
        const out = new Map<unknown, unknown>();
        const pair = () => {
          const k = item(depth + 1);
          out.set(k, item(depth + 1));
        };
        if (info === 31) {
          while ((need(1), bytes[at]) !== 0xff) pair();
          at += 1;
        } else for (let n = length(info); n > 0; n--) pair();
        return out;
      }
      case 6: {
        const tag = uint(info);
        const value = item(depth + 1);
        return new Tagged(Number(tag), value, bytes.slice(start, at));
      }
      default: {
        if (info === 20) return false;
        if (info === 21) return true;
        if (info === 22) return null;
        if (info === 23) return undefined;
        const view = (n: number) => {
          need(n);
          const v = new DataView(bytes.buffer, bytes.byteOffset + at, n);
          at += n;
          return v;
        };
        if (info === 25) return half(view(2).getUint16(0));
        if (info === 26) return view(4).getFloat32(0);
        if (info === 27) return view(8).getFloat64(0);
        if (info < 24) return info;
        throw new CborError(`Unsupported CBOR simple value ${info}`);
      }
    }
  };
  const value = item(0);
  if (at !== bytes.length) throw new CborError('There are extra bytes after the CBOR');
  return value;
}

function half(h: number) {
  const exp = (h >> 10) & 0x1f;
  const frac = h & 0x3ff;
  const v = exp === 0 ? frac * 2 ** -24 : exp === 31 ? (frac ? NaN : Infinity) : (frac + 1024) * 2 ** (exp - 25);
  return h & 0x8000 ? -v : v;
}

function head(major: number, n: number | bigint): Uint8Array {
  const v = BigInt(n);
  const m = major << 5;
  if (v < 24n) return Uint8Array.of(m | Number(v));
  if (v < 0x100n) return Uint8Array.of(m | 24, Number(v));
  if (v < 0x10000n) return Uint8Array.of(m | 25, Number(v >> 8n), Number(v & 0xffn));
  const size = v < 0x100000000n ? 4 : 8;
  const out = new Uint8Array(1 + size);
  out[0] = m | (size === 4 ? 26 : 27);
  for (let i = 0; i < size; i++) out[size - i] = Number((v >> BigInt(8 * i)) & 0xffn);
  return out;
}

/** Writes a value as CBOR: numbers (whole ones as integers), bigints, strings, bytes, arrays, Maps, plain objects, Tagged and Raw. */
export function encode(value: unknown): Uint8Array {
  const parts: Uint8Array[] = [];
  const put = (v: unknown): void => {
    if (v instanceof Raw) parts.push(v.bytes);
    else if (v instanceof Uint8Array) parts.push(head(2, v.length), v);
    else if (typeof v === 'string') {
      const b = toUtf8(v);
      parts.push(head(3, b.length), b);
    } else if (typeof v === 'bigint') parts.push(v < 0n ? head(1, -1n - v) : head(0, v));
    else if (typeof v === 'number') {
      if (Number.isInteger(v)) parts.push(v < 0 ? head(1, -1 - v) : head(0, v));
      else {
        const b = new Uint8Array(9);
        b[0] = 0xfb;
        new DataView(b.buffer).setFloat64(1, v);
        parts.push(b);
      }
    } else if (typeof v === 'boolean') parts.push(Uint8Array.of(v ? 0xf5 : 0xf4));
    else if (v === null) parts.push(Uint8Array.of(0xf6));
    else if (v === undefined) parts.push(Uint8Array.of(0xf7));
    else if (Array.isArray(v)) {
      parts.push(head(4, v.length));
      v.forEach(put);
    } else if (v instanceof Tagged) {
      parts.push(head(6, v.tag));
      put(v.value);
    } else if (v instanceof Map) {
      parts.push(head(5, v.size));
      for (const [k, x] of v) {
        put(k);
        put(x);
      }
    } else if (typeof v === 'object') {
      const entries = Object.entries(v as object);
      parts.push(head(5, entries.length));
      for (const [k, x] of entries) {
        put(k);
        put(x);
      }
    } else throw new CborError(`Cannot write ${typeof v} as CBOR`);
  };
  put(value);
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

/** Tag 24: CBOR bytes carried inside CBOR (ISO 18013-5 calls these "...Bytes"). */
export const embed = (value: unknown) => new Tagged(24, encode(value));

/** The bytes inside a tag 24, or undefined if the value is not one. */
export const embedded = (v: unknown) => (v instanceof Tagged && v.tag === 24 && v.value instanceof Uint8Array ? v.value : undefined);

