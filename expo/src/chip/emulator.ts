// A passport chip in software, so the reader can be run and tested with no hardware. It speaks the chip's side
// of the protocol: it opens a session by Basic Access Control or, given a PACE protocol, by PACE as well, and then
// answers only protected commands.
import forge from 'node-forge';

import { concat, fromBinary, readLength, same, tlv, xor, type Bytes } from './bytes';
import { decrypt3des, deriveAesKey, deriveKey, encrypt3des, encryptAes, mac, pad, randomBytes } from './crypto';
import { accessKeys } from './mrz';
import { authToken, mapGenerator, paceCurve, PACE_PROTOCOLS, passwordKey, privateKey, publicKey, sharedSecret, type PaceCurve } from './pace';
import { AID, increment, smDecrypt, smEncrypt, smMac, smPad, type Session, type Transceive } from './session';

const sw = (status: number) => Uint8Array.of(status >> 8, status & 0xff);

/** A PACE protocol the chip offers in EF.CardAccess, and its standardized domain parameters. */
export type ChipPace = { protocol: string; parameterId: number };

/** EF.CardAccess offering one PACEInfo (version 2). */
export function cardAccessFor({ protocol, parameterId }: ChipPace): Bytes {
  const oidBytes = fromBinary(forge.asn1.oidToDer(protocol).getBytes());
  return tlv(0x31, tlv(0x30, concat(tlv(0x06, oidBytes), Uint8Array.of(0x02, 0x01, 0x02, 0x02, 0x01, parameterId))));
}

type PaceRun = { step: number; curve: PaceCurve; kPi: Bytes; s?: Bytes; mapped?: ReturnType<typeof mapGenerator>['mapped']; key?: bigint; mine?: Bytes; theirs?: Bytes; ksEnc?: Bytes; ksMac?: Bytes };

export class SoftChip {
  private applet = false;
  private challenge: Bytes | null = null;
  private session: Session | null = null;
  private selected: Bytes | null = null;
  private plain: Bytes | null = null;
  private paceRun: PaceRun | null = null;
  /** How many commands it has been sent, and how many of those were protected. */
  commands = 0;
  protectedCommands = 0;

  constructor(
    private files: Record<number, Bytes>,
    private mrzInformation: string,
    private random: (n: number) => Bytes = randomBytes,
    /** Offer PACE in EF.CardAccess. `bac: false` makes a chip that answers only to PACE. */
    private options: { pace?: ChipPace; bac?: boolean } = {},
  ) {}

  transceive: Transceive = async (command) => {
    this.commands += 1;
    return this.answer(command);
  };

  private answer(c: Bytes): Bytes {
    const [cla, ins, p1, p2] = c;
    if (cla === 0x0c && this.session) return this.secure(c, ins, p1, p2);
    // EF.CardAccess can be read in the clear at any time, before any session.
    if (cla === 0x00 && ins === 0xa4 && p1 === 0x02) {
      const fid = (c[5] << 8) | c[6];
      this.plain = fid === 0x011c && this.options.pace ? cardAccessFor(this.options.pace) : null;
      return sw(this.plain ? 0x9000 : 0x6a82);
    }
    if (cla === 0x00 && ins === 0xb0 && this.plain) {
      const offset = (p1 << 8) | p2;
      return concat(this.plain.subarray(offset, offset + (c[4] || 256)), sw(0x9000));
    }
    if (cla === 0x00 && ins === 0x22 && p1 === 0xc1 && p2 === 0xa4) return this.setAt(c.subarray(5, 5 + c[4]));
    if ((cla === 0x00 || cla === 0x10) && ins === 0x86 && this.paceRun) return this.generalAuthenticate(c.subarray(5, 5 + c[4]), cla === 0x00);
    if (cla === 0x00 && ins === 0xa4 && p1 === 0x04) {
      this.applet = same(c.subarray(5, 5 + c[4]), AID);
      this.session = null;
      return sw(this.applet ? 0x9000 : 0x6a82);
    }
    if (!this.applet) return sw(0x6985);
    if (cla === 0x00 && ins === 0x84 && this.options.bac === false) return sw(0x6982);
    if (cla === 0x00 && ins === 0x84) {
      this.challenge = this.random(8);
      return concat(this.challenge, sw(0x9000));
    }
    if (cla === 0x00 && ins === 0x82) return this.authenticate(c.subarray(5, 5 + c[4]));
    this.session = null;
    return sw(0x6982);
  }

