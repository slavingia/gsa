// PACE, Password Authenticated Connection Establishment (ICAO Doc 9303, Part 11, section 4.4). Like Basic Access
// Control it proves the reader knows what is printed on the document, but the key it agrees is as strong as the
// group, not as weak as the printed dates. Newer documents may answer only to PACE.
//
// The chip lists what it speaks in EF.CardAccess. The reader picks the strongest it can run, then in four General
// Authenticate steps: the chip sends a nonce encrypted under the password key; both sides map it onto a fresh
// generator; they agree a key on that generator; and each proves it holds the key with a token.
//
// Every combination in the standard is here: Diffie-Hellman over a curve or over the integers; the generic mapping,
// the integrated mapping and the Chip Authentication mapping; 3DES and AES with 128, 192 and 256-bit keys; and
// either password, the machine readable zone or the card access number printed on the front of a card.
import forge from 'node-forge';

import { ascii, berLength, concat, fromBinary, hex, readLength, same, tlv, type Bytes } from './bytes';
import { aesBlock, CIPHERS, decryptAes, sha1, unpad, type Cipher, type CipherName } from './crypto';
import { big } from './ec';
import { GroupError, privateKey, standardGroup, STANDARD_PARAMETERS, type Group } from './group';
import { groupOfAlgorithm, OID, securityInfosOf, type PaceDomainParameters, type PaceInfo } from './secinfo';
import { ChipError, statusOf, type Session, type Transceive } from './session';

export type { PaceInfo } from './secinfo';
export type Mapping = 'generic' | 'integrated' | 'chip authentication';
export type PaceProtocol = { name: string; agreement: 'DH' | 'ECDH'; mapping: Mapping; cipher: CipherName };

const FAMILIES: [arc: number, agreement: 'DH' | 'ECDH', mapping: Mapping][] = [
  [1, 'DH', 'generic'],
  [2, 'ECDH', 'generic'],
  [3, 'DH', 'integrated'],
  [4, 'ECDH', 'integrated'],
  [6, 'ECDH', 'chip authentication'],
];
const SUITES: [arc: number, cipher: CipherName][] = [
  [1, '3DES'],
  [2, 'AES-128'],
  [3, 'AES-192'],
  [4, 'AES-256'],
];

/** Every PACE protocol in Part 11, tables 2 and 3, by object identifier. This reader speaks all of them. */
export const PACE_PROTOCOLS: Record<string, PaceProtocol> = Object.fromEntries(
  FAMILIES.flatMap(([family, agreement, mapping]) =>
    SUITES.filter(([, cipher]) => mapping !== 'chip authentication' || cipher !== '3DES').map(([suite, cipher]) => [`${OID.pace}.${family}.${suite}`, { name: `${agreement}, ${mapping} mapping, ${cipher}`, agreement, mapping, cipher }]),
  ),
);

/** The standardized domain parameters PACE can name by id (Part 11, section 9.5.1). */
export const PACE_PARAMETERS = STANDARD_PARAMETERS;

/** What the reader proves it knows: the machine readable zone, or the card access number (CAN) printed on a card. */
export type Password = { kind: 'MRZ'; information: string } | { kind: 'CAN'; number: string };
const PASSWORD_REFERENCE = { MRZ: 0x01, CAN: 0x02 };

/** The PACEInfos in EF.CardAccess. */
export const parseCardAccess = (cardAccess: Bytes): PaceInfo[] => securityInfosOf(cardAccess).pace;

/** The group a PACEInfo runs in: standardized, or spelled out in a PACEDomainParameterInfo with the same id. */
export function paceGroup(info: PaceInfo, parameters: PaceDomainParameters[] = []): Group {
  const family = info.protocol.split('.').slice(0, -1).join('.');
  const explicit = parameters.find((p) => p.protocol === family && p.parameterId === info.parameterId);
  if (explicit) return groupOfAlgorithm(explicit.algorithm);
  if (info.parameterId === null) throw new GroupError('The chip does not say which domain parameters PACE uses');
  return standardGroup(info.parameterId);
}

