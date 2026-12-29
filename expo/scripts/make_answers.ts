import { randomBytes } from '@noble/hashes/utils.js';
import { writeFileSync } from 'node:fs';

import { b64u } from '../src/online/b64';
import { keygen as issuerKeys } from '../src/verifier/bbs';
import { attributeBits, attributeKey, FACTS, type AgencyId } from '../src/verifier/facts';
import { F } from '../src/verifier/pedersen';
import { keygen as transportKeys } from '../src/verifier/signature';

const agencies: AgencyId[] = ['login', 'irs', 'va', 'ssa', 'dod', 'utah'];
const keys = Object.fromEntries(agencies.map((agency) => [agency, { bbs: issuerKeys(), transport: transportKeys() }]));
const write = (path: string, data: unknown) => writeFileSync(path, JSON.stringify(data, null, 2) + '\n');

type Sheet = Partial<Record<AgencyId, Record<string, number>>>;

function sheet(file: string, entries: Sheet) {
  const values: Record<string, number> = {};
  for (const f of FACTS) {
    const value = entries[f.agency]?.[f.attribute];
    if (value === undefined) continue;
    if (!Number.isSafeInteger(value) || value < 0 || value >= 2 ** attributeBits(f)) throw new Error(`Invalid ${f.id} for ${file}`);
    values[attributeKey(f)] = value;
  }
  write(`src/verifier/samples/${file}.json`, { subject: b64u(randomBytes(8)), values });
}

const no = { ssi: 0, ssdi: 0, retirement: 0, benefit: 0, 'ssn-match': 1, payee: 0 };
const civilian = { active: 0, dependent: 0, reserve: 0, retired: 0 };
const jordan = (agi: number): Sheet => ({
  login: { age: 38, person: 1 },
  irs: { agi, filed: 1, household: 4, 'no-balance': 1 },
  va: { veteran: 1, honorable: 1, rating: 30, 'post-911': 1, 'va-health': 1, survivor: 0 },
  ssa: { ...no, payee: 1 },
  dod: civilian,
  utah: { 'state-id': 1 },
});

write('src/verifier/samples/agency-keys.json', Object.fromEntries(agencies.map((a) => [a, { bbs: b64u(F.toBytes(keys[a].bbs.secret)), transport: b64u(F.toBytes(keys[a].transport.secret)) }])));
write('src/verifier/issuers.json', Object.fromEntries(agencies.map((a) => [a, { bbs: b64u(keys[a].bbs.publicKey), transport: b64u(keys[a].transport.publicKey) }])));
sheet('jordan', jordan(72410));
sheet('jordan-at-limit', jordan(44221));
sheet('jordan-between', jordan(38900));
sheet('casey', {
  login: { age: 30, person: 1 },
  irs: { agi: 45050, filed: 1, household: 2, 'no-balance': 1 },
  ssa: no,
  dod: { ...civilian, active: 1 },
});
sheet('ana', {
  login: { age: 35, person: 1 },
  irs: { agi: 38200, filed: 1, household: 2, 'no-balance': 0 },
});
sheet('rosa', {
  login: { age: 67, person: 1 },
  irs: { agi: 19840, filed: 1, household: 2, 'no-balance': 1 },
  va: { veteran: 0, honorable: 0, rating: 0, 'post-911': 0, 'va-health': 0, survivor: 1 },
  ssa: { ...no, ssi: 1, retirement: 1, benefit: 1180 },
});
