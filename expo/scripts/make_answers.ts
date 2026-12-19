import { randomBytes } from '@noble/hashes/utils.js';
import { writeFileSync } from 'node:fs';

import { b64u } from '../src/online/b64';
import { attributeBits, attributeKey, FACTS, type AgencyId } from '../src/verifier/facts';
import { commit } from '../src/verifier/pedersen';
import { attributeInput } from '../src/verifier/questions';
import { F } from '../src/verifier/pedersen';
import { keygen, sign } from '../src/verifier/signature';

const keys: Record<AgencyId, ReturnType<typeof keygen>> = { login: keygen(), irs: keygen(), va: keygen(), ssa: keygen(), dod: keygen() };
const write = (path: string, data: unknown) => writeFileSync(path, JSON.stringify(data, null, 2) + '\n');

type Sheet = Partial<Record<AgencyId, Record<string, number>>>;

function issue(file: string, sheet: Sheet) {
  const subject = b64u(randomBytes(8));
  const attributes: Record<string, unknown> = {};
  for (const f of FACTS) {
    const values = sheet[f.agency];
    if (!values || attributes[attributeKey(f)]) continue;
    const value = values[f.attribute];
    if (!Number.isSafeInteger(value) || value < 0 || value >= 2 ** attributeBits(f)) throw new Error(`Invalid ${f.id} for ${file}`);
    const opening = commit(value);
    const signature = b64u(sign(attributeInput(f, subject, opening.commitment), keys[f.agency].secret));
    attributes[attributeKey(f)] = { ...opening, signature };
  }
  write(`src/verifier/samples/${file}.json`, { subject, attributes });
}

const no = { ssi: 0, ssdi: 0, retirement: 0, benefit: 0, 'ssn-match': 1, payee: 0 };
const civilian = { active: 0, dependent: 0, reserve: 0, retired: 0 };
const jordan = (agi: number): Sheet => ({
  login: { age: 38, person: 1 },
  irs: { agi, filed: 1, household: 4, 'no-balance': 1 },
  va: { veteran: 1, honorable: 1, rating: 30, 'post-911': 1, 'va-health': 1, survivor: 0 },
  ssa: { ...no, payee: 1 },
  dod: civilian,
});

write('src/verifier/samples/agency-keys.json', Object.fromEntries(Object.entries(keys).map(([issuer, key]) => [issuer, b64u(F.toBytes(key.secret))])));
write('src/verifier/issuers.json', Object.fromEntries(Object.entries(keys).map(([issuer, key]) => [issuer, b64u(key.publicKey)])));
issue('jordan', jordan(72410));
issue('jordan-at-limit', jordan(80000));
issue('casey', {
  login: { age: 30, person: 1 },
  irs: { agi: 45050, filed: 1, household: 2, 'no-balance': 1 },
  ssa: no,
  dod: { ...civilian, active: 1 },
});
issue('ana', {
  login: { age: 35, person: 1 },
  irs: { agi: 38200, filed: 1, household: 2, 'no-balance': 0 },
});
issue('rosa', {
  login: { age: 67, person: 1 },
  irs: { agi: 19840, filed: 1, household: 2, 'no-balance': 1 },
  va: { veteran: 0, honorable: 0, rating: 0, 'post-911': 0, 'va-health': 0, survivor: 1 },
  ssa: { ...no, ssi: 1, retirement: 1, benefit: 1180 },
});