function runnable(info: PaceInfo, parameters: PaceDomainParameters[]): { info: PaceInfo; protocol: PaceProtocol; group: Group } | null {
  const protocol = PACE_PROTOCOLS[info.protocol];
  if (!protocol || info.version !== 2) return null;
  try {
    const group = paceGroup(info, parameters);
    if (group.kind !== protocol.agreement) return null;
    if (protocol.mapping === 'integrated' && group.kind === 'ECDH' && group.p % 4n !== 3n) return null;
    return { info, protocol, group };
  } catch {
    return null;
  }
}

const MAPPING_RANK: Record<Mapping, number> = { 'chip authentication': 2, generic: 1, integrated: 0 };

/**
 * The strongest PACEInfo this reader can run, or null if there is none and Basic Access Control is the way in.
 * Strength is the weaker of the cipher and the group. Among equals the Chip Authentication mapping wins, because it
 * also proves the chip is not a copy, then curves over integers, then the longer key.
 */
export function choosePace(infos: PaceInfo[], parameters: PaceDomainParameters[] = []): PaceInfo | null {
  const ranked = infos
    .map((info) => runnable(info, parameters))
    .filter((r) => r !== null)
    .map((r) => ({ info: r.info, score: [Math.min(CIPHERS[r.protocol.cipher].bits, r.group.bits), MAPPING_RANK[r.protocol.mapping], r.group.kind === 'ECDH' ? 1 : 0, CIPHERS[r.protocol.cipher].bits, r.group.bits] }));
  ranked.sort((one, two) => {
    for (let i = 0; i < one.score.length; i++) if (one.score[i] !== two.score[i]) return two.score[i] - one.score[i];
    return 0;
  });
  return ranked[0]?.info ?? null;
}

/** The password key K_pi = KDF(f(password), 3). The zone is hashed first; the card access number is used as printed. */
export function passwordKey(password: Password | string, cipher: Cipher | 16 | 24 | 32): Bytes {
  const c = typeof cipher === 'number' ? CIPHERS[`AES-${cipher * 8}` as CipherName] : cipher;
  const p: Password = typeof password === 'string' ? { kind: 'MRZ', information: password } : password;
  return c.derive(p.kind === 'MRZ' ? sha1(ascii(p.information)) : ascii(p.number), 3);
}

/** Decrypts the chip's nonce: CBC with a zero IV under the password key. */
export const decryptNonce = (kPi: Bytes, z: Bytes, cipher: Cipher = CIPHERS[`AES-${kPi.length * 8}` as CipherName]) => cipher.decrypt(kPi, z);

/** The generic mapping: the new generator is G to the nonce, combined with the anonymous Diffie-Hellman value H. */
export function mapGeneric(group: Group, s: Bytes, privateMap: bigint, otherMap: Bytes) {
  const h = group.power(otherMap, privateMap);
  const nonce = big(s) % group.order;
  if (nonce === 0n) throw new ChipError('The PACE nonce is zero');
  return { h, mapped: group.combine(group.power(group.generator, nonce), h) };
}

const C0 = { 16: 'a668892a7c41e3ca739f40b057d85904', 32: 'd463d65234124ef7897054986dca0a174e28df758cbaa03f240616414d5a1676' };
const C1 = { 16: 'a4e136ac725f738b01c1f60217c188ad', 32: '54bd7255f0aaf831bec3423fcf39d69b6cbf066677d0faae5aadd99df8e53517' };
const bytesOf = (h: string) => Uint8Array.from(h.match(/../g)!, (b) => parseInt(b, 16));

/** The pseudo-random function R(s, t) of the integrated mapping (Part 11, figure 2), before it is reduced by p. */
export function pseudoRandom(cipher: Cipher, s: Bytes, t: Bytes, p: bigint): Bytes {
  const l = cipher.keyLength > 16 ? 32 : 16;
  if (s.length !== l) throw new ChipError(`The PACE nonce is ${s.length} bytes, and the integrated mapping with ${cipher.name} needs ${l}`);
  let k = cipher.encrypt(t, s);
  const out: Bytes[] = [];
  while (out.length * l * 8 < p.toString(2).length + 64) {
    const key = k.subarray(0, cipher.keyLength);
    out.push(cipher.encrypt(key, bytesOf(C1[l])));
    k = cipher.encrypt(key, bytesOf(C0[l]));
  }
  return concat(...out);
}

