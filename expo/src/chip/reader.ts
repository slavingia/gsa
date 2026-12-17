// Reads a passport or a card: opens the session, reads the files, checks them, and checks the chip is not a copy. It is given a way to send a command to
// a chip and does not care what is on the other end. On a phone that is the NFC radio. Here it is a sample chip.
import forge from 'node-forge';

import { activeAuthenticate } from './activeauth';
import { readLength, text, toBinary, type Bytes } from './bytes';
import { chipAuthenticate, chooseChipAuthentication } from './chipauth';
import { randomBytes, type CipherName } from './crypto';
import { mrzInformation, parseMrz, type Mrz, type MrzKey } from './mrz';
import { chipAuthenticationMappingHolds, choosePace, pace, PACE_PROTOCOLS, type Mapping, type PaceSession, type Password } from './pace';
import { agreementKey, parseSecurityInfos, securityInfosOf, type SecurityInfos } from './secinfo';
import { basicAccessControl, ChipError, dataGroupFile, exchange, FILE, readFile, readPlainFile, selectApplication, selectMasterFile, type Session, type Transceive } from './session';
import { parse } from './sig';
import { listedDataGroups, verifyCardSecurity, verifySod, type Anchor, type CheckOptions, type PassiveResult } from './sod';

/** What opens the chip: the three fields of the machine readable zone, or the card access number printed on a card. */
export type CanKey = { can: string };
export type ChipKey = MrzKey | CanKey;
const isCan = (key: ChipKey): key is CanKey => 'can' in key;

/** How the chip was opened: PACE when its EF.CardAccess offers a protocol, else Basic Access Control. */
export type Access = {
  method: 'PACE' | 'BAC';
  /** The cipher and the group, in a few words. */
  detail: string;
  cipher: CipherName;
  /** Which password the reader proved it knew. */
  password: 'MRZ' | 'CAN';
  /** For PACE: how the nonce was mapped, the kind of key agreement, and the group it ran in. */
  mapping?: Mapping;
  agreement?: 'DH' | 'ECDH';
  group?: string;
  /** Every PACE protocol the chip offered, by name. The strongest was used. */
  offered: string[];
};

export const COPY_CHECKS = ['Active Authentication', 'Chip Authentication', 'Chip Authentication mapping'] as const;

/** One check that the chip is the original and not a copy of its files. */
export type CloneCheck = {
  method: (typeof COPY_CHECKS)[number];
  ok: boolean;
  /** The algorithms used, or why it failed. */
  detail: string;
};

export type CloneResult = {
  /** The checks that ran. Empty if the chip offers none: then its files are genuine but could have been copied to another chip. */
  checks: CloneCheck[];
  /** True if a check ran and all that ran passed, false if one failed, null if the chip offers none. */
  ok: boolean | null;
  /** The chip also lists Terminal Authentication, which guards fingerprints and irises. This reader cannot do it. */
  terminalAuthentication: boolean;
};

/** Optional details from data groups 11 and 12, when the chip holds them. */
export type Extras = { fullName?: string; personalNumber?: string; placeOfBirth?: string; address?: string; issuingAuthority?: string; dateOfIssue?: string };

export type ChipRead = {
  access: Access;
  /** What the chip says is printed on the document. */
  mrz: Mrz;
  /** The chip's zone names the same document as the key it was opened with. Always true for a card access number, which the zone does not hold. */
  matchesKey: boolean;
  /** The size of the face image file, in bytes. */
  faceBytes: number;
  /** The face image as the chip stores it, ready to show, if it is a JPEG or JPEG 2000. */
  face: { uri: string; kind: 'JPEG' | 'JPEG 2000' } | null;
  passive: PassiveResult;
  clone: CloneResult;
  extras: Extras;
  /** The data groups read, and those the chip lists but this reader did not ask for or was refused. */
  dataGroups: { read: number[]; skipped: number[] };
  /** The version of the logical data structure, from EF.COM or the security object. */
  ldsVersion: string | null;
  /** The chip is what it says: the files are intact, signed, the signer is trusted, and no check for a copy failed. */
  genuine: boolean;
  /** The security object and the files as the chip gave them, for a server that checks the signature itself. */
  raw: { sod: Bytes; files: Record<number, Bytes>; activeSignature?: Bytes };
};

