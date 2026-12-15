// A passport chip in software, so the reader can be run and tested with no hardware. It speaks the chip's side
// of the protocol: Basic Access Control; every PACE protocol, with the machine readable zone or a card access
// number; Chip Authentication; and Active Authentication. Once a session is open it answers only protected commands.
import forge from 'node-forge';

import { concat, fromBinary, readLength, same, tlv, toBinary, xor, type Bytes } from './bytes';
import { aesBlock, CIPHERS, decrypt3des, deriveKey, encrypt3des, encryptAes, mac, pad, randomBytes, type Cipher, type CipherName } from './crypto';
import { big, inverse } from './ec';
import { curveGroup, fixed, namedCurve, privateKey, standardGroup, type Group } from './group';
import { accessKeys } from './mrz';
import { authToken, mapGeneric, mapIntegrated, PACE_PROTOCOLS, passwordKey, type Password } from './pace';
import { AID, increment, smDecrypt, smEncrypt, smMac, smPad, type Session, type Transceive } from './session';
import { digest, SHA } from './sig';

const sw = (status: number) => Uint8Array.of(status >> 8, status & 0xff);
const oidBytes = (o: string) => fromBinary(forge.asn1.oidToDer(o).getBytes());

/** A PACE protocol the chip offers in EF.CardAccess, and its standardized domain parameters. */
export type ChipPace = { protocol: string; parameterId: number };

/** EF.CardAccess offering one PACEInfo (version 2) for each protocol. */
export function cardAccessFor(offers: ChipPace | ChipPace[]): Bytes {
  const list = Array.isArray(offers) ? offers : [offers];
  return tlv(0x31, concat(...list.map(({ protocol, parameterId }) => tlv(0x30, concat(tlv(0x06, oidBytes(protocol)), Uint8Array.of(0x02, 0x01, 0x02, 0x02, 0x01, parameterId))))));
}

/** The chip's static key for Chip Authentication and the Chip Authentication mapping, on standardized parameters. */
export type ChipKey = { parameterId: number; privateKey: bigint; keyId?: number };

/** The chip's Active Authentication key: RSA with a hash for the ISO 9796-2 trailer, or ECDSA on a named curve. */
export type ActiveKey = { kind: 'RSA'; n: bigint; d: bigint; hash?: 1 | 224 | 256 | 384 | 512 } | { kind: 'ECDSA'; curve: string; d: bigint; hash: 1 | 224 | 256 | 384 | 512 };

export type ChipOptions = {
  /** Offer PACE in EF.CardAccess. */
  pace?: ChipPace | ChipPace[];
  /** `false` makes a chip that answers only to PACE. */
  bac?: boolean;
  /** The card access number printed on the card, which PACE also takes. */
  can?: string;
  chipKey?: ChipKey;
  activeKey?: ActiveKey;
  /** EF.CardSecurity, served at the top of the card once a session is open. */
  cardSecurity?: Bytes;
};

type PaceRun = { step: number; protocol: string; group: Group; cipher: Cipher; kPi: Bytes; s?: Bytes; mapKey?: bigint; mapped?: Bytes; mine?: Bytes; theirs?: Bytes; ksEnc?: Bytes; ksMac?: Bytes };

/** Splits a command into its data and expected length, in short or extended form. */
function parts(c: Bytes): { data: Bytes; le: number } {
  if (c.length <= 5) return { data: new Uint8Array(0), le: c[4] ?? 0 };
  if (c[4] === 0 && c.length > 7) {
    const lc = (c[5] << 8) | c[6];
    return { data: c.subarray(7, 7 + lc), le: 0x10000 };
  }
  return { data: c.subarray(5, 5 + c[4]), le: c[5 + c[4]] || 256 };
}

const TRAILER = { 1: [0xbc], 224: [0x38, 0xcc], 256: [0x34, 0xcc], 384: [0x36, 0xcc], 512: [0x35, 0xcc] };

export class SoftChip {
  private applet = false;
  private challenge: Bytes | null = null;
  private session: Session | null = null;
  private selected: Bytes | null = null;
  private plain: Bytes | null = null;
  private paceRun: PaceRun | null = null;
  private chipAuthentication: CipherName | null = null;
  /** How many commands it has been sent, and how many of those were protected. */
  commands = 0;
  protectedCommands = 0;

