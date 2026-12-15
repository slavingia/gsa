export class Tag {
  constructor(tag, value) {
    this.tag = tag;
    this.value = value;
  }
}

const head = (major, n) => {
  const m = major << 5;
  if (n < 24) return Buffer.from([m | n]);
  if (n < 0x100) return Buffer.from([m | 24, n]);
  if (n < 0x10000) return Buffer.from([m | 25, n >> 8, n & 0xff]);
  if (n < 0x100000000) return Buffer.from([m | 26, (n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff]);
  throw new Error('Too large to encode');
};

export function encode(v) {
  if (v === null || v === undefined) return Buffer.from([0xf6]);
  if (v === true) return Buffer.from([0xf5]);
  if (v === false) return Buffer.from([0xf4]);
  if (typeof v === 'number') {
    if (!Number.isInteger(v)) throw new Error('Only integers are encoded');
    return v >= 0 ? head(0, v) : head(1, -1 - v);
  }
  if (typeof v === 'string') {
    const b = Buffer.from(v, 'utf8');
    return Buffer.concat([head(3, b.length), b]);
  }
  if (v instanceof Uint8Array) return Buffer.concat([head(2, v.length), v]);
  if (Array.isArray(v)) return Buffer.concat([head(4, v.length), ...v.map(encode)]);
  if (v instanceof Tag) return Buffer.concat([head(6, v.tag), encode(v.value)]);
  const entries = v instanceof Map ? [...v] : Object.entries(v);
  return Buffer.concat([head(5, entries.length), ...entries.flatMap(([k, x]) => [encode(k), encode(x)])]);
}

export const embed = (v) => new Tag(24, encode(v));

export function decode(bytes) {
  const b = Buffer.from(bytes);
  let at = 0;
  const need = (n) => {
    if (at + n > b.length) throw new Error('Truncated CBOR');
  };
  const read = (depth) => {
    if (depth > 16) throw new Error('CBOR nested too deeply');
    need(1);
    const first = b[at++];
    const major = first >> 5;
    const low = first & 31;
    let n = low;
    if (low === 24) {
      need(1);
      n = b[at++];
    } else if (low === 25) {
      need(2);
      n = b.readUInt16BE(at);
      at += 2;
    } else if (low === 26) {
      need(4);
      n = b.readUInt32BE(at);
      at += 4;
    } else if (low > 23 && major !== 7) throw new Error('Unsupported CBOR length');
    if (major === 0) return n;
    if (major === 1) return -1 - n;
    if (major === 2 || major === 3) {
      need(n);
      const s = b.subarray(at, at + n);
      at += n;
      return major === 2 ? new Uint8Array(s) : s.toString('utf8');
    }
    if (major === 4) {
      if (n > b.length) throw new Error('Truncated CBOR');
      return Array.from({ length: n }, () => read(depth + 1));
    }
    if (major === 5) {
      if (n > b.length) throw new Error('Truncated CBOR');
      const m = new Map();
      for (let i = 0; i < n; i++) {
        const k = read(depth + 1);
        m.set(k, read(depth + 1));
      }
      return m;
    }
    if (major === 6) return new Tag(n, read(depth + 1));
    if (low === 20) return false;
    if (low === 21) return true;
    if (low === 22) return null;
    throw new Error('Unsupported CBOR value');
  };
  const out = read(0);
  if (at !== b.length) throw new Error('Trailing bytes after CBOR');
  return out;
}
