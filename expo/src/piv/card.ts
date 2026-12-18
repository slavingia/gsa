// Talks to a PIV card (FIPS 201, NIST SP 800-73-4) the way a badge reader at a federal door does: select the PIV
// application, read the two objects any reader may read without a PIN (the CHUID and the Card Authentication
// certificate), and ask the card to sign a fresh random challenge with its Card Authentication key. That key is the
// one SP 800-116 calls PKI-CAK. It never needs the PIN, so this never asks for it, and a wrong try cannot lock the
// card. A DoD CAC answers to the same PIV application.
//
// It is given a function that sends one command and returns the reply with its status word, so it runs the same over
// a phone's NFC radio, a USB reader or the sample card in softcard.ts.
import { gunzipSync } from 'fflate';
import forge from 'node-forge';

import { concat, fromBinary, hex, readLength, tlv, toBinary, unhex, type Bytes } from '../chip/bytes';
import { sha256 } from '../chip/crypto';
import type { Transceive } from '../chip/session';
import { bin, kids, oid, parse } from '../chip/sig';
import { CS2, hostOpen, SM_KEY, type SmSession } from './sm';

export const PIV_AID = unhex('A000000308000010000100');

/** Data object tags (SP 800-73-4, part 1, table 3). */
export const OBJECT = { chuid: unhex('5FC102'), cardAuthCertificate: unhex('5FC101'), pivAuthCertificate: unhex('5FC105'), discovery: unhex('7E'), secureSigner: unhex('5FC122'), pairingCode: unhex('5FC123') };

/** The PIV Authentication key reference, which the card uses only after the PIN. */
export const PIV_AUTH_KEY = 0x9a;
export const PIN_REFERENCE = 0x80;
export const PAIRING_REFERENCE = 0x98;

/** The Card Authentication key reference. */
export const CARD_AUTH_KEY = 0x9e;

/** Algorithm identifiers (SP 800-78-4, table 6-2). */
export const ALGORITHM = { rsa1024: 0x06, rsa2048: 0x07, rsa3072: 0x05, p256: 0x11, p384: 0x14 } as const;

export class PivError extends Error {}

export type Step = 'selecting' | 'identifier' | 'certificate' | 'challenge';

export type PivRead = {
  /** The CHUID as stored, the value of its 0x53 wrapper. */
  chuid: Bytes;
  /** The Card Authentication certificate, unzipped if the card stored it compressed. */
  certificate: Bytes;
  compressed: boolean;
  /** The random challenge, and what was sent to the card to sign: the padded digest for RSA, the digest for ECDSA. */
  challenge: Bytes;
  signed: Bytes;
  algorithm: number;
  /** The card's answer: a raw RSA signature, or a DER ECDSA signature. */
  response: Bytes;
  commands: number;
};

/** A BER-TLV list of single-byte tags, as the PIV data objects use. */
export function tlvs(b: Bytes): Map<number, Bytes> {
  const out = new Map<number, Bytes>();
  let i = 0;
  while (i < b.length) {
    const tag = b[i];
    const { length, start } = readLength(b, i + 1);
    out.set(tag, b.subarray(start, start + length));
    i = start + length;
  }
  return out;
}

/** The value of a single outer TLV, such as the 0x53 around a data object or the 0x7C around an answer. */
function unwrap(b: Bytes, tag: number): Bytes {
  if (b[0] !== tag) throw new PivError(`Expected tag ${tag.toString(16)}, got ${b[0]?.toString(16)}`);
  const { length, start } = readLength(b, 1);
  return b.subarray(start, start + length);
}

const sw = (reply: Bytes) => (reply[reply.length - 2] << 8) | reply[reply.length - 1];

