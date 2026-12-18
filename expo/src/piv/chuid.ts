// The Card Holder Unique Identifier (SP 800-73-4, part 1, 3.1.2) and the FASC-N inside it (TIG SCEPACS 2.3).
// The FASC-N is 40 characters of 5 bits each: four data bits, least significant first, and an odd parity bit.
import { concat, readLength, type Bytes } from '../chip/bytes';
import { tlvs } from './card';
import { uuidText } from './x509';

const SS = 11; // start sentinel
const FS = 13; // field separator
const ES = 15; // end sentinel

export type Fascn = {
  agency: string;
  system: string;
  credential: string;
  series: string;
  issue: string;
  person: string;
  category: string;
  organization: string;
  association: string;
};

/** The 40 five-bit characters of a FASC-N, checking each one's parity. */
function characters(b: Bytes): number[] {
  const bits: number[] = [];
  for (const byte of b) for (let i = 7; i >= 0; i--) bits.push((byte >> i) & 1);
  const out: number[] = [];
  for (let i = 0; i + 5 <= bits.length && out.length < 40; i += 5) {
    const [b0, b1, b2, b3, p] = bits.slice(i, i + 5);
    if ((b0 + b1 + b2 + b3 + p) % 2 !== 1) throw new Error('A FASC-N character fails its parity check');
    out.push(b0 | (b1 << 1) | (b2 << 2) | (b3 << 3));
  }
  return out;
}

export function decodeFascn(b: Bytes): Fascn {
  if (b.length !== 25) throw new Error('A FASC-N is 25 bytes');
  const c = characters(b);
  const digits = (from: number, n: number) => c.slice(from, from + n).map((d) => {
    if (d > 9) throw new Error('A FASC-N field holds something other than a digit');
    return String(d);
  }).join('');
  const expect = (at: number, code: number) => {
    if (c[at] !== code) throw new Error('A FASC-N separator is out of place');
  };
  expect(0, SS);
  expect(5, FS);
  expect(10, FS);
  expect(17, FS);
  expect(19, FS);
  expect(21, FS);
  expect(38, ES);
  let lrc = 0;
  for (const d of c.slice(0, 39)) lrc ^= d;
  if (lrc !== c[39]) throw new Error('The FASC-N check character does not match');
  return {
    agency: digits(1, 4),
    system: digits(6, 4),
    credential: digits(11, 6),
    series: digits(18, 1),
    issue: digits(20, 1),
    person: digits(22, 10),
    category: digits(32, 1),
    organization: digits(33, 4),
    association: digits(37, 1),
  };
}

/** The reverse, for the sample card. */
export function encodeFascn(f: Fascn): Bytes {
  const c: number[] = [SS];
  const put = (s: string) => c.push(...Array.from(s, Number));
  put(f.agency);
  c.push(FS);
  put(f.system);
  c.push(FS);
  put(f.credential);
  c.push(FS);
  put(f.series);
  c.push(FS);
  put(f.issue);
  c.push(FS);
  put(f.person + f.category + f.organization + f.association);
  c.push(ES);
  c.push(c.reduce((a, d) => a ^ d, 0));
  const bits: number[] = [];
  for (const d of c) {
    const four = [d & 1, (d >> 1) & 1, (d >> 2) & 1, (d >> 3) & 1];
    bits.push(...four, (four.reduce((a, x) => a + x, 0) + 1) % 2);
  }
  const out = new Uint8Array(25);
  bits.forEach((bit, i) => (out[i >> 3] |= bit << (7 - (i & 7))));
  return out;
}

export type Chuid = {
  /** Every field but the signature and the error detection code, as stored: what the issuer signed. */
  signedFields: Bytes;
  signature?: Bytes;
  fascn?: Bytes;
  guid?: Bytes;
  /** As YYYY-MM-DD. */
  expires?: string;
  signed: boolean;
};

export function readChuid(value: Bytes): Chuid {
  const t = tlvs(value);
  const kept: Bytes[] = [];
  for (let i = 0; i < value.length; ) {
    const { length, start } = readLength(value, i + 1);
    if (value[i] !== 0x3e && value[i] !== 0xfe) kept.push(value.subarray(i, start + length));
    i = start + length;
  }
  const date = t.get(0x35);
  const text = date ? String.fromCharCode(...date) : undefined;
  return {
    signedFields: concat(...kept),
    signature: t.get(0x3e)?.length ? t.get(0x3e) : undefined,
    fascn: t.get(0x30),
    guid: t.get(0x34),
    expires: text && /^\d{8}$/.test(text) ? `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6, 8)}` : undefined,
    signed: (t.get(0x3e)?.length ?? 0) > 0,
  };
}

export const guidText = (g: Bytes) => uuidText(g);

/** Agency codes from SP 800-87 for the agencies whose cards this concept has in mind. Others show as their code. */
export const AGENCIES: Record<string, string> = {
  '2000': 'Department of the Treasury',
  '2050': 'Internal Revenue Service',
  '4700': 'General Services Administration',
  '7000': 'Department of Homeland Security',
  '9700': 'Department of Defense',
  '9999': 'Sample agency',
};

/** The person's tie to the organization, the last digit of a FASC-N. */
export const ASSOCIATIONS: Record<string, string> = {
  '1': 'Employee',
  '2': 'Civil',
  '3': 'Executive staff',
  '4': 'Uniformed service',
  '5': 'Contractor',
  '6': 'Organizational affiliate',
  '7': 'Organizational beneficiary',
};

