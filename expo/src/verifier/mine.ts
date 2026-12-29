import { useMemo } from 'react';

import { useWallet } from '../store';
import { attributeKey, dollars, factsFrom, type AgencyId, type Fact } from './facts';
import { PROGRAMS, standing } from './programs';
import { sampleFor, sampleRecords } from './samples';

export function useRecords() {
  const { personaId, scenario, received, absent } = useWallet();
  return useMemo(() => {
    try {
      const records = sampleRecords(personaId, sampleFor(scenario));
      const kept = Object.entries(records.attributes).filter(([key]) => !absent.some((agency) => key.startsWith(agency + '.')));
      return { ...records, attributes: { ...Object.fromEntries(kept), ...received } };
    } catch {
      return null;
    }
  }, [personaId, scenario, received, absent]);
}

export function attributesFrom(agency: AgencyId) {
  const seen = new Set<string>();
  return factsFrom(agency).filter((f) => !seen.has(attributeKey(f)) && seen.add(attributeKey(f)));
}

export function own(f: Fact, value: number) {
  if (f.shape === 'status') return value ? 'Yes' : 'No';
  switch (f.id) {
    case 'age': return String(value);
    case 'agi': return dollars(value);
    case 'rating': return `${value}%`;
    case 'benefit': return `${dollars(value)} a month`;
    default: return value === 1 ? '1 person' : `${value} people`;
  }
}

export function useStandings() {
  const { facts, features } = useWallet();
  const records = useRecords();
  return useMemo(() => PROGRAMS.filter((p) => !p.feature || (p.feature === 'betweenJobs' && p.id !== 'unemployment' && features.includes(p.feature))).map((program) => ({ program, standing: standing(program, records, facts) })), [facts, features, records]);
}