  /** MSE:Set AT. Starts PACE if it names the protocol the chip offers and the MRZ as the password. */
  private setAt(data: Bytes): Bytes {
    const offer = this.options.pace;
    this.paceRun = null;
    this.session = null;
    if (!offer) return sw(0x6a80);
    const oidBytes = fromBinary(forge.asn1.oidToDer(offer.protocol).getBytes());
    if (!same(data.subarray(0, 2 + oidBytes.length), tlv(0x80, oidBytes)) || !same(data.subarray(2 + oidBytes.length, 5 + oidBytes.length), Uint8Array.of(0x83, 0x01, 0x01))) return sw(0x6a80);
    const keyLength = PACE_PROTOCOLS[offer.protocol].keyLength;
    this.paceRun = { step: 0, curve: paceCurve(offer.parameterId), kPi: passwordKey(this.mrzInformation, keyLength) };
    return sw(0x9000);
  }

  /** The chip's side of the four General Authenticate steps. */
  private generalAuthenticate(data: Bytes, last: boolean): Bytes {
    const run = this.paceRun!;
    const offer = this.options.pace!;
    const keyLength = PACE_PROTOCOLS[offer.protocol].keyLength;
    const fail = (status: number) => {
      this.paceRun = null;
      return sw(status);
    };
    if (data[0] !== 0x7c) return fail(0x6a80);
    const outer = readLength(data, 1);
    const tag = data[outer.start];
    const inner = outer.length ? readLength(data, outer.start + 1) : { start: outer.start, length: 0 };
    const value = data.subarray(inner.start, inner.start + inner.length);
    const reply = (t: number, v: Bytes) => concat(tlv(0x7c, tlv(t, v)), sw(0x9000));
    try {
      if (run.step === 0 && outer.length === 0 && !last) {
        run.s = this.random(16);
        run.step = 1;
        return reply(0x80, encryptAes(run.kPi, new Uint8Array(16), run.s));
      }
      if (run.step === 1 && tag === 0x81 && !last) {
        const k = privateKey(run.curve, this.random);
        run.mapped = mapGenerator(run.curve, run.s!, k, value).mapped;
        run.step = 2;
        return reply(0x82, publicKey(run.curve.G, k));
      }
      if (run.step === 2 && tag === 0x83 && !last) {
        run.key = privateKey(run.curve, this.random);
        run.mine = publicKey(run.mapped!, run.key);
        run.theirs = value.slice();
        const secret = sharedSecret(run.curve, run.key, value);
        run.ksEnc = deriveAesKey(secret, 1, keyLength);
        run.ksMac = deriveAesKey(secret, 2, keyLength);
        run.step = 3;
        return reply(0x84, run.mine);
      }
      if (run.step === 3 && tag === 0x85 && last) {
        // A reader with the wrong key decrypted the wrong nonce, so its token cannot match.
        if (!same(value, authToken(run.ksMac!, offer.protocol, run.mine!))) return fail(0x6300);
        this.paceRun = null;
        this.applet = false;
        this.session = { ksEnc: run.ksEnc!, ksMac: run.ksMac!, ssc: new Uint8Array(16), aes: true };
        return reply(0x86, authToken(run.ksMac!, offer.protocol, run.theirs!));
      }
    } catch {
      return fail(0x6a80);
    }
    return fail(0x6985);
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
    increment(this.session!.ssc);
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
      if (tag === 0x87) data = value.subarray(1);
      else if (tag === 0x85) data = value;
      else if (tag === 0x97) le = value[0];
      else if (tag === 0x8e) cc = value;
      if (tag !== 0x8e) macEnd = start + length;
      at = start + length;
    }
    this.bump();
    if (!cc || !same(smMac(session, concat(smPad(session, c.subarray(0, 4)), body.subarray(0, macEnd))), cc)) {
      this.session = null;
      return sw(0x6988);
    }
    if (data.length) data = smDecrypt(session, data);
    this.protectedCommands += 1;
    let out: Bytes = new Uint8Array(0);
    let status = 0x9000;
    if (ins === 0xa4 && p1 === 0x04) {
      this.applet = same(data, AID);
      if (!this.applet) status = 0x6a82;
    } else if (ins === 0xa4 && !this.applet) {
      status = 0x6a82;
    } else if (ins === 0xa4) {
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
    this.bump();
    const sealed = out.length ? smEncrypt(session, out) : null;
    const do87 = sealed ? (ins & 1 ? tlv(0x85, sealed) : tlv(0x87, concat(Uint8Array.of(0x01), sealed))) : new Uint8Array(0);
    const do99 = concat(Uint8Array.of(0x99, 0x02), sw(status));
    return concat(do87, do99, tlv(0x8e, smMac(session, concat(do87, do99))), sw(0x9000));
  }
}
