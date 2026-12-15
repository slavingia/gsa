// Reads the PDF417 barcode on the back of a US or Canadian driver's license or ID card, as laid out in the AAMVA
// DL/ID Card Design Standard (versions 1 to 10). The barcode is plain text and nothing in it is signed: anyone can
// print one that says anything. What this reads is what the card claims, never proof of it.
//
// The layout: a compliance indicator "@", three separator characters, the file type "ANSI " (some early cards say
// "AAMVA"), the issuer's six-digit IIN, the AAMVA version, the jurisdiction's own version (from version 2), the
// number of subfiles, and a ten-character designator for each: type, offset and length. A subfile starts with its
// type, "DL" or "ID", then holds elements, each a three-letter ID and a value, one to a line.

import { jurisdictionOf, type Jurisdiction } from './iin';

/** A date as numbers, so the screen can show it however it likes. */
export type CardDate = { year: number; month: number; day: number };

export type License = {
  /** "DL" for a driver's license, "ID" for an ID card. */
  kind: 'DL' | 'ID';
  version: number;
  jurisdictionVersion: number | null;
  iin: string;
  /** Who issued the card, from the IIN or, failing that, the state on the card. */
  issuer: Jurisdiction | null;
  family: string;
  first: string;
  middle: string;
  suffix: string;
  born: CardDate | null;
  expires: CardDate | null;
  issued: CardDate | null;
  number: string;
  /** Class of license, such as "D". Empty on an ID card. */
  vehicleClass: string;
  street: string;
  street2: string;
  city: string;
  state: string;
  postalCode: string;
  sex: 'Male' | 'Female' | 'Not specified' | '';
  eyes: string;
  /** As printed, such as "5 ft 9 in" or "175 cm". */
  height: string;
  /** True when DDA is F, false when it is N, null when the card does not say (before version 5, or left out). */
  realId: boolean | null;
  discriminator: string;
  donor: boolean;
  veteran: boolean;
  /** Every element read, by its three-letter ID, for anything not named above. */
  elements: Record<string, string>;
};

const EYES: Record<string, string> = { BLK: 'Black', BLU: 'Blue', BRO: 'Brown', DIC: 'Dichromatic', GRY: 'Gray', GRN: 'Green', HAZ: 'Hazel', MAR: 'Maroon', PNK: 'Pink', UNK: 'Unknown' };

/** Takes the text a scanner gives back and returns the card it describes, or throws if it is not an AAMVA barcode. */
export function parseAamva(raw: string): License {
  // Scanners differ in what they do with the control characters: some keep them, some turn CR into LF or the other
  // way round, some drop the record separator. Settle them first, then rely on the letters, not the separators.
  const text = raw.replace(/^﻿/, '');
  const at = text.indexOf('@');
  if (at < 0) throw new Error('This is not a license barcode: there is no compliance indicator.');
  const header = /(ANSI |AAMVA)(\d{6})(\d{2})/.exec(text.slice(at, at + 40));
  if (!header) throw new Error('This is not a license barcode: the header is missing.');
  const iin = header[2];
  const version = Number(header[3]);
  let p = at + header.index + header[0].length;
  // From version 2 the header carries the jurisdiction's own version before the count. Version 1 has none, though
  // some version 1 cards put it in anyway, so look for where the designators start.
  let jurisdictionVersion: number | null = null;
  if (version >= 2 || !/^\d{2}(DL|ID)\d{8}/.test(text.slice(p))) {
    jurisdictionVersion = Number(text.slice(p, p + 2));
    p += 2;
  }
  const count = Number(text.slice(p, p + 2)) || 1;
  p += 2;
  const designators: { type: string; offset: number; length: number }[] = [];
  for (let i = 0; i < count; i++) {
    const d = /^([A-Z]{2})(\d{4})(\d{4})/.exec(text.slice(p, p + 10));
    if (!d) break;
    designators.push({ type: d[1], offset: Number(d[2]), length: Number(d[3]) });
    p += 10;
  }
  const main = designators.find((d) => d.type === 'DL' || d.type === 'ID');
  const kind: 'DL' | 'ID' = main?.type === 'ID' ? 'ID' : 'DL';

  // The offsets count from the "@", but a scanner that dropped or doubled a separator shifts every subfile. Trust
  // the offset when the subfile's type is where it says, and otherwise look for the type after the designators.
  let body = '';
  if (main) {
    const start = at + main.offset;
    if (text.slice(start, start + 2) === main.type) body = text.slice(start + 2, start + main.length);
    else {
      const found = text.indexOf(main.type, p);
      if (found >= 0) body = text.slice(found + 2, found + main.length + 4);
    }
  }
  if (!body) {
    const found = text.slice(p).search(/(DL|ID)[A-Z]{3}/);
    if (found < 0) throw new Error('This license barcode has no DL or ID subfile.');
    body = text.slice(p + found + 2);
  }

  const elements: Record<string, string> = {};
  for (const line of body.split(/[\r\n\u001e]+/)) {
    const m = /^([A-Z]{3})(.*)$/.exec(line.trim());
    if (!m) continue;
    if (!(m[1] in elements)) elements[m[1]] = m[2].trim();
  }
  if (Object.keys(elements).length === 0) throw new Error('This license barcode has no fields in it.');

  const get = (id: string) => clean(elements[id] ?? '');
  const issuer = jurisdictionOf(iin) ?? jurisdictionOf(get('DAJ'));
  const country = issuer?.country ?? (get('DCG') === 'CAN' ? 'CA' : 'US');
  // Version 1 writes every date year first. Later versions write them month first in the US and year first in Canada.
  const yearFirst = version < 2 || country === 'CA';
  const date = (id: string) => parseDate(get(id), yearFirst);

  // Names: version 1 has one full name (DAA). Versions 2 and 3 have family (DCS) and given names (DCT). From version
  // 4, first (DAC) and middle (DAD) are apart. Some jurisdictions still fill DAA or DCT later on, so take what is there.
  let family = get('DCS') || get('DAB');
  let first = get('DAC');
  let middle = get('DAD');
  const given = get('DCT');
  if (!first && given) [first, middle = ''] = splitGiven(given);
  const full = get('DAA');
  if (!family && full) {
    const parts = full.includes(',') ? full.split(',').map((s) => s.trim()) : full.split(/\s+/);
    // Commas mean family name first. Spaces mean first name first.
    if (full.includes(',')) [family = '', first = first || parts[1] || '', middle = middle || parts.slice(2).join(' ')] = parts;
    else {
      family = parts[parts.length - 1] ?? '';
      first = first || parts[0] || '';
      middle = middle || parts.slice(1, -1).join(' ');
    }
  }

  const dda = get('DDA');
  return {
    kind,
    version,
    jurisdictionVersion,
    iin,
    issuer,
    family,
    first,
    middle,
    suffix: get('DCU') || get('DAE'),
    born: date('DBB'),
    expires: date('DBA'),
    issued: date('DBD'),
    number: get('DAQ'),
    vehicleClass: get('DCA') || get('DAR'),
    street: get('DAG'),
    street2: get('DAH'),
    city: get('DAI'),
    state: get('DAJ'),
    postalCode: postal(get('DAK'), country),
    sex: sexOf(get('DBC')),
    eyes: EYES[get('DAY').toUpperCase()] ?? get('DAY'),
    height: heightOf(get('DAU')),
    realId: dda === 'F' ? true : dda === 'N' ? false : null,
    discriminator: get('DCF'),
    donor: get('DDK') === '1',
    veteran: get('DDL') === '1',
    elements,
  };
}

