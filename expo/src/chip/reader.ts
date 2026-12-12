// Reads a passport: opens the session, reads the files, and checks them. It is given a way to send a command to
// a chip and does not care what is on the other end. On a phone that is the NFC radio. Here it is a sample chip.
import { readLength, text, type Bytes } from './bytes';
import { mrzInformation, parseMrz, type Mrz, type MrzKey } from './mrz';
import { basicAccessControl, FILE, readFile, type Transceive } from './session';
import { verifySod, type PassiveResult } from './sod';

export type ChipRead = {
  /** What the chip says is printed on the photo page. */
  mrz: Mrz;
  /** The chip's zone names the same document as the key it was opened with. */
  matchesKey: boolean;
  /** The size of the face image file, in bytes. The image itself is not decoded here. */
  faceBytes: number;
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

export async function readPassport(send: Transceive, key: MrzKey, anchorsPem: string[], random?: (n: number) => Bytes): Promise<ChipRead> {
  const session = await basicAccessControl(send, mrzInformation(key), random);
  const dg1 = await readFile(send, session, FILE.dg1);
  const dg2 = await readFile(send, session, FILE.dg2);
  const sod = await readFile(send, session, FILE.sod);
  const mrz = parseMrz(zoneOf(dg1));
  const passive = verifySod(sod, { 1: dg1, 2: dg2 }, anchorsPem);
  const matchesKey = mrz.checksOk && mrz.documentNumber === key.documentNumber && mrz.birthDate === key.birthDate && mrz.expiryDate === key.expiryDate;
  return { mrz, matchesKey, faceBytes: dg2.length, passive, genuine: passive.ok && matchesKey };
}