function zoneOf(dg1: Bytes): string {
  let at = readLength(dg1, 1).start;
  if (dg1[at] !== 0x5f || dg1[at + 1] !== 0x1f) throw new Error('The first data group holds no machine readable zone');
  const { length, start } = readLength(dg1, at + 2);
  at = start;
  return text(dg1.subarray(at, at + length));
}

const starts = (b: Bytes, at: number, magic: number[]) => magic.every((m, i) => b[at + i] === m);

/** Finds the photo inside the face file. It sits after a biometric header, as a whole JPEG or JPEG 2000 file. */
export function faceImage(dg2: Bytes): ChipRead['face'] {
  for (let at = 0; at < dg2.length - 12; at++) {
    const jpeg = starts(dg2, at, [0xff, 0xd8, 0xff]);
    const jp2 = starts(dg2, at, [0x00, 0x00, 0x00, 0x0c, 0x6a, 0x50, 0x20, 0x20]) || starts(dg2, at, [0xff, 0x4f, 0xff, 0x51]);
    if (jpeg || jp2) return { kind: jpeg ? 'JPEG' : 'JPEG 2000', uri: `data:image/${jpeg ? 'jpeg' : 'jp2'};base64,${forge.util.encode64(toBinary(dg2.subarray(at)))}` };
  }
  return null;
}

export type Progress = (step: 'opening' | 'details' | 'photo' | 'signature' | 'copy' | 'checking', fraction?: number) => void;

const WRONG_KEY = (status?: number) => status !== undefined && ((status & 0xfff0) === 0x63c0 || status === 0x6300);

export type Opened = { session: Session; access: Access; pace?: PaceSession; cardAccess?: SecurityInfos };

/**
 * Opens a session with the chip. Reads EF.CardAccess first: if it offers PACE, runs the strongest protocol on
 * offer. If there is no EF.CardAccess, or PACE fails for any reason other than a wrong key, it falls back to Basic
 * Access Control, as Doc 9303 allows, unless the key is a card access number, which only PACE takes. The passport
 * application is not selected yet after PACE, so that EF.CardSecurity can be read first.
 */
export async function openChip(send: Transceive, key: ChipKey | string, random: (n: number) => Bytes = randomBytes): Promise<Opened> {
  const password: Password = typeof key === 'string' ? { kind: 'MRZ', information: key } : isCan(key) ? { kind: 'CAN', number: key.can } : { kind: 'MRZ', information: mrzInformation(key) };
  let cardAccess: SecurityInfos | undefined;
  try {
    await selectMasterFile(send);
    const file = await readPlainFile(send, FILE.cardAccess);
    if (file) cardAccess = securityInfosOf(file);
  } catch {}
  const infos = cardAccess?.pace ?? [];
  const offered = infos.map((i) => PACE_PROTOCOLS[i.protocol]?.name ?? i.protocol);
  const info = choosePace(infos, cardAccess?.paceParameters);
  let failure: unknown;
  if (info) {
    try {
      const session = await pace(send, info, password, random, infos.length > 1, cardAccess?.paceParameters);
      return { session, pace: session, cardAccess, access: { method: 'PACE', detail: `${session.cipher}, ${session.group}`, cipher: session.cipher, password: password.kind, mapping: session.mapping, agreement: session.agreement, group: session.group, offered } };
    } catch (e) {
      if (e instanceof ChipError && WRONG_KEY(e.status)) throw e;
      failure = e;
    }
  }
  if (password.kind === 'CAN') {
    if (failure) throw failure;
    throw new ChipError(infos.length ? 'This chip offers no PACE protocol the reader can run, and a card access number only works with PACE.' : 'This chip does not offer PACE, and a card access number only works with PACE. Use the machine readable zone instead.');
  }
  const session = await basicAccessControl(send, password.information, random);
  return { session, cardAccess, access: { method: 'BAC', detail: infos.length ? '3DES, after PACE failed' : '3DES', cipher: '3DES', password: 'MRZ', offered } };
}

/** The fields of data groups 11 and 12 this reader shows: each is a tag from the 5F page followed by text. */
const EXTRA_TAGS: Record<number, keyof Extras> = { 0x0e: 'fullName', 0x10: 'personalNumber', 0x11: 'placeOfBirth', 0x42: 'address', 0x19: 'issuingAuthority', 0x26: 'dateOfIssue' };

