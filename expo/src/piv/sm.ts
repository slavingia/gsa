import { p256 } from '@noble/curves/nist.js';
import { cmac } from '@noble/ciphers/aes.js';
import { sha1 as nobleSha1 } from '@noble/hashes/legacy.js';
import { sha256 } from '@noble/hashes/sha2.js';

import { ascii, berLength, concat, fromBinary, readLength, same, tlv, toBinary, unhex, type Bytes } from '../chip/bytes';
import { aesBlock, decryptAes, encryptAes } from '../chip/crypto';
import { bin, kids, oid, parse } from '../chip/sig';
import { extensionsOf } from './x509';

export const CS2 = 0x27;
export const SM_KEY = 0x04;
const P256_OID = unhex('2A8648CE3D030107');
const ECDSA_SHA256 = unhex('300A06082A8648CE3D040302');
const ZERO = new Uint8Array(16);

export class SmError extends Error {}

export type SmKeys = { cfrm: Bytes; mac: Bytes; enc: Bytes; rmac: Bytes };

export function deriveKeys(z: Bytes, idH: Bytes, qeH: Bytes, idIcc: Bytes, nIcc: Bytes): SmKeys {
  const info = concat(unhex('0409090909'), Uint8Array.of(0x08), idH, Uint8Array.of(0x01, 0x00, 0x10), qeH.subarray(1, 17), Uint8Array.of(0x08), idIcc, Uint8Array.of(0x10), nIcc, Uint8Array.of(0x01, 0x00));
  const block = (n: number) => sha256(concat(Uint8Array.of(0, 0, 0, n), z, info));
  const out = concat(block(1), block(2));
  return { cfrm: out.subarray(0, 16), mac: out.subarray(16, 32), enc: out.subarray(32, 48), rmac: out.subarray(48, 64) };
}

export const cardId = (cvc: Bytes) => sha256(cvc).subarray(0, 8);

export const authCryptogram = (cfrm: Bytes, idIcc: Bytes, idH: Bytes, qeH: Bytes) => cmac(concat(ascii('KC_1_V'), idIcc, idH, qeH.subarray(1)), cfrm);

const wide = (tag: number, value: Bytes) => concat(Uint8Array.of(tag >> 8, tag & 0xff), berLength(value.length), value);

export function cvcBody(iin: Bytes, guid: Bytes, point: Bytes): Bytes {
  return concat(wide(0x5f29, Uint8Array.of(0x80)), tlv(0x42, iin), wide(0x5f20, guid), wide(0x7f49, concat(tlv(0x06, P256_OID), tlv(0x86, point))), wide(0x5f4c, Uint8Array.of(0x00)));
}

export function cvcOf(body: Bytes, signatureDer: Bytes): Bytes {
  const bits = concat(Uint8Array.of(0x03), berLength(signatureDer.length + 1), Uint8Array.of(0x00), signatureDer);
  const value = concat(ECDSA_SHA256, bits);
  return wide(0x7f21, concat(body, wide(0x5f37, concat(Uint8Array.of(0x30), berLength(value.length), value))));
}

function fields(b: Bytes): Map<number, { value: Bytes; raw: Bytes }> {
  const out = new Map<number, { value: Bytes; raw: Bytes }>();
  for (let i = 0; i < b.length; ) {
    const two = (b[i] & 0x1f) === 0x1f;
    const tag = two ? (b[i] << 8) | b[i + 1] : b[i];
    const { length, start } = readLength(b, i + (two ? 2 : 1));
    out.set(tag, { value: b.subarray(start, start + length), raw: b.subarray(i, start + length) });
    i = start + length;
  }
  return out;
}

export type Cvc = { body: Bytes; iin: Bytes; guid: Bytes; point: Bytes; signature: Bytes };

