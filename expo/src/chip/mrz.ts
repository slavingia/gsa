// The machine readable zone: the two lines at the foot of a passport's photo page, or the two or three lines on
// an identity card or residence permit. Three of its fields, each with a check digit, are the key that lets a
// reader talk to the chip.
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
  const number = documentNumber.length < 9 ? documentNumber.padEnd(9, '<') : documentNumber;
  return `${number}${checkDigit(number)}${birthDate}${checkDigit(birthDate)}${expiryDate}${checkDigit(expiryDate)}`;
}

export function accessKeys(information: string): { kEnc: Bytes; kMac: Bytes; seed: Bytes } {
  const seed = sha1(ascii(information)).subarray(0, 16);
  return { seed, kEnc: deriveKey(seed, 1), kMac: deriveKey(seed, 2) };
}

/** The three layouts: TD1 is a card with three lines of 30, TD2 a larger card with two lines of 36, TD3 a passport with two of 44. */
export type MrzFormat = 'TD1' | 'TD2' | 'TD3';

export type Mrz = {
  format: MrzFormat;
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
const names = (field: string) => {
  const [surname, given = ''] = field.split('<<');
  return { surname: clean(surname), givenNames: clean(given) };
};

/**
 * A document number on a card. One longer than nine characters runs on into the optional field: the check digit
 * position holds a filler, and the rest of the number and its check digit come first in the optional field.
 */
function cardNumber(nine: string, check: string, optional: string): { documentNumber: string; ok: boolean } {
  if (check !== '<') return { documentNumber: clean(nine), ok: checkDigit(nine) === check };
  const rest = optional.replace(/<+$/, '');
  if (!rest) return { documentNumber: clean(nine), ok: false };
  const documentNumber = nine + rest.slice(0, -1);
  return { documentNumber, ok: checkDigit(documentNumber) === rest.slice(-1) };
}

function parseTd3(zone: string): Mrz {
  const one = zone.slice(0, 44);
  const two = zone.slice(44);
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
  return { format: 'TD3', documentType: clean(one.slice(0, 2)), issuingState: one.slice(2, 5), ...names(one.slice(5)), documentNumber: clean(number), nationality: two.slice(10, 13), birthDate: birth, sex: two[20], expiryDate: expiry, checksOk };
}

function parseTd2(zone: string): Mrz {
  const one = zone.slice(0, 36);
  const two = zone.slice(36);
  const number = cardNumber(two.slice(0, 9), two[9], two.slice(28, 35));
  const birth = two.slice(13, 19);
  const expiry = two.slice(21, 27);
  const composite = two.slice(0, 10) + two.slice(13, 20) + two.slice(21, 35);
  const checksOk = number.ok && checkDigit(birth) === two[19] && checkDigit(expiry) === two[27] && checkDigit(composite) === two[35];
  return { format: 'TD2', documentType: clean(one.slice(0, 2)), issuingState: one.slice(2, 5), ...names(one.slice(5)), documentNumber: number.documentNumber, nationality: two.slice(10, 13), birthDate: birth, sex: two[20], expiryDate: expiry, checksOk };
}

function parseTd1(zone: string): Mrz {
  const one = zone.slice(0, 30);
  const two = zone.slice(30, 60);
  const number = cardNumber(one.slice(5, 14), one[14], one.slice(15));
  const birth = two.slice(0, 6);
  const expiry = two.slice(8, 14);
  const composite = one.slice(5) + two.slice(0, 7) + two.slice(8, 15) + two.slice(18, 29);
  const checksOk = number.ok && checkDigit(birth) === two[6] && checkDigit(expiry) === two[14] && checkDigit(composite) === two[29];
  return { format: 'TD1', documentType: clean(one.slice(0, 2)), issuingState: one.slice(2, 5), ...names(zone.slice(60)), documentNumber: number.documentNumber, nationality: two.slice(15, 18), birthDate: birth, sex: two[7], expiryDate: expiry, checksOk };
}

/** Parses a zone with its lines run together: 88 characters for a passport, 72 or 90 for a card. */
export function parseMrz(zone: string): Mrz {
  if (zone.length === 88) return parseTd3(zone);
  if (zone.length === 72) return parseTd2(zone);
  if (zone.length === 90) return parseTd1(zone);
  throw new Error('Not a machine readable zone of a known size');
}

type Fields = { issuingState: string; surname: string; givenNames: string; documentNumber: string; nationality: string; birthDate: string; sex: string; expiryDate: string };

/** Builds a card's three-line zone (TD1) from its fields, working out the check digits. `type` is I for an identity card. */
export function buildCardMrz(f: Fields, type = 'I'): string {
  const long = f.documentNumber.length > 9;
  const number = long ? f.documentNumber.slice(0, 9) : f.documentNumber.padEnd(9, '<');
  const optional = (long ? f.documentNumber.slice(9) + checkDigit(f.documentNumber) : '').padEnd(15, '<');
  const one = `${type.padEnd(2, '<')}${f.issuingState}${number}${long ? '<' : checkDigit(number)}${optional}`;
  const head = `${f.birthDate}${checkDigit(f.birthDate)}${f.sex}${f.expiryDate}${checkDigit(f.expiryDate)}${f.nationality}${'<'.repeat(11)}`;
  const composite = one.slice(5) + head.slice(0, 7) + head.slice(8, 15) + head.slice(18, 29);
  const three = `${f.surname}<<${f.givenNames.replace(/ /g, '<')}`.padEnd(30, '<').slice(0, 30);
  return one + head + checkDigit(composite) + three;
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