/** The integrated mapping: the new generator is the encoding into the group of R(s, t) reduced by p. */
export const mapIntegrated = (group: Group, cipher: Cipher, s: Bytes, t: Bytes) => group.encode(big(pseudoRandom(cipher, s, t, group.p)) % group.p);

/** The authentication token: a MAC over the other side's ephemeral public key as a public key data object (7F49). */
export function authToken(ksMac: Bytes, protocol: string, otherPublic: Bytes): Bytes {
  const oidBytes = fromBinary(forge.asn1.oidToDer(protocol).getBytes());
  const { agreement, cipher } = PACE_PROTOCOLS[protocol];
  const body = concat(tlv(0x06, oidBytes), tlv(agreement === 'ECDH' ? 0x86 : 0x84, otherPublic));
  return CIPHERS[cipher].mac(ksMac, concat(Uint8Array.of(0x7f, 0x49), berLength(body.length), body));
}

/** MSE:Set AT, which tells the chip which protocol and which password the reader will use. */
export function setAuthenticationTemplate(info: PaceInfo, withParameterId: boolean, password: Password['kind'] = 'MRZ'): Bytes {
  const oidBytes = fromBinary(forge.asn1.oidToDer(info.protocol).getBytes());
  const data = concat(tlv(0x80, oidBytes), Uint8Array.of(0x83, 0x01, PASSWORD_REFERENCE[password]), withParameterId && info.parameterId !== null ? Uint8Array.of(0x84, 0x01, info.parameterId) : new Uint8Array(0));
  return concat(Uint8Array.of(0x00, 0x22, 0xc1, 0xa4, data.length), data);
}

const WRONG = { MRZ: 'The chip refused the key. The document number, birth date or expiry date is wrong.', CAN: 'The chip refused the key. The card access number is wrong.' };

/** One General Authenticate step. Every step but the last is chained (CLA 10). Returns the objects in the reply by tag. */
async function generalAuthenticate(send: Transceive, tag: number, value: Bytes, last: boolean, doing: string, wrong: string): Promise<Map<number, Bytes>> {
  const data = tlv(0x7c, tag === 0x80 ? new Uint8Array(0) : tlv(tag, value));
  const lc = data.length > 255 ? Uint8Array.of(0, data.length >> 8, data.length & 0xff) : Uint8Array.of(data.length);
  const response = await send(concat(Uint8Array.of(last ? 0x00 : 0x10, 0x86, 0x00, 0x00), lc, data, data.length > 255 ? Uint8Array.of(0, 0) : Uint8Array.of(0)));
  const status = statusOf(response);
  if (status !== 0x9000) {
    const wrongKey = (status & 0xfff0) === 0x63c0 || status === 0x6300;
    throw new ChipError(wrongKey ? wrong : `${doing}: the chip answered ${hex(Uint8Array.of(status >> 8, status & 0xff))}`, status);
  }
  const body = response.subarray(0, response.length - 2);
  if (body[0] !== 0x7c) throw new ChipError(`${doing}: the chip’s answer is not dynamic authentication data`);
  const outer = readLength(body, 1);
  const found = new Map<number, Bytes>();
  for (let at = outer.start; at < outer.start + outer.length; ) {
    const { start, length } = readLength(body, at + 1);
    found.set(body[at], body.subarray(start, start + length));
    at = start + length;
  }
  return found;
}

export type PaceSession = Session & {
  protocol: string;
  parameterId: number | null;
  mapping: Mapping;
  cipher: CipherName;
  agreement: 'DH' | 'ECDH';
  group: string;
  password: Password['kind'];
  /** Under the Chip Authentication mapping: the chip's mapping key and the number that ties it to the chip's static key. */
  chipAuthentication?: { mapPublic: Bytes; data: Bytes };
};

/**
 * Runs PACE with a password. The chip must not have the passport application selected yet: PACE runs at the top of
 * the card, and the reader selects the application afterwards, over secure messaging.
 */