/** Is the card past its expiry date on the given day? Null when the card gives no expiry date. */
export function isExpired(card: License, today = new Date()): boolean | null {
  const e = card.expires;
  if (!e) return null;
  const t = today.getFullYear() * 10000 + (today.getMonth() + 1) * 100 + today.getDate();
  return e.year * 10000 + e.month * 100 + e.day < t;
}

/** "Jordan A Rivera" */
export function fullName(card: License) {
  return [card.first, card.middle, card.family, card.suffix].filter(Boolean).join(' ');
}

/** "04/12/1988", the way US cards print a date. */
export function showDate(d: CardDate | null) {
  if (!d) return 'Not on the card';
  return `${String(d.month).padStart(2, '0')}/${String(d.day).padStart(2, '0')}/${d.year}`;
}

// Cards pad fields with spaces, and write "NONE" or "unavl" for a field that does not apply.
function clean(v: string) {
  const s = v.trim();
  return /^(NONE|UNAVL|UNAVAILABLE)$/i.test(s) ? '' : s;
}

function splitGiven(given: string): [string, string] {
  const parts = given.includes(',') ? given.split(',').map((s) => s.trim()) : given.split(/\s+/);
  return [parts[0] ?? '', parts.slice(1).join(' ')];
}

function parseDate(v: string, yearFirst: boolean): CardDate | null {
  const d = v.replace(/\D/g, '');
  if (d.length !== 8) return null;
  const tryRead = (y: string, m: string, day: string) => {
    const date = { year: Number(y), month: Number(m), day: Number(day) };
    return date.month >= 1 && date.month <= 12 && date.day >= 1 && date.day <= 31 && date.year > 1800 ? date : null;
  };
  const ymd = () => tryRead(d.slice(0, 4), d.slice(4, 6), d.slice(6, 8));
  const mdy = () => tryRead(d.slice(4, 8), d.slice(0, 2), d.slice(2, 4));
  // A card that does not follow its own country's order still has only one reading that is a real date, mostly.
  return yearFirst ? (ymd() ?? mdy()) : (mdy() ?? ymd());
}

function postal(v: string, country: 'US' | 'CA') {
  if (country === 'CA') return v.replace(/\s+/g, '').replace(/^(.{3})(.{3})$/, '$1 $2');
  // US cards pad the ZIP+4 with zeros when there is no +4.
  const z = v.replace(/\D/g, '');
  if (z.length === 9) return z.endsWith('0000') ? z.slice(0, 5) : `${z.slice(0, 5)}-${z.slice(5)}`;
  return z.slice(0, 5) || v;
}

function sexOf(v: string): License['sex'] {
  if (v === '1' || v.toUpperCase() === 'M') return 'Male';
  if (v === '2' || v.toUpperCase() === 'F') return 'Female';
  if (v === '9' || v.toUpperCase() === 'X') return 'Not specified';
  return '';
}

function heightOf(v: string) {
  const s = v.toLowerCase().replace(/\s+/g, ' ').trim();
  if (!s) return '';
  const cm = /^(\d{2,3}) ?cm$/.exec(s);
  if (cm) return `${Number(cm[1])} cm`;
  const inches = /^(\d{2,3}) ?in$/.exec(s);
  if (inches) {
    const n = Number(inches[1]);
    return `${Math.floor(n / 12)} ft ${n % 12} in`;
  }
  // Version 1 writes feet and inches together: "509" or "5-09".
  const fi = /^(\d)-?(\d{2})$/.exec(s);
  if (fi) return `${fi[1]} ft ${Number(fi[2])} in`;
  return v.trim();
}