/** Sends a command, collecting a long answer with GET RESPONSE and splitting a long command by command chaining. */
export function channel(send: Transceive) {
  let commands = 0;
  let sm: SmSession | null = null;
  const exchange = async (command: Bytes): Promise<{ data: Bytes; status: number }> => {
    commands++;
    let reply = await send(command);
    let data = reply.subarray(0, reply.length - 2);
    let status = sw(reply);
    while (status >> 8 === 0x61) {
      commands++;
      reply = await send(Uint8Array.of(0x00, 0xc0, 0x00, 0x00, status & 0xff));
      data = concat(data, reply.subarray(0, reply.length - 2));
      status = sw(reply);
    }
    return { data, status };
  };
  const raw = async (ins: number, p1: number, p2: number, body: Bytes, le = true): Promise<{ data: Bytes; status: number }> => {
    const session = sm;
    const field = session ? session.wrapCommand(ins, p1, p2, body, le) : body;
    const base = session ? 0x0c : 0x00;
    const pieces: Bytes[] = [];
    for (let i = 0; i < field.length; i += 255) pieces.push(field.subarray(i, i + 255));
    if (!pieces.length) pieces.push(new Uint8Array());
    let last: { data: Bytes; status: number } = { data: new Uint8Array(), status: 0 };
    for (let i = 0; i < pieces.length; i++) {
      const more = i < pieces.length - 1;
      const head = Uint8Array.of(more ? base | 0x10 : base, ins, p1, p2);
      const length = pieces[i].length ? Uint8Array.of(pieces[i].length) : new Uint8Array();
      last = await exchange(concat(head, length, pieces[i], !more && (le || session) ? Uint8Array.of(0x00) : new Uint8Array()));
      if (more && last.status !== 0x9000) break;
    }
    if (!session) return last;
    if (last.status !== 0x9000) {
      sm = null;
      return { data: new Uint8Array(), status: last.status };
    }
    return session.unwrapResponse(last.data);
  };
  const command = async (ins: number, p1: number, p2: number, body: Bytes, what: string): Promise<Bytes> => {
    const last = await raw(ins, p1, p2, body);
    if (last.status !== 0x9000) throw new PivError(`${what}: the card answered ${last.status.toString(16).toUpperCase()}`);
    return last.data;
  };
  return { command, raw, count: () => commands, secure: (session: SmSession | null) => void (sm = session), secured: () => !!sm };
}

async function getData(c: ReturnType<typeof channel>, tag: Bytes, what: string): Promise<Bytes> {
  return unwrap(await c.command(0xcb, 0x3f, 0xff, tlv(0x5c, tag), what), 0x53);
}

/** The key in a certificate, as the PIV algorithm the card will use with it. */
export function keyAlgorithm(certificate: Bytes): { algorithm: number; bytes: number } {
  const tbs = kids(kids(parse(toBinary(certificate)))[0]);
  const at = tbs[0].tagClass === forge.asn1.Class.CONTEXT_SPECIFIC ? 1 : 0;
  const spki = tbs[at + 5];
  const [alg, params] = kids(kids(spki)[0]);
  if (oid(alg) === '1.2.840.113549.1.1.1') {
    const modulus = fromBinary(bin(kids(parse(bin(kids(spki)[1]).slice(1)))[0]));
    const bytes = modulus[0] === 0 ? modulus.length - 1 : modulus.length;
    const algorithm = bytes === 128 ? ALGORITHM.rsa1024 : bytes === 256 ? ALGORITHM.rsa2048 : bytes === 384 ? ALGORITHM.rsa3072 : 0;
    if (!algorithm) throw new PivError(`An RSA key of ${bytes * 8} bits is not a PIV key size`);
    return { algorithm, bytes };
  }
  if (oid(alg) === '1.2.840.10045.2.1') {
    const curve = oid(params);
    if (curve === '1.2.840.10045.3.1.7') return { algorithm: ALGORITHM.p256, bytes: 32 };
    if (curve === '1.3.132.0.34') return { algorithm: ALGORITHM.p384, bytes: 48 };
    throw new PivError(`The curve ${curve} is not a PIV curve`);
  }
  throw new PivError('The card certificate holds neither an RSA nor an elliptic curve key');
}

const SHA256_INFO = unhex('3031300d060960864801650304020105000420');

/** EMSA-PKCS1-v1_5 over SHA-256 of the challenge, the block an RSA card signs raw. */
export function pkcs1Block(challenge: Bytes, bytes: number): Bytes {
  const info = concat(SHA256_INFO, sha256(challenge));
  return concat(Uint8Array.of(0x00, 0x01), new Uint8Array(bytes - 3 - info.length).fill(0xff), Uint8Array.of(0x00), info);
}