export function parseExtras(file: Bytes): Extras {
  const out: Extras = {};
  const outer = readLength(file, 1);
  for (let at = outer.start; at < outer.start + outer.length; ) {
    const two = (file[at] & 0x1f) === 0x1f;
    const { start, length } = readLength(file, at + (two ? 2 : 1));
    const field = file[at] === 0x5f ? EXTRA_TAGS[file[at + 1]] : undefined;
    if (field) out[field] = text(file.subarray(start, start + length)).replace(/<+/g, ' ').trim();
    at = start + length;
  }
  return out;
}

/** The version in EF.COM: four digits after tag 5F01, "0107" for 1.7. */
function comVersion(com: Bytes): string | null {
  const { start } = readLength(com, 1);
  if (com[start] !== 0x5f || com[start + 1] !== 0x01) return null;
  const digits = text(com.subarray(start + 3, start + 3 + com[start + 2]));
  return /^\d{4}$/.test(digits) ? `${Number(digits.slice(0, 2))}.${Number(digits.slice(2))}` : null;
}

export type ReadOptions = CheckOptions & { activeChallenge?: Bytes };

export async function readPassport(send: Transceive, key: ChipKey, anchors: Anchor[], random: (n: number) => Bytes = randomBytes, onProgress?: Progress, options: ReadOptions = {}): Promise<ChipRead> {
  onProgress?.('opening');
  const opened = await openChip(send, key, random);
  const { access } = opened;
  let session = opened.session;
  const checks: CloneCheck[] = [];

  let cardSecurity: Bytes | null = null;
  if (opened.pace) {
    if (opened.pace.chipAuthentication) {
      try {
        cardSecurity = await readFile(send, session, FILE.cardSecurity);
      } catch (e) {
        if (!(e instanceof ChipError) || e.status === undefined) throw e;
      }
    }
    await selectApplication(send, session);
  }

  onProgress?.('signature');
  const sod = await readFile(send, session, FILE.sod);
  const listed = listedDataGroups(sod);
  const files: Record<number, Bytes> = {};
  const fetch = async (dataGroup: number, progress?: (have: number, total: number) => void) => {
    if (!listed.includes(dataGroup)) return null;
    try {
      files[dataGroup] = await readFile(send, session, dataGroupFile(dataGroup), progress);
    } catch (e) {
      // A chip may list a file and still refuse it. Only the two every document has are required.
      if (dataGroup <= 2 || !(e instanceof ChipError) || e.status === undefined) throw e;
      return null;
    }
    return files[dataGroup];
  };

  onProgress?.('copy');
  const dg14 = await fetch(14);
  let infos: SecurityInfos | undefined;
  try {
    if (dg14) infos = parseSecurityInfos(parse(toBinary(dg14.subarray(readLength(dg14, 1).start))));
  } catch {}

  let mappingCheck: { key: ReturnType<typeof agreementKey>; source: string } | null = null;
  if (opened.pace?.chipAuthentication) {
    checks.push({ method: 'Chip Authentication mapping', ok: false, detail: 'The chip’s static key could not be read' });
  } else {
    const choice = infos && chooseChipAuthentication(infos);
    if (choice) {
      const check: CloneCheck = { method: 'Chip Authentication', ok: false, detail: `${choice.group.kind} on ${choice.group.name}, ${choice.cipher}` };
      checks.push(check);
      try {
        session = await chipAuthenticate(send, session, choice, random);
        // Only the chip that holds the private key can answer on the new keys.
        await exchange(send, session, Uint8Array.of(0x00, 0xa4, 0x02, 0x0c), Uint8Array.of(FILE.dg1 >> 8, FILE.dg1 & 0xff), undefined, 'Selecting a file');
        check.ok = true;
      } catch (e) {
        check.detail = `${check.detail}. ${e instanceof Error ? e.message : 'It failed'}`;
        // The chip has moved to keys the reader does not share, so the old session is gone. Open the chip again
        // to read the rest, with the failure on the record.
        const again = await openChip(send, key, random);
        session = again.session;
        if (again.pace) await selectApplication(send, session);
      }
    }
  }

  let activeSignature: Bytes | undefined;
  const dg15 = await fetch(15);
  if (dg15) {
    const check: CloneCheck = { method: 'Active Authentication', ok: false, detail: '' };
    checks.push(check);
    try {
      const result = await activeAuthenticate(send, session, dg15, random, infos, options.activeChallenge);
      activeSignature = result.signature;
      check.ok = result.ok;
      check.detail = result.scheme === 'unsupported' ? 'The chip’s key is of a kind this reader does not check' : `${result.scheme}${result.hash ? `, ${result.hash}` : ''}`;
    } catch (e) {
      check.detail = e instanceof Error ? e.message : 'It failed';
    }
  }

  onProgress?.('details');
  const dg1 = (await fetch(1)) ?? (await readFile(send, session, FILE.dg1));
  files[1] = dg1;
  onProgress?.('photo', 0);
  const dg2 = (await fetch(2, (have, total) => onProgress?.('photo', have / total))) ?? (await readFile(send, session, FILE.dg2));
  files[2] = dg2;
  const extras = { ...(await fetch(11).then((f) => (f ? parseExtras(f) : {}))), ...(await fetch(12).then((f) => (f ? parseExtras(f) : {}))) };
  let com: Bytes | null = null;
  try {
    com = await readFile(send, session, FILE.com);
  } catch (e) {
    if (!(e instanceof ChipError) || e.status === undefined) throw e;
  }

  onProgress?.('checking');
  const mrz = parseMrz(zoneOf(dg1));
  const passive = verifySod(sod, files, anchors, mrz.issuingState, options);
  const hashOk = (dataGroup: number) => passive.hashes.find((h) => h.dataGroup === dataGroup)?.ok === true;

  if (opened.pace?.chipAuthentication) {
    const check = checks[0];
    const id = opened.pace.parameterId;
    const keyIn = (from?: SecurityInfos) => from?.chipAuthenticationKeys.find((k) => k.keyId === id) ?? (from?.chipAuthenticationKeys.length === 1 ? from.chipAuthenticationKeys[0] : undefined);
    try {
      if (cardSecurity) {
        const signed = verifyCardSecurity(cardSecurity, anchors, mrz.issuingState, options);
        const found = keyIn(signed.infos);
        if (found && signed.ok) mappingCheck = { key: agreementKey(found.spki), source: 'EF.CardSecurity' };
        else if (found) check.detail = 'EF.CardSecurity, which holds the chip’s static key, is not signed by a trusted signer';
      }
      // Data group 14 holds the same key, under the same country's signature, on chips with no EF.CardSecurity.
      const fallback = !mappingCheck && keyIn(infos);
      if (fallback && hashOk(14)) mappingCheck = { key: agreementKey(fallback.spki), source: 'data group 14' };
      if (mappingCheck) {
        const { group, publicKey } = mappingCheck.key;
        check.ok = chipAuthenticationMappingHolds(group, opened.pace, publicKey);
        check.detail = `${group.name}, static key from ${mappingCheck.source}`;
      }
    } catch (e) {
      check.detail = e instanceof Error ? e.message : 'It failed';
    }
  }
  // A check for a copy rests on a key the issuing country signed. If that file's hash does not hold, neither does the check.
  for (const check of checks) {
    if (check.method === 'Chip Authentication' && check.ok && !hashOk(14)) Object.assign(check, { ok: false, detail: `${check.detail}. Data group 14, which holds the chip’s key, does not match the security object` });
    if (check.method === 'Active Authentication' && check.ok && !hashOk(15)) Object.assign(check, { ok: false, detail: `${check.detail}. Data group 15, which holds the chip’s key, does not match the security object` });
  }
  const clone: CloneResult = { checks, ok: checks.length ? checks.every((c) => c.ok) : null, terminalAuthentication: !!infos?.terminalAuthentication || listed.includes(3) || listed.includes(4) };

  const matchesKey = isCan(key) ? mrz.checksOk : mrz.checksOk && mrz.documentNumber === key.documentNumber && mrz.birthDate === key.birthDate && mrz.expiryDate === key.expiryDate;
  const read = Object.keys(files).map(Number).sort((one, two) => one - two);
  return {
    access,
    mrz,
    matchesKey,
    faceBytes: dg2.length,
    face: faceImage(dg2),
    passive,
    clone,
    extras,
    dataGroups: { read, skipped: listed.filter((d) => !read.includes(d)) },
    ldsVersion: passive.ldsVersion ?? (com && comVersion(com)),
    genuine: passive.ok && matchesKey && clone.ok !== false,
    raw: activeSignature ? { sod, files, activeSignature } : { sod, files },
  };
}
