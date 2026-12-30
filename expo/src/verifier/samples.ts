import type { PersonaId } from '../data';
import { attributeKey, dayOf, FACTS, freshness, type AgencyId } from './facts';
import { decode, F } from './pedersen';
import { issue } from './proof';
import type { Records } from './questions';
import ana from './samples/ana.json';
import secrets from './samples/agency-keys.json';
import casey from './samples/casey.json';
import boundary from './samples/jordan-at-limit.json';
import between from './samples/jordan-between.json';
import jordan from './samples/jordan.json';
import maya from './samples/maya.json';
import rosa from './samples/rosa.json';

export type Sheet = { subject: string; values: Record<string, number> };
export const ATTESTED_AGO = 2;
export const UNTIL_AHEAD = 348;
export const agencySecret = (agency: AgencyId, kind: 'bbs' | 'transport') => F.fromBytes(decode(secrets[agency][kind], 32));

export function issueSheet({ subject, values }: Sheet, today: number, attested = today - ATTESTED_AGO): Records {
  const attributes: Records['attributes'] = {};
  for (const f of FACTS) {
    const key = attributeKey(f);
    if (values[key] === undefined || attributes[key]) continue;
    const dated = { value: values[key], attested, ...(freshness(f).until ? { until: today + UNTIL_AHEAD } : {}) };
    attributes[key] = issue(f, subject, dated, agencySecret(f.agency, 'bbs'));
  }
  return { subject, attributes };
}

const made = new Map<string, Records>();

const BETWEEN = new Set(['claim', 'claim-first', 'answer', 'income', 'sealed']);

/** Which of Jordan’s sample years a start uses: `at-limit` answers a question no, and `between` lost a job part way through 2025. */
export const sampleFor = (scenario: string | null) => scenario === 'answer-no' ? true : BETWEEN.has(scenario ?? '') ? 'between' : false;

export function sampleRecords(person: PersonaId, year: boolean | 'between', now = Date.now()) {
  const today = dayOf(now);
  const name = `${person}/${year}/${today}`;
  const sheet: Sheet = { ana, casey, maya, rosa, jordan: year === 'between' ? between : year ? boundary : jordan }[person];
  if (!made.has(name)) made.set(name, issueSheet(sheet, today));
  return made.get(name)!;
}