  constructor(
    private files: Record<number, Bytes>,
    private mrzInformation: string,
    private random: (n: number) => Bytes = randomBytes,
    private options: ChipOptions = {},
  ) {}

  transceive: Transceive = async (command) => {
    this.commands += 1;
    return this.answer(command);
  };

  private get offers(): ChipPace[] {
    const { pace } = this.options;
    return pace ? (Array.isArray(pace) ? pace : [pace]) : [];
  }

  private answer(c: Bytes): Bytes {
    const [cla, ins, p1, p2] = c;
    const { data } = parts(c);
    if (cla === 0x0c && this.session) return this.secure(c, ins, p1, p2);
    if (cla === 0x00 && ins === 0xa4 && p1 === 0x00) {
      this.applet = false;
      this.session = null;
      return sw(0x9000);
    }
    // EF.CardAccess can be read in the clear at any time, before any session.
    if (cla === 0x00 && ins === 0xa4 && p1 === 0x02) {
      const fid = (data[0] << 8) | data[1];
      this.plain = fid === 0x011c && this.offers.length ? cardAccessFor(this.offers) : null;
      return sw(this.plain ? 0x9000 : 0x6a82);
    }
    if (cla === 0x00 && ins === 0xb0 && this.plain) {
      const offset = (p1 << 8) | p2;
      return concat(this.plain.subarray(offset, offset + (c[4] || 256)), sw(0x9000));
    }
    if (cla === 0x00 && ins === 0x22 && p1 === 0xc1 && p2 === 0xa4) return this.setAt(data);
    if ((cla === 0x00 || cla === 0x10) && ins === 0x86 && this.paceRun) return this.generalAuthenticate(data, cla === 0x00);
    if (cla === 0x00 && ins === 0xa4 && p1 === 0x04) {
      this.applet = same(data, AID);
      this.session = null;
      return sw(this.applet ? 0x9000 : 0x6a82);
    }
    if (!this.applet) return sw(0x6985);
    if (cla === 0x00 && ins === 0x84 && this.options.bac === false) return sw(0x6982);
    if (cla === 0x00 && ins === 0x84) {
      this.challenge = this.random(8);
      return concat(this.challenge, sw(0x9000));
    }
    if (cla === 0x00 && ins === 0x82) return this.authenticate(data);
    this.session = null;
    return sw(0x6982);
  }

  /** MSE:Set AT. Starts PACE if it names a protocol the chip offers and a password the chip has. */
  private setAt(data: Bytes): Bytes {
    this.paceRun = null;
    this.session = null;
    for (const offer of this.offers) {
      const named = tlv(0x80, oidBytes(offer.protocol));
      if (!same(data.subarray(0, named.length), named) || data[named.length] !== 0x83 || data[named.length + 1] !== 0x01) continue;
      const reference = data[named.length + 2];
      const password: Password | null = reference === 0x01 ? { kind: 'MRZ', information: this.mrzInformation } : reference === 0x02 && this.options.can ? { kind: 'CAN', number: this.options.can } : null;
      const rest = data.subarray(named.length + 3);
      if (!password || (rest.length && (rest[0] !== 0x84 || rest[2] !== offer.parameterId))) return sw(0x6a80);
      const cipher = CIPHERS[PACE_PROTOCOLS[offer.protocol].cipher];
      this.paceRun = { step: 0, protocol: offer.protocol, group: standardGroup(offer.parameterId), cipher, kPi: passwordKey(password, cipher) };
      return sw(0x9000);
    }
    return sw(0x6a80);
  }

