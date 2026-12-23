import { sha256 } from '@noble/hashes/sha2.js';

import { Reader } from '../src/verifier/bytes';
import { dayOf, fact, freshness } from '../src/verifier/facts';
import { check, prove, signed, type Claim } from '../src/verifier/proof';
import { ask, held, matches, type Question } from '../src/verifier/questions';
import { sampleRecords } from '../src/verifier/samples';

const today = dayOf(Date.now());
const context = sha256(new Uint8Array(4));

function run(name: string, person: 'rosa' | 'jordan', questions: Question[]) {
  const records = sampleRecords(person, false);
  const claims: Claim[] = questions.map((question) => {
    const attribute = held(records, question)!;
    return { question, yes: matches(question, attribute.value), ...attribute };
  });
  let t = performance.now();
  const proof = prove(context, today, records.subject, claims);
  const proving = performance.now() - t;
  t = performance.now();
  const ok = check(context, today, claims.map(({ question, yes, value }) => (fact(question.fact).shape === 'value' ? { question, yes, value } : { question, yes })), new Reader(proof));
  const verifying = performance.now() - t;
  if (!ok) throw new Error('Did not verify: ' + name);
  console.log(`| ${name} | ${proof.length} | ${Math.round(proving)} | ${Math.round(verifying)} |`);
  return proof.length;
}

let t = performance.now();
const rosa = sampleRecords('rosa', false);
console.log('issue 18 facts ms', Math.round(performance.now() - t));
t = performance.now();
console.log(signed(fact('agi'), rosa.subject, rosa.attributes['irs.agi']), 'verify one signature ms', Math.round(performance.now() - t));
console.log('| Presentation | Bytes | Prove ms | Verify ms |\n| --- | --- | --- | --- |');
for (const id of ['veteran', 'ssi', 'person', 'household-size']) run(`${id}: ${freshness(fact(id)).window ? 'status, window' : freshness(fact(id)).until ? 'status, valid until' : 'no date check'}`, 'jordan', [ask(id)]);
run('agi under a line: no date check', 'jordan', [ask('agi', 2)]);
run('rating line: window', 'jordan', [ask('rating', 0)]);
run('four statuses with windows', 'rosa', [ask('ssi'), ask('ssdi'), ask('retirement'), ask('no-balance')]);
run('two lines and two statuses', 'rosa', [ask('agi', 0), ask('benefit', 0), ask('ssi'), ask('retirement')]);
run('household size, income line, retirement', 'rosa', [ask('household-size'), ask('agi', 0), ask('retirement')]);
