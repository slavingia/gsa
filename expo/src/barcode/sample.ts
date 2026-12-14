// Writes AAMVA barcode text, for the sample licenses that stand in where there is no camera and for the tests.
// Every name, number and address here comes from the made-up people in data.ts.

import { PERSONAS, type PersonaId } from '../data';

export type Payload = {
  iin: string;
  version: number;
  /** Left out for version 1, whose header has no jurisdiction version. */
  jurisdictionVersion?: number;
  kind?: 'DL' | 'ID';
  elements: [string, string][];
  /** Extra subfiles after the main one, such as a jurisdiction's own "ZO". */
  extra?: { type: string; elements: [string, string][] }[];
  /** "ANSI " from version 2 on. Some version 1 cards say "AAMVA". */
  fileType?: string;
};

/** The barcode text, with the separators the standard names: LF between elements, RS, CR after each subfile. */
export function encodeAamva(p: Payload): string {
  const subfiles = [{ type: p.kind ?? 'DL', elements: p.elements }, ...(p.extra ?? [])].map((s) => `${s.type}${s.elements.map(([id, v]) => `${id}${v}`).join('\n')}\r`);
  const versions = `${String(p.version).padStart(2, '0')}${p.jurisdictionVersion === undefined ? '' : String(p.jurisdictionVersion).padStart(2, '0')}`;
  const head = `@\n\u001e\r${p.fileType ?? 'ANSI '}${p.iin}${versions}${String(subfiles.length).padStart(2, '0')}`;
  let offset = head.length + subfiles.length * 10;
  const designators = subfiles.map((s, i) => {
    const type = i === 0 ? (p.kind ?? 'DL') : p.extra![i - 1].type;
    const d = `${type}${String(offset).padStart(4, '0')}${String(s.length).padStart(4, '0')}`;
    offset += s.length;
    return d;
  });
  return head + designators.join('') + subfiles.join('');
}

/** What each sample person's license says. Ana Lima has no US license, so she has none. */
const SAMPLES: Partial<Record<PersonaId, Payload>> = {
  // Jordan Rivera: an Ohio license, version 10, REAL ID.
  jordan: {
    iin: '636023',
    version: 10,
    jurisdictionVersion: 1,
    elements: [
      ['DCA', 'D'],
      ['DCB', 'NONE'],
      ['DCD', 'NONE'],
      ['DBA', '06302030'],
      ['DCS', 'RIVERA'],
      ['DAC', 'JORDAN'],
      ['DAD', 'NONE'],
      ['DBD', '06152022'],
      ['DBB', '04121988'],
      ['DBC', '1'],
      ['DAY', 'BRO'],
      ['DAU', '069 IN'],
      ['DAG', '12 SAMPLE ST'],
      ['DAI', 'COLUMBUS'],
      ['DAJ', 'OH'],
      ['DAK', '432150000  '],
      ['DAQ', 'SA000000'],
      ['DCF', '0000000000SAMPLE'],
      ['DCG', 'USA'],
      ['DDE', 'N'],
      ['DDF', 'N'],
      ['DDG', 'N'],
      ['DDA', 'F'],
      ['DDB', '07162021'],
      ['DDK', '1'],
      ['DDL', '1'],
    ],
    extra: [{ type: 'ZO', elements: [['ZOA', 'SAMPLE']] }],
  },
  // Casey Morgan: a Texas license from before the name change, version 8, still in the old name.
  casey: {
    iin: '636015',
    version: 8,
    jurisdictionVersion: 0,
    elements: [
      ['DAQ', '00000000'],
      ['DCS', 'WHITFIELD'],
      ['DDE', 'N'],
      ['DAC', 'CASEY'],
      ['DDF', 'N'],
      ['DAD', 'NONE'],
      ['DDG', 'N'],
      ['DCA', 'C'],
      ['DCB', 'NONE'],
      ['DCD', 'NONE'],
      ['DBD', '09032021'],
      ['DBB', '09031996'],
      ['DBA', '09032029'],
      ['DBC', '2'],
      ['DAU', '066 IN'],
      ['DAY', 'GRN'],
      ['DAG', '56 SAMPLE RD'],
      ['DAI', 'KILLEEN'],
      ['DAJ', 'TX'],
      ['DAK', '765410000'],
      ['DCF', '00000000000000000000'],
      ['DCG', 'USA'],
      ['DDA', 'F'],
      ['DDB', '07162021'],
    ],
  },
};

export function hasSample(id: PersonaId) {
  return id in SAMPLES;
}

/** The sample barcode for this person, or Jordan Rivera's for someone with no license. */
export function sampleBarcode(id: PersonaId): { text: string; holder: string } {
  const who = hasSample(id) ? id : 'jordan';
  return { text: encodeAamva(SAMPLES[who]!), holder: PERSONAS[who].name };
}
