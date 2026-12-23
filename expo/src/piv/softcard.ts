// A PIV card in software, for the browser and the tests. It answers the commands readPivCard sends the way a card
// does over a contactless radio: replies longer than one frame come in pieces behind 61xx, a long command arrives
// chained, and the PIN-protected keys refuse to sign, since nothing has verified a PIN.
import { gzipSync } from 'fflate';
import forge from 'node-forge';

import { concat, readLength, same, tlv, unhex, type Bytes } from '../chip/bytes';
import { randomBytes } from '../chip/crypto';
import { ALGORITHM, CARD_AUTH_KEY, OBJECT, PAIRING_REFERENCE, PIN_REFERENCE, PIV_AID, PIV_AUTH_KEY, tlvs } from './card';
import { cardOpen, CS2, SM_KEY, SmError, type SmSession } from './sm';

const FRAME = 256;

const hexOf = (b: Bytes) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

function modPow(base: bigint, exponent: bigint, modulus: bigint): bigint {
  let result = 1n;
  base %= modulus;
  while (exponent > 0n) {
    if (exponent & 1n) result = (result * base) % modulus;
    base = (base * base) % modulus;
    exponent >>= 1n;
  }
  return result;
}

const toBig = (b: Bytes) => BigInt('0x' + (Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('') || '0'));

function toBytes(n: bigint, length: number): Bytes {
  const h = n.toString(16).padStart(length * 2, '0');
  return unhex(h);
}

const ok = (data: Bytes = new Uint8Array()) => concat(data, Uint8Array.of(0x90, 0x00));
const status = (sw: number) => Uint8Array.of(sw >> 8, sw & 0xff);

type RsaKey = { n: bigint; d: bigint; size: number };

function rsaKey(pem: string): RsaKey {
  const key = forge.pki.privateKeyFromPem(pem) as forge.pki.rsa.PrivateKey;
  return { n: BigInt('0x' + key.n.toString(16)), d: BigInt('0x' + key.d.toString(16)), size: Math.ceil(key.n.bitLength() / 8) };
}

export type SoftCard = {
  certificate: Bytes;
  chuid: Bytes;
  keyPem: string;
  compress?: boolean;
  /** The PIV Authentication certificate and key, used only after the PIN. */
  auth?: { certificate: Bytes; keyPem: string };
  pin?: string;
  tries?: number;
  /** The card's secure messaging key and certificate, and the certificate of the signer of that certificate. */
  secure?: { key: Bytes; cvc: Bytes; signer: Bytes };
  /** Whether the card offers the virtual contact interface over the radio, and whether it wants a pairing code first. */
  vci?: boolean;
  pairingCode?: string;
  /** True when the card sits in a reader's contacts, false when it is held to a radio. */
  contact?: boolean;
};

const ALWAYS = [OBJECT.chuid, OBJECT.cardAuthCertificate, OBJECT.discovery, OBJECT.secureSigner].map(hexOf);

export class SoftPiv {
  private objects = new Map<string, Bytes>();
  private pending: Bytes = new Uint8Array();
  private chained: Bytes = new Uint8Array();
  private selected = false;
  private keys = new Map<number, RsaKey>();
  private pin?: string;
  private left: number;
  private verified = false;
  private paired = false;
  private session: SmSession | null = null;
  commands = 0;
  /** Every command as it arrived, so a test can look for what must never cross in the clear. */
  seen: Bytes[] = [];

  constructor(private card: SoftCard) {
    this.keys.set(CARD_AUTH_KEY, rsaKey(card.keyPem));
    if (card.auth) this.keys.set(PIV_AUTH_KEY, rsaKey(card.auth.keyPem));
    this.pin = card.pin;
    this.left = card.tries ?? 5;
    const compress = card.compress ?? true;
    const held = (certificate: Bytes) => tlv(0x53, concat(tlv(0x70, compress ? gzipSync(certificate) : certificate), tlv(0x71, Uint8Array.of(compress ? 1 : 0)), Uint8Array.of(0xfe, 0x00)));
    this.objects.set(hexOf(OBJECT.chuid), tlv(0x53, card.chuid));
    this.objects.set(hexOf(OBJECT.cardAuthCertificate), held(card.certificate));
    if (card.auth) this.objects.set(hexOf(OBJECT.pivAuthCertificate), held(card.auth.certificate));
    if (card.secure) {
      this.objects.set(hexOf(OBJECT.secureSigner), tlv(0x53, concat(tlv(0x70, card.secure.signer), tlv(0x71, Uint8Array.of(0)), Uint8Array.of(0xfe, 0x00))));
      const policy = 0x40 | (card.vci ? 0x08 : 0) | (card.vci && !card.pairingCode ? 0x04 : 0);
      this.objects.set(hexOf(OBJECT.discovery), tlv(0x7e, concat(tlv(0x4f, PIV_AID), Uint8Array.of(0x5f, 0x2f, 0x02, policy, 0x00))));
    }
    if (card.pairingCode) this.objects.set(hexOf(OBJECT.pairingCode), tlv(0x53, concat(tlv(0x99, Uint8Array.from(card.pairingCode, (ch) => ch.charCodeAt(0))), Uint8Array.of(0xfe, 0x00))));
  }

  get triesLeft() {
    return this.left;
  }

