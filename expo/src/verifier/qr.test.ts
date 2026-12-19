import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodeQR } from 'qr/decode.js';

import { utf8 } from '../online/b64';
import { checkProof, deskBytes, deskCode, prepare, readDesk } from './bundle';
import { FACTS } from './facts';
import { answer, ask, seal } from './proof';
import { PROGRAMS, standing } from './programs';
import { codeText, modules, readCode, renderCode, type Side } from './qr';
import { ask as q, CAP, grant, grantQuestions, held, type Question } from './questions';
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

const LARGEST = 133;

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
    const asker = ask('casey', grantQuestions, grant);
    const request = requestBytes(asker.request);
    assert.equal(request.length, 192);
    const read = readRequest(scan('request', request, 520));
    assert(read);
    const records = sampleRecords('jordan', outcome === 'no');
    const payload = outcome === 'decline' ? 'declined' : answer(read, records, [true, outcome !== 'skip', true]);
    const sealed = seal(read, payload);
    assert.equal(sealed.length, outcome === 'decline' ? 49 : outcome === 'skip' ? 762 : 954);
    const proof = scan('reply', sealed, 656);
    const result = asker.open(proof);
    if (outcome === 'decline') assert.equal(result, 'declined');
    else {
      assert(Array.isArray(result));
      assert.deepEqual(result.map((a) => a.result), [true, outcome === 'skip' ? null : outcome === 'yes', true]);
    }
    assert.equal(asker.open(proof), null);
  }
});

test('the largest reply the cap allows still fits one version 27 code and scans from pixels', () => {
  const rosa = sampleRecords('rosa', false);
  const widest: Question[][] = [
    [q('age', 3), q('agi', 0), q('household-size'), q('benefit', 1)],
    [q('age', 3), q('agi', 0), q('ssi'), q('benefit', 1)],
    [q('age', 3), q('agi', 0), q('household', 0), q('benefit', 1)],
  ];
  const sizes = widest.map((questions) => {
    assert.equal(questions.length, CAP);
    const asker = ask('casey', questions);
    const request = readRequest(scan('request', requestBytes(asker.request), 520));
    assert(request);
    const reply = seal(request, answer(request, rosa, questions.map(() => true)));
    const result = asker.open(scan('reply', reply, 656));
    assert(Array.isArray(result) && result.every((a) => a.result !== null));
    return [reply.length, modules('reply', reply).length];
  });
  assert.deepEqual(sizes, [[1083, 133], [1082, 133], [1018, 129]]);
  let most = 0;
  const thresholds = FACTS.filter((f) => f.shape === 'threshold').map((f) => f.bits);
  const others = FACTS.length - thresholds.length;
  for (let count = 0; count <= Math.min(CAP, thresholds.length); count++) {
    const bits = thresholds.slice().sort((a, b) => b - a).slice(0, count).reduce((s, b) => s + b, 0);
    const rest = Math.min(CAP - count, others);
    const range = bits ? 9 * 32 + 64 * Math.ceil(Math.log2(bits)) : 0;
    most = Math.max(most, 49 + 1 + 8 + (count + rest) * 64 + 32 + (rest ? 64 + 1 : 0) + range);
  }
  assert.equal(most, 1083);
});

test('every single question scans as one code, with only that agency’s proof inside', () => {
  const people = [sampleRecords('jordan', false), sampleRecords('rosa', false)];
  for (const f of FACTS) {
    const question = q(f.id);
    const records = people.find((p) => held(p, question));
    assert(records, f.id);
    const asker = ask('ana', [question]);
    const request = readRequest(scan('request', requestBytes(asker.request), 520));
    assert(request);
    const reply = seal(request, answer(request, records, [true]));
    assert.equal(reply.length, f.shape === 'threshold' ? (f.bits === 8 ? 634 : f.bits === 16 ? 698 : 762) : f.shape === 'value' ? 219 : 218);
    const result = asker.open(scan('reply', reply, 580));
    assert(Array.isArray(result) && result[0].result !== null);
  }
});

test('every program a sample person meets scans as one prepared code, and a desk code is tiny', () => {
  const everything = ['login', 'irs', 'va', 'ssa', 'dod'];
  const sizes: Record<string, number> = {};
  for (const person of ['rosa', 'jordan'] as const) {
    const records = sampleRecords(person, false);
    for (const p of PROGRAMS) {
      const found = standing(p, records, everything);
      if (found.state !== 'met') continue;
      const bytes = prepare(records, { program: p, route: found.route, office: 1, link: false });
      const result = checkProof(scan('proof', bytes, 580)!);
      assert(result.ok && result.program === p);
      sizes[`${person} ${p.id}`] = bytes.length;
    }
  }
  assert.deepEqual(sizes, { 'rosa lifeline': 194, 'rosa snap': 867, 'rosa fee-waiver': 194, 'rosa senior-pass': 610, 'rosa access-pass': 194, 'rosa energy': 931, 'jordan property-tax': 738 });
  const desk = deskCode(2);
  assert.deepEqual(readDesk(scan('desk', deskBytes(desk), 400)!), desk);
  assert.equal(modules('desk', deskBytes(desk)).length, 33);
});
