import { useMemo } from 'react';

import { useWallet } from '../store';
import { attributeKey, dollars, factsFrom, type AgencyId, type Fact } from './facts';
import { PROGRAMS, standing } from './programs';
import { sampleRecords } from './samples';

export function useRecords() {
  const { personaId, scenario } = useWallet();
  return useMemo(() => {
    try {
      return sampleRecords(personaId, scenario === 'answer-no');
    } catch {
      return null;
    }
  }, [personaId, scenario]);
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
  const { facts } = useWallet();
  const records = useRecords();
  return useMemo(() => PROGRAMS.map((program) => ({ program, standing: standing(program, records, facts) })), [facts, records]);
}
