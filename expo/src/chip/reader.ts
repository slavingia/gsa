// Reads a passport: opens the session, reads the files, and checks them. It is given a way to send a command to
// a chip and does not care what is on the other end. On a phone that is the NFC radio. Here it is a sample chip.
import forge from 'node-forge';

import { readLength, text, toBinary, type Bytes } from './bytes';
import { randomBytes } from './crypto';
import { mrzInformation, parseMrz, type Mrz, type MrzKey } from './mrz';
import { choosePace, pace, PACE_CURVES, PACE_PROTOCOLS, parseCardAccess } from './pace';
import { basicAccessControl, ChipError, FILE, readFile, readPlainFile, selectApplication, type Session, type Transceive } from './session';
import { verifySod, type Anchor, type PassiveResult } from './sod';

/** How the chip was opened: PACE when its EF.CardAccess offers a protocol this reader speaks, else Basic Access Control. */
export type Access = { method: 'PACE' | 'BAC'; detail: string };

export type ChipRead = {
  access: Access;
  /** What the chip says is printed on the photo page. */
  mrz: Mrz;
  /** The chip's zone names the same document as the key it was opened with. */
  matchesKey: boolean;
  /** The size of the face image file, in bytes. */
  faceBytes: number;
  /** The face image as the chip stores it, ready to show, if it is a JPEG or JPEG 2000. */
  face: { uri: string; kind: 'JPEG' | 'JPEG 2000' } | null;
  passive: PassiveResult;
  /** The chip is what it says: the files are intact, signed, and the signer is trusted. */
  genuine: boolean;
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

export type Progress = (step: 'opening' | 'details' | 'photo' | 'signature' | 'checking', fraction?: number) => void;

const WRONG_KEY = (status?: number) => status !== undefined && ((status & 0xfff0) === 0x63c0 || status === 0x6300);

/**
 * Opens a session with the chip. Reads EF.CardAccess first: if it offers PACE in a form this reader speaks, runs
 * PACE and then selects the passport application over the new session. If there is no EF.CardAccess, or PACE
 * fails for any reason other than a wrong key, it falls back to Basic Access Control, as Doc 9303 allows.
 */
export async function openChip(send: Transceive, information: string, random: (n: number) => Bytes = randomBytes): Promise<{ session: Session; access: Access }> {
  let cardAccess: Bytes | null = null;
  try {
    cardAccess = await readPlainFile(send, FILE.cardAccess);
  } catch {}
  const infos = cardAccess ? parseCardAccess(cardAccess) : [];
  const info = choosePace(infos);
  if (info) {
    try {
      const session = await pace(send, info, information, random, infos.length > 1);
      await selectApplication(send, session);
      return { session, access: { method: 'PACE', detail: `${PACE_PROTOCOLS[info.protocol].name}, ${PACE_CURVES[info.parameterId!].name}` } };
    } catch (e) {
      if (e instanceof ChipError && WRONG_KEY(e.status)) throw e;
    }
  }
  const session = await basicAccessControl(send, information, random);
  return { session, access: { method: 'BAC', detail: infos.length ? 'The chip’s PACE did not open, so Basic Access Control' : '3DES session keys' } };
}

export async function readPassport(send: Transceive, key: MrzKey, anchors: Anchor[], random?: (n: number) => Bytes, onProgress?: Progress): Promise<ChipRead> {
  onProgress?.('opening');
  const { session, access } = await openChip(send, mrzInformation(key), random);
  onProgress?.('details');
  const dg1 = await readFile(send, session, FILE.dg1);
  onProgress?.('photo', 0);
  const dg2 = await readFile(send, session, FILE.dg2, (have, total) => onProgress?.('photo', have / total));
  onProgress?.('signature');
  const sod = await readFile(send, session, FILE.sod);
  onProgress?.('checking');
  const mrz = parseMrz(zoneOf(dg1));
  const passive = verifySod(sod, { 1: dg1, 2: dg2 }, anchors, mrz.issuingState);
  const matchesKey = mrz.checksOk && mrz.documentNumber === key.documentNumber && mrz.birthDate === key.birthDate && mrz.expiryDate === key.expiryDate;
  return { access, mrz, matchesKey, faceBytes: dg2.length, face: faceImage(dg2), passive, genuine: passive.ok && matchesKey };
}