export function readCvc(cvc: Bytes): Cvc {
  const outer = fields(cvc).get(0x7f21);
  if (!outer) throw new SmError('The card sent no secure messaging certificate');
  const f = fields(outer.value);
  const need = (tag: number) => {
    const v = f.get(tag);
    if (!v) throw new SmError('The card’s secure messaging certificate is incomplete');
    return v;
  };
  const key = fields(need(0x7f49).value);
  const curve = key.get(0x06)?.value;
  const point = key.get(0x86)?.value;
  if (!curve || !point || !same(curve, P256_OID) || need(0x5f29).value[0] !== 0x80 || need(0x5f4c).value[0] !== 0x00) throw new SmError('The card’s secure messaging certificate is not one this reader can use');
  const signed = parse(toBinary(need(0x5f37).value));
  if (oid(kids(kids(signed)[0])[0]) !== '1.2.840.10045.4.3.2') throw new SmError('The card’s secure messaging certificate is signed another way');
  const body = concat(need(0x5f29).raw, need(0x42).raw, need(0x5f20).raw, need(0x7f49).raw, need(0x5f4c).raw);
  return { body, iin: need(0x42).value, guid: need(0x5f20).value, point, signature: fromBinary(bin(kids(signed)[1]).slice(1)) };
}

export function keyIdOf(spkiBits: Bytes): Bytes {
  return nobleSha1(spkiBits);
}

export function cvcSignedBy(cvc: Cvc, signer: Bytes): boolean {
  try {
    const node = parse(toBinary(signer));
    const tbs = kids(kids(node)[0]);
    const spki = tbs[tbs[0].tagClass === 0x80 ? 6 : 5];
    const alg = kids(kids(spki)[0]);
    if (oid(alg[0]) !== '1.2.840.10045.2.1' || oid(alg[1]) !== '1.2.840.10045.3.1.7') return false;
    const point = fromBinary(bin(kids(spki)[1]).slice(1));
    const ski = extensionsOf(node).get('2.5.29.14');
    const id = ski ? fromBinary(bin(parse(ski))) : keyIdOf(point);
    if (!same(id.subarray(0, 8), cvc.iin)) return false;
    return p256.verify(cvc.signature, sha256(cvc.body), point, { prehash: false, format: 'der', lowS: false });
  } catch {
    return false;
  }
}

const pad = (data: Bytes) => concat(data, Uint8Array.of(0x80), new Uint8Array(15 - (data.length % 16)));

function unpad(data: Bytes): Bytes {
  let i = data.length - 1;
  while (i >= 0 && data[i] === 0) i--;
  if (i < 0 || data[i] !== 0x80) throw new SmError('The padding is wrong');
  return data.subarray(0, i);
}

function counterBlock(n: number, response: boolean): Bytes {
  const b = new Uint8Array(16);
  new DataView(b.buffer).setUint32(12, n);
  if (response) b[0] = 0x80;
  return b;
}

const header = (ins: number, p1: number, p2: number) => concat(Uint8Array.of(0x0c, ins, p1, p2, 0x80), new Uint8Array(11));
const LE = Uint8Array.of(0x97, 0x01, 0x00);

export class SmSession {
  private counter = 1;
  private commandChain: Bytes = ZERO;
  private responseChain: Bytes = ZERO;

  constructor(private keys: Pick<SmKeys, 'mac' | 'enc' | 'rmac'>) {}

  wrapCommand(ins: number, p1: number, p2: number, data: Bytes, le: boolean): Bytes {
    const sealed = data.length ? tlv(0x87, concat(Uint8Array.of(0x01), encryptAes(this.keys.enc, aesBlock(this.keys.enc, counterBlock(this.counter, false)), pad(data)))) : new Uint8Array();
    const full = cmac(concat(this.commandChain, header(ins, p1, p2), sealed, le ? LE : new Uint8Array()), this.keys.mac);
    this.commandChain = full;
    return concat(sealed, le ? LE : new Uint8Array(), tlv(0x8e, full.subarray(0, 8)));
  }