  /** The chip's side of the four General Authenticate steps. */
  private generalAuthenticate(data: Bytes, last: boolean): Bytes {
    const run = this.paceRun!;
    const { group, cipher } = run;
    const { mapping } = PACE_PROTOCOLS[run.protocol];
    const fail = (status: number) => {
      this.paceRun = null;
      return sw(status);
    };
    if (data[0] !== 0x7c) return fail(0x6a80);
    const outer = readLength(data, 1);
    const tag = data[outer.start];
    const inner = outer.length ? readLength(data, outer.start + 1) : { start: outer.start, length: 0 };
    const value = data.subarray(inner.start, inner.start + inner.length);
    const reply = (...objects: [number, Bytes][]) => concat(tlv(0x7c, concat(...objects.map(([t, v]) => tlv(t, v)))), sw(0x9000));
    try {
      if (run.step === 0 && outer.length === 0 && !last) {
        run.s = this.random(mapping === 'integrated' && cipher.keyLength > 16 ? 32 : 16);
        run.step = 1;
        return reply([0x80, cipher.encrypt(run.kPi, run.s)]);
      }
      if (run.step === 1 && tag === 0x81 && !last) {
        run.step = 2;
        if (mapping === 'integrated') {
          run.mapped = mapIntegrated(group, cipher, run.s!, value);
          return reply([0x82, new Uint8Array(0)]);
        }
        run.mapKey = privateKey(group, this.random);
        run.mapped = mapGeneric(group, run.s!, run.mapKey, value).mapped;
        return reply([0x82, group.power(group.generator, run.mapKey)]);
      }
      if (run.step === 2 && tag === 0x83 && !last) {
        const key = privateKey(group, this.random);
        run.mine = group.power(run.mapped!, key);
        run.theirs = value.slice();
        const secret = group.secret(group.power(value, key));
        run.ksEnc = cipher.derive(secret, 1);
        run.ksMac = cipher.derive(secret, 2);
        run.step = 3;
        return reply([0x84, run.mine]);
      }
      if (run.step === 3 && tag === 0x85 && last) {
        // A reader with the wrong key decrypted the wrong nonce, so its token cannot match.
        if (!same(value, authToken(run.ksMac!, run.protocol, run.mine!))) return fail(0x6300);
        this.paceRun = null;
        this.applet = false;
        this.session = { ksEnc: run.ksEnc!, ksMac: run.ksMac!, ssc: new Uint8Array(cipher.block), aes: cipher.aes };
        const token: [number, Bytes] = [0x86, authToken(run.ksMac!, run.protocol, run.theirs!)];
        if (mapping !== 'chip authentication') return reply(token);
        const { chipKey } = this.options;
        if (!chipKey) return fail(0x6a80);
        // The number that ties the mapping key to the static key: the mapping key over the static key.
        const number = (inverse(chipKey.privateKey, group.order) * run.mapKey!) % group.order;
        const iv = aesBlock(run.ksEnc!, new Uint8Array(16).fill(0xff));
        return reply(token, [0x8a, encryptAes(run.ksEnc!, iv, pad(fixed(number, Math.ceil(group.order.toString(2).length / 8)), 16))]);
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

  /** Agrees new session keys with the reader's ephemeral key and the chip's static key. Returns null if it cannot. */
  private agree(theirs: Bytes, cipherName: CipherName): Session | null {
    const { chipKey } = this.options;
    if (!chipKey) return null;
    try {
      const group = standardGroup(chipKey.parameterId);
      const cipher = CIPHERS[cipherName];
      const secret = group.secret(group.power(theirs, chipKey.privateKey));
      return { ksEnc: cipher.derive(secret, 1), ksMac: cipher.derive(secret, 2), ssc: new Uint8Array(cipher.block), aes: cipher.aes };
    } catch {
      return null;
    }
  }

  /** Signs the reader's challenge for Active Authentication. */
  private sign(challenge: Bytes): Bytes | null {
    const key = this.options.activeKey;
    if (!key || challenge.length !== 8) return null;
    if (key.kind === 'ECDSA') {
      const group = curveGroup(namedCurve(key.curve)!, key.curve);
      const size = Math.ceil(group.order.toString(2).length / 8);
      const hash = fromBinary(digest(SHA[key.hash], toBinary(challenge)));
      let e = big(hash);
      const extra = hash.length * 8 - group.order.toString(2).length;
      if (extra > 0) e >>= BigInt(extra);
      for (;;) {
        const k = privateKey(group, this.random);
        const r = big(group.secret(group.power(group.generator, k))) % group.order;
        const s = (inverse(k, group.order) * (e + r * key.d)) % group.order;
        if (r && s) return concat(fixed(r, size), fixed(s, size));
      }
    }
    const size = Math.ceil(key.n.toString(2).length / 8);
    const trailer = TRAILER[key.hash ?? 1];
    const length = { 1: 20, 224: 28, 256: 32, 384: 48, 512: 64 }[key.hash ?? 1];
    const m1 = this.random(size - 1 - length - trailer.length);
    const f = concat(Uint8Array.of(0x6a), m1, fromBinary(digest(SHA[key.hash ?? 1], toBinary(concat(m1, challenge)))), Uint8Array.from(trailer));
    let out = 1n;
    let base = big(f);
    for (let x = key.d; x > 0n; x >>= 1n) {
      if (x & 1n) out = (out * base) % key.n;
      base = (base * base) % key.n;
    }
    return fixed(out, size);
  }

  private bump() {
    increment(this.session!.ssc);
  }

  private secure(c: Bytes, ins: number, p1: number, p2: number): Bytes {
    const session = this.session!;
    const { data: body } = parts(c);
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
      else if (tag === 0x97) le = value.length === 2 ? (value[0] << 8) | value[1] : value[0];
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
    let next: Session | null = null;
    const field = (tag: number) => {
      for (let i = 0; i < data.length; ) {
        const { start, length } = readLength(data, i + 1);
        if (data[i] === tag) return data.subarray(start, start + length);
        i = start + length;
      }
      return null;
    };
    const keyIdOk = () => !field(0x84) || field(0x84)![0] === (this.options.chipKey?.keyId ?? this.options.chipKey?.parameterId);
    if (ins === 0xa4 && p1 === 0x04) {
      this.applet = same(data, AID);
      if (!this.applet) status = 0x6a82;
    } else if (ins === 0xa4 && !this.applet) {
      this.selected = ((data[0] << 8) | data[1]) === 0x011d ? (this.options.cardSecurity ?? null) : null;
      if (!this.selected) status = 0x6a82;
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
    } else if (ins === 0x22 && p1 === 0x41 && p2 === 0xa6 && this.applet) {
      // Chip Authentication with 3DES: one command carries the reader's key, and the next uses the new keys.
      next = field(0x91) && keyIdOk() ? this.agree(field(0x91)!, '3DES') : null;
      if (!next) status = 0x6a80;
    } else if (ins === 0x22 && p1 === 0x41 && p2 === 0xa4 && this.applet) {
      const named = field(0x80);
      const suite = named && same(named.subarray(0, -1), oidBytes('0.4.0.127.0.7.2.2.3.2.1').subarray(0, -1)) ? ({ 2: 'AES-128', 3: 'AES-192', 4: 'AES-256' } as Record<number, CipherName>)[named[named.length - 1]] : undefined;
      this.chipAuthentication = suite && this.options.chipKey && keyIdOk() ? suite : null;
      if (!this.chipAuthentication) status = 0x6a80;
    } else if (ins === 0x86 && this.applet && this.chipAuthentication) {
      const theirs = data[0] === 0x7c ? data.subarray(readLength(data, readLength(data, 1).start + 1).start) : null;
      next = theirs ? this.agree(theirs, this.chipAuthentication) : null;
      this.chipAuthentication = null;
      if (next) out = Uint8Array.of(0x7c, 0x00);
      else status = 0x6a80;
    } else if (ins === 0x88 && this.applet) {
      const signature = this.sign(data);
      if (signature) out = signature;
      else status = 0x6d00;
    } else status = 0x6d00;
    this.bump();
    const sealed = out.length ? smEncrypt(session, out) : null;
    const do87 = sealed ? (ins & 1 ? tlv(0x85, sealed) : tlv(0x87, concat(Uint8Array.of(0x01), sealed))) : new Uint8Array(0);
    const do99 = concat(Uint8Array.of(0x99, 0x02), sw(status));
    const answer = concat(do87, do99, tlv(0x8e, smMac(session, concat(do87, do99))), sw(0x9000));
    if (next) this.session = next;
    return answer;
  }
}
