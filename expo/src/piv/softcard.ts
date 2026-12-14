// A PIV card in software, for the browser and the tests. It answers the commands readPivCard sends the way a card
// does over a contactless radio: replies longer than one frame come in pieces behind 61xx, a long command arrives
// chained, and the PIN-protected keys refuse to sign, since nothing has verified a PIN.
import { gzipSync } from 'fflate';
import forge from 'node-forge';

import { concat, readLength, same, tlv, unhex, type Bytes } from '../chip/bytes';
import { ALGORITHM, CARD_AUTH_KEY, OBJECT, PIV_AID, tlvs } from './card';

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

export class SoftPiv {
  private objects = new Map<string, Bytes>();
  private pending: Bytes = new Uint8Array();
  private chained: Bytes = new Uint8Array();
  private selected = false;
  private n: bigint;
  private d: bigint;
  private size: number;
  commands = 0;

  constructor(card: { certificate: Bytes; chuid: Bytes; keyPem: string; compress?: boolean }) {
    const key = forge.pki.privateKeyFromPem(card.keyPem) as forge.pki.rsa.PrivateKey;
    this.n = BigInt('0x' + key.n.toString(16));
    this.d = BigInt('0x' + key.d.toString(16));
    this.size = Math.ceil(key.n.bitLength() / 8);
    const compress = card.compress ?? true;
    const stored = compress ? gzipSync(card.certificate) : card.certificate;
    this.objects.set(hexOf(OBJECT.chuid), tlv(0x53, card.chuid));
    this.objects.set(hexOf(OBJECT.cardAuthCertificate), tlv(0x53, concat(tlv(0x70, stored), tlv(0x71, Uint8Array.of(compress ? 1 : 0)), Uint8Array.of(0xfe, 0x00))));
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

  transceive = async (apdu: Bytes): Promise<Bytes> => {
    this.commands++;
    const [cla, ins, p1, p2] = apdu;
    const lc = apdu.length > 5 ? apdu[4] : 0;
    const body = apdu.subarray(5, 5 + lc);
    if (ins === 0xc0) return this.reply(this.pending);
    if (ins === 0xa4) {
      this.selected = p1 === 0x04 && same(body, PIV_AID);
      return this.selected ? ok(unhex('61114F0600001000010079074F05A000000308')) : status(0x6a82);
    }
    if (!this.selected) return status(0x6985);
    if (ins === 0xcb) {
      const { length, start } = readLength(body, 1);
      const object = this.objects.get(hexOf(body.subarray(start, start + length)));
      return object ? this.reply(object) : status(0x6a82);
    }
    if (ins === 0x87) {
      this.chained = concat(this.chained, body);
      if (cla & 0x10) return status(0x9000);
      const request = this.chained;
      this.chained = new Uint8Array();
      if (p2 !== CARD_AUTH_KEY) return status(0x6982);
      if (p1 !== ALGORITHM.rsa2048) return status(0x6a80);
      const inner = tlvs(tlvs(request).get(0x7c) ?? new Uint8Array());
      const challenge = inner.get(0x81);
      if (!challenge || challenge.length !== this.size) return status(0x6a80);
      const signature = toBytes(modPow(toBig(challenge), this.d, this.n), this.size);
      return this.reply(tlv(0x7c, tlv(0x82, signature)));
    }
    return status(0x6d00);
  };
}
