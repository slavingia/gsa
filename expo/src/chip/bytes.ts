// Byte helpers for the passport chip reader. Bytes travel as Uint8Array.
export type Bytes = Uint8Array;

export const hex = (b: Bytes) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('').toUpperCase();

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

export const same = (a: Bytes, b: Bytes) => a.length === b.length && a.every((x, i) => x === b[i]);

export const xor = (a: Bytes, b: Bytes) => a.map((x, i) => x ^ b[i]);

export const ascii = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));

export const text = (b: Bytes) => String.fromCharCode(...b);

export const toBinary = (b: Bytes) => {
  let s = '';
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return s;
};

export const fromBinary = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0) & 0xff);

/** A BER length: one byte up to 127, then 0x81 or 0x82 and the length. */
export function berLength(n: number): Bytes {
  if (n < 0x80) return Uint8Array.of(n);
  if (n < 0x100) return Uint8Array.of(0x81, n);
  return Uint8Array.of(0x82, n >> 8, n & 0xff);
}

/** Reads a BER length at `at`. Returns the length and where the value starts. */
export function readLength(b: Bytes, at: number): { length: number; start: number } {
  const first = b[at];
  if (first < 0x80) return { length: first, start: at + 1 };
  const count = first & 0x7f;
  let length = 0;
  for (let i = 0; i < count; i++) length = (length << 8) | b[at + 1 + i];
  return { length, start: at + 1 + count };
}

export const tlv = (tag: number, value: Bytes) => concat(Uint8Array.of(tag), berLength(value.length), value);
