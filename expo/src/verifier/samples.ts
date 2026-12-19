import type { PersonaId } from '../data';
import { checkedRecords } from './proof';
import type { Records } from './questions';
import ana from './samples/ana.json';
import casey from './samples/casey.json';
import boundary from './samples/jordan-at-limit.json';
import jordan from './samples/jordan.json';
import rosa from './samples/rosa.json';

export function sampleRecords(person: PersonaId, atLimit: boolean) {
  const sample = { ana, casey, rosa, jordan: atLimit ? boundary : jordan }[person];
  return checkedRecords(sample as Records);
}
