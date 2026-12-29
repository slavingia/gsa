import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodeQR } from 'qr/decode.js';

import { utf8 } from '../online/b64';
import { checkProof, deskBytes, deskCode, prepare, readDesk } from './bundle';
import { FACTS } from './facts';
import { answer, ask, seal } from './proof';
import { PROGRAMS, standing } from './programs';
import { codeText, modules, readCode, renderCode, type Side } from './qr';
import { ask as q, CAP, fits, relief, reliefQuestions, held, type Question } from './questions';
import { readRequest, requestBytes } from './request';
import { sampleRecords } from './samples';

test('Base45 matches the RFC 9285 examples and rejects malformed codes and the wrong direction', () => {
  for (const [input, expected] of [['AB', 'BB8'], ['Hello!!', '%69 VD92EX0'], ['base-45', 'UJCLQE7W581'], ['ietf!', 'QED8WEX0']]) {
    const text = 'L1Q:' + expected + '.';
    assert.equal(codeText('request', utf8(input)), text);
    assert.deepEqual(readCode('request', text), utf8(input));
    for (const side of ['reply', 'proof', 'desk'] as const) assert.equal(readCode(side, text), null);
  }
  for (const text of ['', 'L1Q:.', 'L1Q:A.', 'L1Q:::.', 'L1Q::::.', 'L1Q:abc.', 'L1Q:BB8']) assert.equal(readCode('request', text), null);
});

const LARGEST = 185;
const SKIP = 1394;
const FULL = 1890;
const WIDEST = [[2178, 177], [2131, 173], [2130, 173], [1906, 165]];
const SINGLE: Record<string, number> = {
  'state-id': 306, age: 1202, person: 1154, agi: 1250, filed: 306, household: 1058, 'household-size': 307, 'no-balance': 994, veteran: 306, honorable: 306, rating: 1202, 'post-911': 306,
  'va-health': 994, survivor: 994, ssi: 994, ssdi: 994, retirement: 994, benefit: 1298, 'ssn-match': 306, payee: 994, active: 994, dependent: 994, reserve: 994, retired: 306,
};

function scan(side: Side, bytes: Uint8Array, size: number) {
  const matrix = modules(side, bytes);
  assert(matrix.length <= LARGEST);
  const pixels = renderCode(matrix, size);
  const read = readCode(side, decodeQR(pixels));
  assert.deepEqual(read, bytes);
  return read;
}

test('two rendered QR scans suffice offline for Yes, No, a skip and decline with one symbol per phone', () => {
  for (const outcome of ['yes', 'no', 'skip', 'decline']) {
    const asker = ask('casey', reliefQuestions, relief);
    const request = requestBytes(asker.request);
    assert.equal(request.length, 183);
    const read = readRequest(scan('request', request, 520));
    assert(read);
    const records = sampleRecords('jordan', outcome === 'no' ? true : 'between');
    const payload = outcome === 'decline' ? 'declined' : answer(read, records, [outcome !== 'skip', true, true]);
    const sealed = seal(read, payload);
    assert.equal(sealed.length, outcome === 'decline' ? 49 : outcome === 'skip' ? SKIP : FULL);
    const proof = scan('reply', sealed, 925);
    const result = asker.open(proof);
    if (outcome === 'decline') assert.equal(result, 'declined');
    else {
      assert(Array.isArray(result));
      assert.deepEqual(result.map((a) => a.result), [outcome === 'skip' ? null : outcome === 'yes', true, true]);
    }
    assert.equal(asker.open(proof), null);
  }
});

test('the largest reply the rules allow still fits one code at error correction M and scans from pixels', () => {
  const rosa = sampleRecords('rosa', false);
  const widest: Question[][] = [
    [q('agi', 0), q('ssi'), q('retirement'), q('benefit', 1)],
    [q('age', 3), q('agi', 0), q('household-size'), q('ssi')],
    [q('person'), q('agi', 0), q('ssi'), q('retirement')],
    [q('no-balance'), q('ssi'), q('ssdi'), q('retirement')],
  ];
  const sizes = widest.map((questions) => {
    assert(fits(questions) && questions.length === CAP);
    const asker = ask('casey', questions);
    const request = readRequest(scan('request', requestBytes(asker.request), 520));
    assert(request);
    const reply = seal(request, answer(request, rosa, questions.map(() => true)));
    const result = asker.open(scan('reply', reply, 925));
    assert(Array.isArray(result) && result.every((a) => a.result !== null));
    return [reply.length, modules('reply', reply).length - 8];
  });
  assert.deepEqual(sizes, WIDEST);
  assert(!fits([q('age', 3), q('agi', 0), q('benefit', 1)]));
  assert(!fits([q('person'), q('agi', 0), q('benefit', 1)]));
});

test('every single question scans as one code, with only that agency’s proof inside', () => {
  const people = [sampleRecords('jordan', false), sampleRecords('rosa', false)];
  const single: Record<string, number> = {};
  for (const f of FACTS) {
    const question = q(f.id);
    const records = people.find((p) => held(p, question));
    assert(records, f.id);
    const asker = ask('ana', [question]);
    const request = readRequest(scan('request', requestBytes(asker.request), 520));
    assert(request);
    const reply = seal(request, answer(request, records, [true]));
    single[f.id] = reply.length;
    const result = asker.open(scan('reply', reply, 925));
    assert(Array.isArray(result) && result[0].result !== null);
  }
  assert.deepEqual(single, SINGLE);
});

test('every program a sample person meets scans as one prepared code, and a desk code is tiny', () => {
  const everything = ['login', 'irs', 'va', 'ssa', 'dod', 'utah'];
  const sizes: Record<string, number> = {};
  for (const person of ['rosa', 'jordan'] as const) {
    const records = sampleRecords(person, person === 'jordan' ? 'between' : false);
    for (const p of PROGRAMS) {
      const found = standing(p, records, everything);
      if (found.state !== 'met') continue;
      const bytes = prepare(records, { program: p, route: found.route, office: 1, link: false });
      const result = checkProof(scan('proof', bytes, 925)!);
      assert(result.ok && result.program === p);
      sizes[`${person} ${p.id}`] = bytes.length;
    }
  }
  assert.deepEqual(sizes, { 'rosa lifeline': 970, 'rosa snap': 1419, 'rosa fee-waiver': 970, 'rosa senior-pass': 1178, 'rosa access-pass': 970, 'rosa medicare-savings': 1659, 'jordan lifeline': 1419, 'jordan snap': 1419, 'jordan fee-waiver': 1419, 'jordan property-tax': 1370, 'jordan tax-relief': 1866, 'jordan unemployment': 282 });
  const desk = deskCode(2);
  assert.deepEqual(readDesk(scan('desk', deskBytes(desk), 400)!), desk);
  assert.equal(modules('desk', deskBytes(desk)).length, 33);
});