  unwrapCommand(ins: number, p1: number, p2: number, field: Bytes): { data: Bytes; le: boolean } {
    const f = fields(field);
    const sealed = f.get(0x87);
    const le = f.has(0x97);
    const sent = f.get(0x8e)?.value;
    const full = cmac(concat(this.commandChain, header(ins, p1, p2), sealed?.raw ?? new Uint8Array(), le ? LE : new Uint8Array()), this.keys.mac);
    if (!sent || !same(sent, full.subarray(0, 8))) throw new SmError('The command’s seal is wrong');
    this.commandChain = full;
    const data = sealed ? unpad(decryptAes(this.keys.enc, aesBlock(this.keys.enc, counterBlock(this.counter, false)), sealed.value.subarray(1))) : new Uint8Array();
    return { data, le };
  }

  wrapResponse(data: Bytes, status: number): Bytes {
    const sealed = data.length ? tlv(0x87, concat(Uint8Array.of(0x01), encryptAes(this.keys.enc, aesBlock(this.keys.enc, counterBlock(this.counter, true)), pad(data)))) : new Uint8Array();
    const word = Uint8Array.of(0x99, 0x02, status >> 8, status & 0xff);
    const full = cmac(concat(this.responseChain, sealed, word), this.keys.rmac);
    this.responseChain = full;
    this.counter++;
    return concat(sealed, word, tlv(0x8e, full.subarray(0, 8)));
  }

  unwrapResponse(field: Bytes): { data: Bytes; status: number } {
    const f = fields(field);
    const sealed = f.get(0x87);
    const word = f.get(0x99);
    const sent = f.get(0x8e)?.value;
    if (!word || word.value.length !== 2) throw new SmError('The card’s answer carries no status');
    const full = cmac(concat(this.responseChain, sealed?.raw ?? new Uint8Array(), word.raw), this.keys.rmac);
    if (!sent || !same(sent, full.subarray(0, 8))) throw new SmError('The card’s answer was changed on the way');
    this.responseChain = full;
    const data = sealed ? unpad(decryptAes(this.keys.enc, aesBlock(this.keys.enc, counterBlock(this.counter, true)), sealed.value.subarray(1))) : new Uint8Array();
    this.counter++;
    return { data, status: (word.value[0] << 8) | word.value[1] };
  }
}

export function hostOpen(random: (n: number) => Bytes) {
  const secret = p256.utils.randomSecretKey(random(48));
  const idH = new Uint8Array(8);
  const qeH = p256.getPublicKey(secret, false);
  const request = tlv(0x7c, concat(tlv(0x81, concat(Uint8Array.of(0x00), idH, qeH)), Uint8Array.of(0x82, 0x00)));
  const finish = (answer: Bytes): { session: SmSession; cvc: Bytes } => {
    if (answer[0] !== 0x00) throw new SmError('The card asked for a kind of secure messaging this reader does not do');
    const nIcc = answer.subarray(1, 17);
    const cryptogram = answer.subarray(17, 33);
    const cvc = answer.subarray(33);
    const z = p256.getSharedSecret(secret, readCvc(cvc).point, false).subarray(1, 33);
    const keys = deriveKeys(z, idH, qeH, cardId(cvc), nIcc);
    if (!same(authCryptogram(keys.cfrm, cardId(cvc), idH, qeH), cryptogram)) throw new SmError('The card did not prove it holds its secure messaging key');
    keys.cfrm.fill(0);
    return { session: new SmSession(keys), cvc: cvc.slice() };
  };
  return { request, finish };
}

export function cardOpen(staticKey: Bytes, cvc: Bytes, hostField: Bytes, random: (n: number) => Bytes): { session: SmSession; answer: Bytes } | null {
  if (hostField.length !== 74 || (hostField[0] & 0xf0) !== 0) return null;
  const idH = hostField.subarray(1, 9);
  const qeH = hostField.subarray(9);
  let z: Bytes;
  try {
    z = p256.getSharedSecret(staticKey, qeH, false).subarray(1, 33);
  } catch {
    return null;
  }
  const nIcc = random(16);
  const keys = deriveKeys(z, idH, qeH, cardId(cvc), nIcc);
  const answer = concat(Uint8Array.of(0x00), nIcc, authCryptogram(keys.cfrm, cardId(cvc), idH, qeH), cvc);
  return { session: new SmSession(keys), answer };
}
