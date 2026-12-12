// Opening a session with a passport chip and talking over it. Basic Access Control proves the reader has seen
// the photo page and agrees fresh session keys. After that every command and answer is encrypted and carries a
// MAC, with a counter that goes up by one each way (ICAO Doc 9303, Part 11, sections 4.3 and 9.8).
import { concat, hex, readLength, same, tlv, xor, type Bytes } from './bytes';
import { decrypt3des, deriveKey, encrypt3des, mac, pad, randomBytes, unpad } from './crypto';
import { accessKeys } from './mrz';

/** Sends one command to the chip and returns its answer, status word included. */
export type Transceive = (command: Bytes) => Promise<Bytes>;

export class ChipError extends Error {
  constructor(
    message: string,
    public status?: number,
  ) {
    super(message);
  }
}

export const statusOf = (response: Bytes) => (response[response.length - 2] << 8) | response[response.length - 1];

function expectOk(response: Bytes, doing: string) {
  const status = statusOf(response);
  if (status !== 0x9000) throw new ChipError(`${doing}: the chip answered ${status.toString(16).toUpperCase().padStart(4, '0')}`, status);
  return response.subarray(0, response.length - 2);
}

export const AID = Uint8Array.of(0xa0, 0x00, 0x00, 0x02, 0x47, 0x10, 0x01);

export type Session = { ksEnc: Bytes; ksMac: Bytes; ssc: Bytes };

function increment(ssc: Bytes) {
  for (let i = ssc.length - 1; i >= 0; i--) {
    ssc[i] = (ssc[i] + 1) & 0xff;
    if (ssc[i] !== 0) break;
  }
}

/** What the reader sends to authenticate, and how it reads the chip's reply. Split out so it can be checked against ICAO's worked example. */
export function buildAuthentication(kEnc: Bytes, kMac: Bytes, rndIc: Bytes, rndIfd: Bytes, kIfd: Bytes) {
  const eIfd = encrypt3des(kEnc, concat(rndIfd, rndIc, kIfd));
  return concat(eIfd, mac(kMac, pad(eIfd)));
}

export function finishAuthentication(kEnc: Bytes, kMac: Bytes, rndIc: Bytes, rndIfd: Bytes, kIfd: Bytes, reply: Bytes): Session {
  if (reply.length !== 40) throw new ChipError('The chip’s reply to authentication has the wrong length');
  const eIc = reply.subarray(0, 32);
  if (!same(mac(kMac, pad(eIc)), reply.subarray(32))) throw new ChipError('The chip’s reply failed its MAC');
  const r = decrypt3des(kEnc, eIc);
  if (!same(r.subarray(0, 8), rndIc) || !same(r.subarray(8, 16), rndIfd)) throw new ChipError('The chip did not return the reader’s challenge');
  const seed = xor(kIfd, r.subarray(16, 32));
  return { ksEnc: deriveKey(seed, 1), ksMac: deriveKey(seed, 2), ssc: concat(rndIc.subarray(4), rndIfd.subarray(4)) };
}

/** Selects the passport application and runs Basic Access Control with the key from the photo page. */
export async function basicAccessControl(send: Transceive, mrzInformation: string, random: (n: number) => Bytes = randomBytes): Promise<Session> {
  expectOk(await send(concat(Uint8Array.of(0x00, 0xa4, 0x04, 0x0c, AID.length), AID)), 'Selecting the passport application');
  const { kEnc, kMac } = accessKeys(mrzInformation);
  const rndIc = expectOk(await send(Uint8Array.of(0x00, 0x84, 0x00, 0x00, 0x08)), 'Asking for a challenge');
  const rndIfd = random(8);
  const kIfd = random(16);
  const command = concat(Uint8Array.of(0x00, 0x82, 0x00, 0x00, 0x28), buildAuthentication(kEnc, kMac, rndIc, rndIfd, kIfd), Uint8Array.of(0x28));
  const response = await send(command);
  if (statusOf(response) !== 0x9000) throw new ChipError('The chip refused the key. The document number, birth date or expiry date is wrong.', statusOf(response));
  return finishAuthentication(kEnc, kMac, rndIc, rndIfd, kIfd, response.subarray(0, response.length - 2));
}

