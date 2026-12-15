// What a chip read is worth as identity evidence. NIST SP 800-63A asks, for IAL2, for evidence of the strongest
// kind, checked by its digital signature, and then for the person to be matched to it. A passport chip that carries
// its country's signature, read and checked here, is that evidence. The match to a face is a separate step that
// this reader does not do, so a read can meet the evidence bar and still leave the person unverified.
import type { ChipRead } from './reader';

export type Proofing = {
  /** The files are intact, the issuing country signed them, a trusted list vouches for the signer, and no copy check failed. */
  genuine: boolean;
  /** The document had not expired on the day of the read. */
  current: boolean;
  /** The chip gave up a photo a face could be matched against. */
  photo: boolean;
  /** All three: the evidence IAL2 asks for, short of matching the person to it. */
  evidence: boolean;
};

/** The last moment of the expiry day printed in the zone. Passports expire this century, so YY is 20YY. */
export function expiry(yymmdd: string): Date {
  return new Date(Date.UTC(2000 + Number(yymmdd.slice(0, 2)), Number(yymmdd.slice(2, 4)) - 1, Number(yymmdd.slice(4, 6)), 23, 59, 59));
}

export function proofing(read: Pick<ChipRead, 'genuine' | 'mrz' | 'face'>, now = new Date()): Proofing {
  const genuine = read.genuine;
  const current = /^\d{6}$/.test(read.mrz.expiryDate) && expiry(read.mrz.expiryDate) >= now;
  const photo = !!read.face;
  return { genuine, current, photo, evidence: genuine && current && photo };
}