export async function pace(send: Transceive, info: PaceInfo, password: Password | string, random: (n: number) => Bytes, withParameterId = false, parameters: PaceDomainParameters[] = []): Promise<PaceSession> {
  const secret: Password = typeof password === 'string' ? { kind: 'MRZ', information: password } : password;
  const protocol = PACE_PROTOCOLS[info.protocol];
  if (!protocol) throw new ChipError('This PACE protocol is not supported');
  let group: Group;
  try {
    group = paceGroup(info, parameters);
  } catch (e) {
    throw new ChipError(e instanceof Error ? e.message : 'These PACE domain parameters are not supported');
  }
  const cipher = CIPHERS[protocol.cipher];
  const wrong = WRONG[secret.kind];
  const mse = await send(setAuthenticationTemplate(info, withParameterId, secret.kind));
  if (statusOf(mse) !== 0x9000 && (statusOf(mse) & 0xfff0) !== 0x63c0) throw new ChipError(`Starting PACE: the chip answered ${hex(mse.subarray(mse.length - 2))}`, statusOf(mse));

  try {
    const z = (await generalAuthenticate(send, 0x80, new Uint8Array(0), false, 'Asking for the PACE nonce', wrong)).get(0x80);
    if (!z || !z.length || z.length % cipher.block) throw new ChipError('Asking for the PACE nonce: the chip answered with the wrong object');
    const s = cipher.decrypt(passwordKey(secret, cipher), z);

    let mapped: Bytes;
    let chipMap: Bytes | undefined;
    if (protocol.mapping === 'integrated') {
      const t = random(cipher.keyLength);
      await generalAuthenticate(send, 0x81, t, false, 'Mapping the nonce', wrong);
      mapped = mapIntegrated(group, cipher, s, t);
    } else {
      const mapKey = privateKey(group, random);
      chipMap = (await generalAuthenticate(send, 0x81, group.power(group.generator, mapKey), false, 'Mapping the nonce', wrong)).get(0x82);
      if (!chipMap) throw new ChipError('Mapping the nonce: the chip answered with the wrong object');
      mapped = mapGeneric(group, s, mapKey, chipMap).mapped;
    }

    const key = privateKey(group, random);
    const mine = group.power(mapped, key);
    const chipPublic = (await generalAuthenticate(send, 0x83, mine, false, 'Agreeing a key', wrong)).get(0x84);
    if (!chipPublic) throw new ChipError('Agreeing a key: the chip answered with the wrong object');
    if (same(chipPublic, mine)) throw new ChipError('The chip echoed the reader’s key');
    const shared = group.secret(group.power(chipPublic, key));
    const ksEnc = cipher.derive(shared, 1);
    const ksMac = cipher.derive(shared, 2);

    const proof = await generalAuthenticate(send, 0x85, authToken(ksMac, info.protocol, chipPublic), true, 'Proving the key', wrong);
    const chipToken = proof.get(0x86);
    if (!chipToken || !same(chipToken, authToken(ksMac, info.protocol, mine))) throw new ChipError('The chip’s PACE token is wrong');

    let chipAuthentication: PaceSession['chipAuthentication'];
    if (protocol.mapping === 'chip authentication') {
      const sealed = proof.get(0x8a);
      if (!sealed || !sealed.length || sealed.length % 16) throw new ChipError('The chip left out its Chip Authentication data');
      const iv = aesBlock(ksEnc, new Uint8Array(16).fill(0xff));
      chipAuthentication = { mapPublic: chipMap!, data: unpad(decryptAes(ksEnc, iv, sealed)) };
    }
    return { ksEnc, ksMac, ssc: new Uint8Array(cipher.block), aes: cipher.aes, protocol: info.protocol, parameterId: info.parameterId, mapping: protocol.mapping, cipher: cipher.name, agreement: protocol.agreement, group: group.name, password: secret.kind, chipAuthentication };
  } catch (e) {
    if (e instanceof GroupError) throw new ChipError(`PACE: ${e.message}`);
    throw e;
  }
}

/**
 * The check the Chip Authentication mapping adds (Part 11, section 4.4.3.5.2): the chip's mapping key must be its
 * static public key raised to the number it sent. Only a chip holding the static private key can make that number.
 */
export function chipAuthenticationMappingHolds(group: Group, session: Pick<PaceSession, 'chipAuthentication'>, staticPublic: Bytes): boolean {
  if (!session.chipAuthentication) return false;
  try {
    return same(group.power(staticPublic, big(session.chipAuthentication.data)), session.chipAuthentication.mapPublic);
  } catch {
    return false;
  }
}
