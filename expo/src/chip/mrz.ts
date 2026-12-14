// The machine readable zone: the two lines at the foot of a passport's photo page. Three of its fields, each
// with a check digit, are the key that lets a reader talk to the chip.
import { ascii, type Bytes } from './bytes';
import { deriveKey, sha1 } from './crypto';

const WEIGHTS = [7, 3, 1];

export function checkDigit(field: string): string {
  let sum = 0;
  for (let i = 0; i < field.length; i++) {
    const c = field[i];
    const value = c === '<' ? 0 : c >= '0' && c <= '9' ? c.charCodeAt(0) - 48 : c.charCodeAt(0) - 55;
    sum += value * WEIGHTS[i % 3];
  }
  return String(sum % 10);
}

export type MrzKey = { documentNumber: string; birthDate: string; expiryDate: string };

/** The document number, birth date and expiry date, each followed by its check digit. Dates are YYMMDD. */
export function mrzInformation({ documentNumber, birthDate, expiryDate }: MrzKey): string {
  const number = documentNumber.padEnd(9, '<');
  return `${number}${checkDigit(number)}${birthDate}${checkDigit(birthDate)}${expiryDate}${checkDigit(expiryDate)}`;
}

export function accessKeys(information: string): { kEnc: Bytes; kMac: Bytes; seed: Bytes } {
  const seed = sha1(ascii(information)).subarray(0, 16);
  return { seed, kEnc: deriveKey(seed, 1), kMac: deriveKey(seed, 2) };
}

export type Mrz = {
  documentType: string;
  issuingState: string;
  surname: string;
  givenNames: string;
  documentNumber: string;
  nationality: string;
  birthDate: string;
  sex: string;
  expiryDate: string;
  /** Every check digit in the zone agrees with its field. */
  checksOk: boolean;
};

const clean = (s: string) => s.replace(/</g, ' ').trim();

/** Parses the 88 characters of a passport's zone (the TD3 layout). */
export function parseMrz(zone: string): Mrz {
  if (zone.length !== 88) throw new Error('Not a passport-size machine readable zone');
  const one = zone.slice(0, 44);
  const two = zone.slice(44);
  const [surname, given = ''] = one.slice(5).split('<<');
  const number = two.slice(0, 9);
  const birth = two.slice(13, 19);
  const expiry = two.slice(21, 27);
  const personal = two.slice(28, 42);
  const composite = two.slice(0, 10) + two.slice(13, 20) + two.slice(21, 43);
  const checksOk =
    checkDigit(number) === two[9] &&
    checkDigit(birth) === two[19] &&
    checkDigit(expiry) === two[27] &&
    (two[42] === '<' ? /^<*$/.test(personal) : checkDigit(personal) === two[42]) &&
    checkDigit(composite) === two[43];
  return {
    documentType: clean(one.slice(0, 2)),
    issuingState: one.slice(2, 5),
    surname: clean(surname),
    givenNames: clean(given),
    documentNumber: clean(number),
    nationality: two.slice(10, 13),
    birthDate: birth,
    sex: two[20],
    expiryDate: expiry,
    checksOk,
  };
}

/** Builds a passport's zone from its fields, working out the check digits. */
export function buildMrz(f: { issuingState: string; surname: string; givenNames: string; documentNumber: string; nationality: string; birthDate: string; sex: string; expiryDate: string }): string {
  const one = `P<${f.issuingState}${f.surname}<<${f.givenNames.replace(/ /g, '<')}`.padEnd(44, '<').slice(0, 44);
  const number = f.documentNumber.padEnd(9, '<');
  const personal = '<'.repeat(14);
  const head = `${number}${checkDigit(number)}${f.nationality}${f.birthDate}${checkDigit(f.birthDate)}${f.sex}${f.expiryDate}${checkDigit(f.expiryDate)}${personal}${checkDigit(personal)}`;
  const composite = head.slice(0, 10) + head.slice(13, 20) + head.slice(21, 43);
  return one + head + checkDigit(composite);
}