/** Wraps a plain command for secure messaging. `le` is the expected answer length, for a command that reads. */
export function protect(session: Session, header: Bytes, data?: Bytes, le?: number): Bytes {
  const masked = Uint8Array.of(header[0] | 0x0c, header[1], header[2], header[3]);
  // A command with an odd instruction byte carries its data in object 85, with no padding marker in front.
  const odd = (header[1] & 1) === 1;
  const sealed = data?.length ? encrypt3des(session.ksEnc, pad(data)) : null;
  const do87 = sealed ? (odd ? tlv(0x85, sealed) : tlv(0x87, concat(Uint8Array.of(0x01), sealed))) : new Uint8Array(0);
  const do97 = le === undefined ? new Uint8Array(0) : Uint8Array.of(0x97, 0x01, le);
  increment(session.ssc);
  const cc = mac(session.ksMac, pad(concat(session.ssc, pad(masked), do87, do97)));
  const body = concat(do87, do97, tlv(0x8e, cc));
  return concat(masked, Uint8Array.of(body.length), body, Uint8Array.of(0x00));
}

/** Checks and unwraps a protected answer. Returns the data and the status word the chip put inside it. */
export function unprotect(session: Session, response: Bytes): { data: Bytes; status: number } {
  const outer = statusOf(response);
  if (response.length === 2) throw new ChipError(`The chip dropped the secure session (${outer.toString(16).toUpperCase()})`, outer);
  const body = response.subarray(0, response.length - 2);
  let at = 0;
  let do87: Bytes | null = null;
  let do99: Bytes | null = null;
  let cc: Bytes | null = null;
  let macEnd = 0;
  while (at < body.length) {
    const tag = body[at];
    const { length, start } = readLength(body, at + 1);
    const whole = body.subarray(at, start + length);
    if (tag === 0x87 || tag === 0x85) do87 = whole;
    else if (tag === 0x99) do99 = whole;
    else if (tag === 0x8e) cc = body.subarray(start, start + length);
    if (tag !== 0x8e) macEnd = start + length;
    at = start + length;
  }
  if (!do99 || !cc) throw new ChipError('The chip’s answer is not protected');
  increment(session.ssc);
  if (!same(mac(session.ksMac, pad(concat(session.ssc, body.subarray(0, macEnd)))), cc)) throw new ChipError(`The chip’s answer failed its MAC (${hex(cc)})`);
  let data: Bytes = new Uint8Array(0);
  if (do87) {
    const { length, start } = readLength(do87, 1);
    data = unpad(decrypt3des(session.ksEnc, do87.subarray(do87[0] === 0x87 ? start + 1 : start, start + length)));
  }
  return { data, status: (do99[2] << 8) | do99[3] };
}

async function exchange(send: Transceive, session: Session, header: Bytes, data: Bytes | undefined, le: number | undefined, doing: string): Promise<Bytes> {
  const { data: answer, status } = unprotect(session, await send(protect(session, header, data, le)));
  if (status !== 0x9000) throw new ChipError(`${doing}: the chip answered ${status.toString(16).toUpperCase().padStart(4, '0')}`, status);
  return answer;
}

const CHUNK = 0xa0;

/** Past this offset a plain read cannot say where to start, so the read with an odd instruction byte is used. */
const FAR = 0x8000;

async function readAt(send: Transceive, session: Session, offset: number, want: number): Promise<Bytes> {
  if (offset < FAR) return exchange(send, session, Uint8Array.of(0x00, 0xb0, offset >> 8, offset & 0xff), undefined, want, 'Reading a file');
  const where = tlv(0x54, Uint8Array.of((offset >> 16) & 0xff, (offset >> 8) & 0xff, offset & 0xff));
  const wrapped = await exchange(send, session, Uint8Array.of(0x00, 0xb1, 0x00, 0x00), where, Math.min(0xff, want + 4), 'Reading a file');
  if (wrapped[0] !== 0x53) throw new ChipError('The chip’s answer to a far read is not wrapped as expected');
  const { length, start } = readLength(wrapped, 1);
  return wrapped.subarray(start, start + length);
}

/** Reads one whole file from the chip: its first bytes say how long it is, then the rest comes in pieces. */
export async function readFile(send: Transceive, session: Session, fileId: number, onProgress?: (have: number, total: number) => void): Promise<Bytes> {
  await exchange(send, session, Uint8Array.of(0x00, 0xa4, 0x02, 0x0c), Uint8Array.of(fileId >> 8, fileId & 0xff), undefined, 'Selecting a file');
  const head = await exchange(send, session, Uint8Array.of(0x00, 0xb0, 0x00, 0x00), undefined, 4, 'Reading a file');
  const { length, start } = readLength(head, 1);
  const total = start + length;
  const parts: Bytes[] = [head];
  let have = head.length;
  while (have < total) {
    const want = Math.min(CHUNK, total - have);
    const part = await readAt(send, session, have, want);
    if (!part.length) throw new ChipError('The chip stopped sending a file part way through');
    parts.push(part);
    have += part.length;
    onProgress?.(Math.min(have, total), total);
  }
  return concat(...parts).subarray(0, total);
}

export const FILE = { com: 0x011e, dg1: 0x0101, dg2: 0x0102, sod: 0x011d } as const;