function sha384(data: Bytes): Bytes {
  return fromBinary(forge.md.sha384.create().update(toBinary(data)).digest().getBytes());
}

type Channel = ReturnType<typeof channel>;

async function storedCertificate(c: Channel, tag: Bytes, what: string): Promise<{ certificate: Bytes; compressed: boolean }> {
  const stored = tlvs(await getData(c, tag, what));
  const held = stored.get(0x70);
  if (!held) throw new PivError(`${what}: the card holds none`);
  const compressed = !!((stored.get(0x71)?.[0] ?? 0) & 0x01);
  return { certificate: compressed ? gunzipSync(held) : held, compressed };
}

async function sign(c: Channel, key: number, certificate: Bytes, challenge: Bytes) {
  const { algorithm, bytes } = keyAlgorithm(certificate);
  const signed = algorithm === ALGORITHM.p384 ? sha384(challenge) : algorithm === ALGORITHM.p256 ? sha256(challenge) : pkcs1Block(challenge, bytes);
  const request = tlv(0x7c, concat(Uint8Array.of(0x82, 0x00), tlv(0x81, signed)));
  const answer = tlvs(unwrap(await c.command(0x87, algorithm, key, request, 'Asking the card to sign a challenge'), 0x7c));
  const response = answer.get(0x82);
  if (!response) throw new PivError('The card did not sign the challenge');
  return { signed, algorithm, response };
}

export async function readPivCard(send: Transceive, random: (n: number) => Bytes, onStep?: (step: Step) => void): Promise<PivRead> {
  const c = channel(send);
  onStep?.('selecting');
  await c.command(0xa4, 0x04, 0x00, PIV_AID, 'Selecting the PIV application');
  onStep?.('identifier');
  const chuid = await getData(c, OBJECT.chuid, 'Reading the card identifier');
  onStep?.('certificate');
  const { certificate, compressed } = await storedCertificate(c, OBJECT.cardAuthCertificate, 'Reading the card authentication certificate');
  onStep?.('challenge');
  const challenge = random(32);
  return { chuid, certificate, compressed, challenge, ...(await sign(c, CARD_AUTH_KEY, certificate, challenge)), commands: c.count() };
}

/** What the card says about its PIN and whether it offers the virtual contact interface over the radio. */
export type Discovery = { present: boolean; vci: boolean; pairingNeeded: boolean };

async function discover(c: Channel): Promise<Discovery> {
  const reply = await c.raw(0xcb, 0x3f, 0xff, tlv(0x5c, OBJECT.discovery));
  if (reply.status !== 0x9000 || reply.data[0] !== 0x7e) return { present: false, vci: false, pairingNeeded: false };
  const inner = unwrap(reply.data, 0x7e);
  let policy: Bytes | undefined;
  for (let i = 0; i < inner.length; ) {
    const two = (inner[i] & 0x1f) === 0x1f;
    const { length, start } = readLength(inner, i + (two ? 2 : 1));
    if (two && inner[i] === 0x5f && inner[i + 1] === 0x2f) policy = inner.subarray(start, start + length);
    i = start + length;
  }
  const first = policy?.[0] ?? 0;
  return { present: true, vci: !!(first & 0x08), pairingNeeded: !!(first & 0x08) && !(first & 0x04) };
}

export type PinWhy = 'no-vci' | 'pairing';

/** The card will not take its PIN this way. `why` says what it would take. */
export class PinUnavailable extends PivError {
  constructor(public why: PinWhy) {
    super(why === 'pairing' ? 'This card wants its pairing code before its PIN' : 'This card takes its PIN only through a reader');
  }
}

export type Tries = { state: 'open'; left: number } | { state: 'verified' } | { state: 'blocked' };
export type PinAnswer = { ok: true } | { ok: false; left: number; blocked: boolean };

export type PinRead = {
  route: 'contact' | 'vci';
  certificate: Bytes;
  challenge: Bytes;
  signed: Bytes;
  algorithm: number;
  response: Bytes;
  /** Over the radio: the card's secure messaging certificate and the certificate of whoever signed it. */
  secure?: { cvc: Bytes; signer: Bytes };
};

