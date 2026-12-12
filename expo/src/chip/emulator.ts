// A passport chip in software, so the reader can be run and tested with no hardware. It speaks the chip's side
// of the protocol: it hands out a challenge, checks the reader's key, and then answers only protected commands.
import { concat, readLength, same, tlv, xor, type Bytes } from './bytes';
import { decrypt3des, deriveKey, encrypt3des, mac, pad, randomBytes, unpad } from './crypto';
import { accessKeys } from './mrz';
import { AID, type Session, type Transceive } from './session';

const sw = (status: number) => Uint8Array.of(status >> 8, status & 0xff);

export class SoftChip {
  private applet = false;
  private challenge: Bytes | null = null;
  private session: Session | null = null;
  private selected: Bytes | null = null;
  /** How many commands it has been sent, and how many of those were protected. */
  commands = 0;
  protectedCommands = 0;

  constructor(
    private files: Record<number, Bytes>,
    private mrzInformation: string,
    private random: (n: number) => Bytes = randomBytes,
  ) {}

  transceive: Transceive = async (command) => {
    this.commands += 1;
    return this.answer(command);
  };

  private answer(c: Bytes): Bytes {
    const [cla, ins, p1, p2] = c;
    if (cla === 0x00 && ins === 0xa4 && p1 === 0x04) {
      this.applet = same(c.subarray(5, 5 + c[4]), AID);
      this.session = null;
      return sw(this.applet ? 0x9000 : 0x6a82);
    }
    if (!this.applet) return sw(0x6985);
    if (cla === 0x00 && ins === 0x84) {
      this.challenge = this.random(8);
      return concat(this.challenge, sw(0x9000));
    }
    if (cla === 0x00 && ins === 0x82) return this.authenticate(c.subarray(5, 5 + c[4]));
    if (cla === 0x0c && this.session) return this.secure(c, ins, p1, p2);
    this.session = null;
    return sw(0x6982);
  }

  private authenticate(data: Bytes): Bytes {
    const rndIc = this.challenge;
    this.challenge = null;
    if (!rndIc || data.length !== 40) return sw(0x6985);
    const { kEnc, kMac } = accessKeys(this.mrzInformation);
    if (!same(mac(kMac, pad(data.subarray(0, 32))), data.subarray(32))) return sw(0x6300);
    const s = decrypt3des(kEnc, data.subarray(0, 32));
    const rndIfd = s.subarray(0, 8);
    if (!same(s.subarray(8, 16), rndIc)) return sw(0x6300);
    const kIc = this.random(16);
    const eIc = encrypt3des(kEnc, concat(rndIc, rndIfd, kIc));
    const seed = xor(s.subarray(16, 32), kIc);
    this.session = { ksEnc: deriveKey(seed, 1), ksMac: deriveKey(seed, 2), ssc: concat(rndIc.subarray(4), rndIfd.subarray(4)) };
    return concat(eIc, mac(kMac, pad(eIc)), sw(0x9000));
  }

  private bump() {
    const ssc = this.session!.ssc;
    for (let i = ssc.length - 1; i >= 0; i--) {
      ssc[i] = (ssc[i] + 1) & 0xff;
      if (ssc[i] !== 0) break;
    }
  }

  private secure(c: Bytes, ins: number, p1: number, p2: number): Bytes {
    const session = this.session!;
    const body = c.subarray(5, 5 + c[4]);
    let at = 0;
    let data: Bytes = new Uint8Array(0);
    let le = 0;
    let cc: Bytes | null = null;
    let macEnd = 0;
    while (at < body.length) {
      const tag = body[at];
      const { length, start } = readLength(body, at + 1);
      const value = body.subarray(start, start + length);
      if (tag === 0x87) data = unpad(decrypt3des(session.ksEnc, value.subarray(1)));
      else if (tag === 0x85) data = unpad(decrypt3des(session.ksEnc, value));
      else if (tag === 0x97) le = value[0];
      else if (tag === 0x8e) cc = value;
      if (tag !== 0x8e) macEnd = start + length;
      at = start + length;
    }
    this.bump();
    if (!cc || !same(mac(session.ksMac, pad(concat(session.ssc, pad(c.subarray(0, 4)), body.subarray(0, macEnd)))), cc)) {
      this.session = null;
      return sw(0x6988);
    }
    this.protectedCommands += 1;
    let out: Bytes = new Uint8Array(0);
    let status = 0x9000;
    if (ins === 0xa4) {
      this.selected = this.files[(data[0] << 8) | data[1]] ?? null;
      if (!this.selected) status = 0x6a82;
    } else if (ins === 0xb0) {
      const offset = (p1 << 8) | p2;
      if (!this.selected) status = 0x6986;
      else if (offset >= 0x8000 || offset >= this.selected.length) status = 0x6b00;
      else out = this.selected.subarray(offset, offset + (le || 256));
    } else if (ins === 0xb1) {
      const offset = data.subarray(2).reduce((n, b) => (n << 8) | b, 0);
      if (!this.selected || data[0] !== 0x54) status = 0x6986;
      else if (offset >= this.selected.length) status = 0x6b00;
      else out = tlv(0x53, this.selected.subarray(offset, offset + Math.max(1, (le || 256) - 4)));
    } else status = 0x6d00;
    const sealed = out.length ? encrypt3des(session.ksEnc, pad(out)) : null;
    const do87 = sealed ? (ins & 1 ? tlv(0x85, sealed) : tlv(0x87, concat(Uint8Array.of(0x01), sealed))) : new Uint8Array(0);
    const do99 = concat(Uint8Array.of(0x99, 0x02), sw(status));
    this.bump();
    return concat(do87, do99, tlv(0x8e, mac(session.ksMac, pad(concat(session.ssc, do87, do99)))), sw(0x9000));
  }
}