  /** Sends what is left of a long reply, one frame at a time. */
  private reply(data: Bytes): Bytes {
    if (data.length <= FRAME) {
      this.pending = new Uint8Array();
      return ok(data);
    }
    this.pending = data.subarray(FRAME);
    return concat(data.subarray(0, FRAME), Uint8Array.of(0x61, Math.min(this.pending.length, FRAME) & 0xff));
  }

  private virtualContact(secured: boolean) {
    return secured && !!this.card.vci && (this.paired || !this.card.pairingCode);
  }

  private run(ins: number, p1: number, p2: number, body: Bytes, secured: boolean): { data?: Bytes; status: number } {
    const wired = !!this.card.contact || this.virtualContact(secured);
    if (ins === 0xcb) {
      const { length, start } = readLength(body, 1);
      const name = hexOf(body.subarray(start, start + length));
      const object = this.objects.get(name);
      if (!object) return { status: 0x6a82 };
      if (!ALWAYS.includes(name) && !wired) return { status: 0x6982 };
      if (name === hexOf(OBJECT.pairingCode) && !this.verified) return { status: 0x6982 };
      return { data: object, status: 0x9000 };
    }
    if (ins === 0x20 && p2 === PAIRING_REFERENCE) {
      if (!secured || !this.card.pairingCode) return { status: 0x6982 };
      this.paired = same(body, Uint8Array.from(this.card.pairingCode, (ch) => ch.charCodeAt(0)));
      return { status: this.paired ? 0x9000 : 0x6300 };
    }
    if (ins === 0x20 && p2 === PIN_REFERENCE) {
      if (!this.pin) return { status: 0x6a88 };
      if (!wired) return { status: 0x6982 };
      if (!this.left) return { status: 0x6983 };
      if (!body.length) return { status: this.verified ? 0x9000 : 0x63c0 | this.left };
      const digits = body.findIndex((b) => b === 0xff);
      const count = digits < 0 ? body.length : digits;
      if (body.length !== 8 || count < 6 || !body.subarray(0, count).every((b) => b >= 0x30 && b <= 0x39) || !body.subarray(count).every((b) => b === 0xff)) return { status: 0x6a80 };
      if (String.fromCharCode(...body.subarray(0, count)) === this.pin) {
        this.verified = true;
        return { status: 0x9000 };
      }
      this.verified = false;
      this.left--;
      return { status: this.left ? 0x63c0 | this.left : 0x6983 };
    }
    if (ins === 0x87) {
      const key = this.keys.get(p2);
      if (!key) return { status: 0x6a88 };
      if (p2 !== CARD_AUTH_KEY && !(wired && this.verified)) return { status: 0x6982 };
      if (p1 !== ALGORITHM.rsa2048) return { status: 0x6a80 };
      const challenge = tlvs(tlvs(body).get(0x7c) ?? new Uint8Array()).get(0x81);
      if (!challenge || challenge.length !== key.size) return { status: 0x6a80 };
      return { data: tlv(0x7c, tlv(0x82, toBytes(modPow(toBig(challenge), key.d, key.n), key.size))), status: 0x9000 };
    }
    return { status: 0x6d00 };
  }

  transceive = async (apdu: Bytes): Promise<Bytes> => {
    this.commands++;
    this.seen.push(apdu.slice());
    const [cla, ins, p1, p2] = apdu;
    const lc = apdu.length > 5 ? apdu[4] : 0;
    const body = apdu.subarray(5, 5 + lc);
    if (ins === 0xc0) return this.reply(this.pending);
    if (ins === 0xa4) {
      this.selected = p1 === 0x04 && same(body, PIV_AID);
      this.verified = false;
      this.paired = false;
      this.session = null;
      return this.selected ? ok(unhex('61114F0600001000010079074F05A000000308')) : status(0x6a82);
    }
    if (!this.selected) return status(0x6985);
    this.chained = concat(this.chained, body);
    if (cla & 0x10) return status(0x9000);
    const whole = this.chained;
    this.chained = new Uint8Array();
    if ((cla & 0x0c) !== 0x0c) {
      if (ins === 0x87 && p2 === SM_KEY) {
        if (!this.card.secure || p1 !== CS2) return status(0x6a86);
        const host = tlvs(tlvs(whole).get(0x7c) ?? new Uint8Array()).get(0x81);
        const opened = host ? cardOpen(this.card.secure.key, this.card.secure.cvc, host, randomBytes) : null;
        if (!opened) return status(0x6a80);
        this.session = opened.session;
        return this.reply(tlv(0x7c, tlv(0x82, opened.answer)));
      }
      const plain = this.run(ins, p1, p2, whole, false);
      return plain.status === 0x9000 ? this.reply(plain.data ?? new Uint8Array()) : status(plain.status);
    }
    if (!this.session) return status(0x6882);
    try {
      const { data } = this.session.unwrapCommand(ins, p1, p2, whole);
      const result = this.run(ins, p1, p2, data, true);
      return this.reply(this.session.wrapResponse(result.status === 0x9000 ? result.data ?? new Uint8Array() : new Uint8Array(), result.status));
    } catch (e) {
      this.session = null;
      return status(e instanceof SmError ? 0x6988 : 0x6f00);
    }
  };
}