export function pinBlock(pin: string): Bytes {
  if (!/^\d{6,8}$/.test(pin)) throw new PivError('A PIV PIN is 6 to 8 digits');
  const block = new Uint8Array(8).fill(0xff);
  for (let i = 0; i < pin.length; i++) block[i] = pin.charCodeAt(i);
  return block;
}

function triesFrom(status: number): Tries {
  if (status === 0x9000) return { state: 'verified' };
  if (status === 0x6983) return { state: 'blocked' };
  if (status >> 4 === 0x63c) return status & 0x0f ? { state: 'open', left: status & 0x0f } : { state: 'blocked' };
  throw new PivError(`Asking how many tries are left: the card answered ${status.toString(16).toUpperCase()}`);
}

/**
 * Opens the card for its PIN: through a reader's contacts as it is, or over the radio through the virtual contact
 * interface, which first sets up secure messaging with the card's own key (SP 800-73-5, part 2, section 4). It asks
 * the card how many tries are left without spending one, and sends a PIN only when `verify` is called.
 */
export async function openForPin(send: Transceive, random: (n: number) => Bytes, options: { contact: boolean; pairingCode?: string }) {
  const c = channel(send);
  await c.command(0xa4, 0x04, 0x00, PIV_AID, 'Selecting the PIV application');
  let secure: PinRead['secure'];
  if (!options.contact) {
    const found = await discover(c);
    if (!found.vci) throw new PinUnavailable('no-vci');
    if (found.pairingNeeded && !options.pairingCode) throw new PinUnavailable('pairing');
    const signer = (await storedCertificate(c, OBJECT.secureSigner, 'Reading the secure messaging signer')).certificate;
    const host = hostOpen(random);
    const answer = tlvs(unwrap(await c.command(0x87, CS2, SM_KEY, host.request, 'Setting up secure messaging'), 0x7c)).get(0x82);
    if (!answer) throw new PivError('The card did not set up secure messaging');
    const opened = host.finish(answer);
    c.secure(opened.session);
    secure = { cvc: opened.cvc, signer };
    if (found.pairingNeeded) {
      if (!/^\d{8}$/.test(options.pairingCode!)) throw new PivError('A pairing code is 8 digits');
      const paired = await c.raw(0x20, 0x00, PAIRING_REFERENCE, Uint8Array.from(options.pairingCode!, (ch) => ch.charCodeAt(0)), false);
      if (paired.status !== 0x9000) throw new PinUnavailable('pairing');
    }
  }
  const route: PinRead['route'] = options.contact ? 'contact' : 'vci';
  const tries = async (): Promise<Tries> => triesFrom((await c.raw(0x20, 0x00, PIN_REFERENCE, new Uint8Array(), false)).status);
  let state = await tries();
  return {
    route,
    tries: () => state,
    async verify(pin: string): Promise<PinAnswer> {
      if (state.state !== 'open') throw new PivError(state.state === 'blocked' ? 'The card is blocked' : 'The PIN is already verified');
      const block = pinBlock(pin);
      let status: number;
      try {
        status = (await c.raw(0x20, 0x00, PIN_REFERENCE, block, false)).status;
      } finally {
        block.fill(0);
      }
      if (status === 0x9000) {
        state = { state: 'verified' };
        return { ok: true };
      }
      state = triesFrom(status);
      if (state.state === 'verified') throw new PivError('The card gave no clear answer');
      return { ok: false, left: state.state === 'open' ? state.left : 0, blocked: state.state === 'blocked' };
    },
    async authenticate(given?: Bytes): Promise<PinRead> {
      if (state.state !== 'verified') throw new PivError('The PIN has not been verified');
      const { certificate } = await storedCertificate(c, OBJECT.pivAuthCertificate, 'Reading the PIV authentication certificate');
      const challenge = given ?? random(32);
      return { route, certificate, challenge, ...(await sign(c, PIV_AUTH_KEY, certificate, challenge)), secure };
    },
  };
}

export type PinSession = Awaited<ReturnType<typeof openForPin>>;

export { hex };
