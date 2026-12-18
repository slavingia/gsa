import { p256 } from '@noble/curves/nist.js';
import { writeFileSync } from 'node:fs';

import { b64u } from '../src/online/b64';
import { bits, kinds, signingInput } from '../src/verifier/questions';
import { commit, setDigest } from '../src/verifier/pedersen';

const keys = { va: p256.keygen(), utah: p256.keygen(), ny: p256.keygen(), passport: p256.keygen(), irs: p256.keygen() };
const write = (path: string, data: unknown) => writeFileSync(path, JSON.stringify(data, null, 2) + '\n');

function issue(file: string, ageIssuer: 'utah' | 'ny' | 'passport', veteran: 0 | 1, age: number, income: number) {
  const values = { veteran, age, income };
  for (const kind of kinds) {
    const value = values[kind];
    if (!Number.isSafeInteger(value) || value < 0 || value >= 2 ** bits[kind]) throw new Error(`Invalid ${kind}`);
  }
  const openings = { veteran: commit(veteran), age: commit(age), income: commit(income) };
  const issuers = { veteran: 'va', age: ageIssuer, income: 'irs' } as const;
  const batch = b64u(setDigest(kinds.map((kind) => openings[kind].commitment)));
  const attributes = Object.fromEntries(kinds.map((kind) => {
    const issuer = issuers[kind];
    const data = signingInput(kind, issuer, batch, openings[kind].commitment);
    const signature = b64u(p256.sign(data, keys[issuer].secretKey));
    return [kind, { issuer, ...openings[kind], signature }];
  }));
  write(`src/verifier/samples/${file}.json`, { batch, attributes });
}

write('src/verifier/issuers.json', Object.fromEntries(Object.entries(keys).map(([issuer, key]) => [issuer, b64u(key.publicKey)])));
issue('jordan', 'utah', 1, 38, 52640);
issue('jordan-at-limit', 'utah', 1, 38, 60000);
issue('casey', 'passport', 0, 30, 45050);
issue('ana', 'ny', 0, 35, 38200);
