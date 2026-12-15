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

export const PIV_AID = unhex('A000000308000010000100');

/** Data object tags (SP 800-73-4, part 1, table 3). */
export const OBJECT = { chuid: unhex('5FC102'), cardAuthCertificate: unhex('5FC101') };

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
  const command = async (ins: number, p1: number, p2: number, body: Bytes, what: string): Promise<Bytes> => {
    const pieces: Bytes[] = [];
    for (let i = 0; i < body.length; i += 255) pieces.push(body.subarray(i, i + 255));
    if (!pieces.length) pieces.push(new Uint8Array());
    let last: { data: Bytes; status: number } = { data: new Uint8Array(), status: 0 };
    for (let i = 0; i < pieces.length; i++) {
      const more = i < pieces.length - 1;
      const head = Uint8Array.of(more ? 0x10 : 0x00, ins, p1, p2, pieces[i].length);
      last = await exchange(concat(head, pieces[i], more ? new Uint8Array() : Uint8Array.of(0x00)));
      if (more && last.status !== 0x9000) break;
    }
    if (last.status !== 0x9000) throw new PivError(`${what}: the card answered ${last.status.toString(16).toUpperCase()}`);
    return last.data;
  };
  return { command, count: () => commands };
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

export async function readPivCard(send: Transceive, random: (n: number) => Bytes, onStep?: (step: Step) => void): Promise<PivRead> {
  const c = channel(send);
  onStep?.('selecting');
  await c.command(0xa4, 0x04, 0x00, PIV_AID, 'Selecting the PIV application');
  onStep?.('identifier');
  const chuid = await getData(c, OBJECT.chuid, 'Reading the card identifier');
  onStep?.('certificate');
  const stored = tlvs(await getData(c, OBJECT.cardAuthCertificate, 'Reading the card authentication certificate'));
  const raw = stored.get(0x70);
  if (!raw) throw new PivError('The card has no Card Authentication certificate');
  const compressed = (stored.get(0x71)?.[0] ?? 0) & 0x01;
  const certificate = compressed ? gunzipSync(raw) : raw;
  const { algorithm, bytes } = keyAlgorithm(certificate);
  onStep?.('challenge');
  const challenge = random(32);
  const signed = algorithm === ALGORITHM.p384 ? sha384(challenge) : algorithm === ALGORITHM.p256 ? sha256(challenge) : pkcs1Block(challenge, bytes);
  const request = tlv(0x7c, concat(Uint8Array.of(0x82, 0x00), tlv(0x81, signed)));
  const answer = tlvs(unwrap(await c.command(0x87, algorithm, CARD_AUTH_KEY, request, 'Asking the card to sign a challenge'), 0x7c));
  const response = answer.get(0x82);
  if (!response) throw new PivError('The card did not sign the challenge');
  return { chuid, certificate, compressed: !!compressed, challenge, signed, algorithm, response, commands: c.count() };
}

export { hex };
