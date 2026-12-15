import { concat, type Bytes } from './cbor';

export const TNF = { wellKnown: 1, mime: 2, external: 4 } as const;

export type NdefRecord = { tnf: number; type: string; id: string; payload: Bytes };

const text = (b: Bytes) => String.fromCharCode(...b);
const bytes = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0) & 0xff);

export function parseNdef(message: Bytes): NdefRecord[] {
  const out: NdefRecord[] = [];
  let at = 0;
  const take = (n: number) => {
    if (at + n > message.length) throw new Error('The NFC message is cut short');
    const part = message.slice(at, at + n);
    at += n;
    return part;
  };
  while (at < message.length) {
    const flags = take(1)[0];
    if (flags & 0x20) throw new Error('Chunked NFC records are not supported');
    const typeLength = take(1)[0];
    const short = (flags & 0x10) !== 0;
    const lengthBytes = take(short ? 1 : 4);
    const payloadLength = short ? lengthBytes[0] : ((lengthBytes[0] << 24) | (lengthBytes[1] << 16) | (lengthBytes[2] << 8) | lengthBytes[3]) >>> 0;
    const idLength = flags & 0x08 ? take(1)[0] : 0;
    const type = text(take(typeLength));
    const id = text(take(idLength));
    out.push({ tnf: flags & 0x07, type, id, payload: take(payloadLength) });
    if (flags & 0x40) break;
  }
  return out;
}

export function buildNdef(records: NdefRecord[]): Bytes {
  return concat(
    ...records.map((r, i) => {
      const short = r.payload.length < 256;
      const flags = (i === 0 ? 0x80 : 0) | (i === records.length - 1 ? 0x40 : 0) | (short ? 0x10 : 0) | (r.id ? 0x08 : 0) | r.tnf;
      const n = r.payload.length;
      const length = short ? [n] : [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
      return concat(Uint8Array.from([flags, r.type.length, ...length, ...(r.id ? [r.id.length] : [])]), bytes(r.type), bytes(r.id), r.payload);
    }),
  );
}

export const ascii = bytes;
export const fromAscii = text;
