import type { PersonaId } from '../data';
import { attributeKey, dayOf, FACTS, freshness, type AgencyId } from './facts';
import { decode, F } from './pedersen';
import { issue } from './proof';
import type { Records } from './questions';
import ana from './samples/ana.json';
import secrets from './samples/agency-keys.json';
import casey from './samples/casey.json';
import boundary from './samples/jordan-at-limit.json';
import jordan from './samples/jordan.json';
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

export function sampleRecords(person: PersonaId, atLimit: boolean, now = Date.now()) {
  const today = dayOf(now);
  const name = `${person}/${atLimit}/${today}`;
  const sheet: Sheet = { ana, casey, rosa, jordan: atLimit ? boundary : jordan }[person];
  if (!made.has(name)) made.set(name, issueSheet(sheet, today));
  return made.get(name)!;
}
