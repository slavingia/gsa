import assert from 'node:assert/strict';
import { test } from 'node:test';
import { concatBytes, randomBytes } from '@noble/hashes/utils.js';

import { unb64u } from '../online/b64';
import { FACTS, factsFrom } from './facts';
import { checkOpenings, commit, proveOpenings } from './pedersen';
import { answer, ask, checkedRecords, seal, verify } from './proof';
import { ask as q, CAP, changedLimit, grant, grantQuestions, held, matches, PRESETS, type History, type Question, type Request } from './questions';
import { checkRange, proveRange } from './range';
import { current, lifetime, readRequest, requestBytes } from './request';
import { sampleRecords } from './samples';
import { keygen, join, sign, verifyJoined, verifyOne } from './signature';

const jordan = sampleRecords('jordan', false);
const boundary = sampleRecords('jordan', true);
const casey = sampleRecords('casey', false);
const ana = sampleRecords('ana', false);
const rosa = sampleRecords('rosa', false);
const veteran = q('veteran');
const questions = grantQuestions;
const start = () => ask('casey', questions, grant);
const all = [true, true, true];

function flip(bytes: Uint8Array, i = 0) {
  const copy = bytes.slice();
  copy[i] ^= 1;
  return copy;
}

test('the signed request carries the name, purpose, exact lines, nonce, key and five-minute expiry', () => {
  const { request } = start();
  const wire = requestBytes(request);
  assert.deepEqual(readRequest(wire), request);
  assert(Buffer.from(wire).includes('Casey Morgan'));
  assert(Buffer.from(wire).includes(grant));
  assert.equal(request.expires - request.issued, lifetime);
  assert(!current(request, request.issued - 1));
  assert(!readRequest(wire, request.expires));
  assert(readRequest(wire, request.expires - 1));
  for (let i = 0; i < wire.length; i++) assert.equal(readRequest(flip(wire, i)), null, 'byte ' + i);
  assert.equal(readRequest(wire.slice(0, -1)), null);
  assert.equal(readRequest(concatBytes(wire, Uint8Array.of(0))), null);
});

test('no anonymous, altered, duplicated, off-menu or oversized requests', () => {
  const { request } = start();
  const other = start().request;
  const changes: Partial<Request>[] = [
    { asker: 'ana' }, { asker: 'anonymous' as Request['asker'] }, { key: other.key }, { nonce: other.nonce },
    { issued: request.issued - 1000, expires: request.expires - 1000 }, { purpose: null }, { purpose: 'Senior discount' },
    { questions: [q('age', 3), q('agi', 2), veteran] }, { signature: other.signature },
  ];
  for (const changed of changes) assert(!current({ ...request, ...changed }));
  assert.throws(() => ask('jordan', questions, grant));
  assert.throws(() => ask('casey', [veteran], 'A purpose nobody listed'));
  for (const qs of [
    [], [q('age', 4), q('age', 4)], [q('agi', 0), q('agi', 1)], [veteran, q('agi', 0)], [{ fact: 'agi', limit: 59999, under: true }],
    [q('household', 0), q('household-size')], [{ fact: 'veteran', limit: 1 }], [{ fact: 'citizen' }],
    [q('age', 0), q('agi', 0), q('veteran'), q('ssi'), q('active')],
  ]) assert.throws(() => ask('casey', qs));
  assert.equal(CAP, 4);
  for (const preset of PRESETS) assert(readRequest(requestBytes(ask('rosa', preset.questions, preset.purpose).request)));
});

test('every askable fact proves Yes and No from the agency that signed it, and nothing without a record', () => {
  const people = { jordan, casey, ana, rosa };
  const seen = new Map<string, Set<boolean>>();
  for (const f of FACTS) {
    const options: Question[] = f.shape === 'threshold' ? f.lines.map((_, i) => q(f.id, i)) : [q(f.id)];
    for (const question of options) {
      for (const [name, records] of Object.entries(people)) {
        const { request } = ask(name === 'casey' ? 'jordan' : 'casey', [question]);
        const attribute = held(records, question);
        if (!attribute) {
          assert.throws(() => answer(request, records, [true]), /No record/);
          continue;
        }
        const expected = matches(question, attribute.value);
        const result = verify(request, answer(request, records, [true]));
        assert.equal(result?.[0].result, expected, `${f.id} ${name}`);
        if (f.shape === 'value') assert.equal(result?.[0].value, attribute.value);
        if (f.shape !== 'value') seen.set(f.id, (seen.get(f.id) ?? new Set()).add(expected));
      }
    }
  }
  const oneSided = FACTS.filter((f) => f.shape !== 'value' && seen.get(f.id)?.size !== 2).map((f) => f.id);
  assert.deepEqual(oneSided, ['person', 'filed', 'ssdi', 'ssn-match', 'dependent', 'reserve', 'retired']);
  assert.deepEqual(Object.keys(ana.attributes).map((k) => k.split('.')[0]).filter((a, i, list) => list.indexOf(a) === i), ['login', 'irs']);
  assert.equal(held(ana, veteran), undefined);
  assert.equal(held(rosa, q('active')), undefined);
  assert.equal(held(casey, veteran), undefined);
  assert.equal(factsFrom('va').length + factsFrom('ssa').length + factsFrom('dod').length + factsFrom('irs').length + factsFrom('login').length, 23);
});

test('four agencies in one sealed reply, used once, with the household size shown outright', () => {
  const qs = [q('age', 3), q('household-size'), q('ssi'), q('benefit', 1)];
  const first = ask('casey', qs);
  const second = ask('casey', qs);
  const reply = answer(first.request, rosa, [true, true, true, true]);
  const encrypted = seal(first.request, reply);
  assert.equal(second.open(encrypted), null);
  assert.equal(first.open(flip(encrypted, 40)), null);
  assert.deepEqual(first.open(encrypted), [
    { question: qs[0], result: true }, { question: qs[1], result: true, value: 2 },
    { question: qs[2], result: true }, { question: qs[3], result: true },
  ]);
  assert.equal(first.open(encrypted), null);
  const lied = reply.slice();
  lied[1 + 8 + 64 + 64] = 3;
  assert.equal(verify(first.request, lied), null);
});

test('at $80,000 a dishonest holder cannot prove Yes, and both outcomes are equally long', () => {
  const { request } = start();
  const yes = answer(request, jordan, all);
  const no = answer(request, boundary, all);
  assert.deepEqual(verify(request, yes)?.map((a) => a.result), [true, true, true]);
  assert.deepEqual(verify(request, no)?.map((a) => a.result), [true, false, true]);
  assert.equal(seal(request, yes).length, seal(request, no).length);
  const lie = structuredClone(boundary);
  lie.attributes['irs.agi'].value = 79999;
  assert.throws(() => checkedRecords(lie));
  const forged = answer(request, lie, all);
  assert.equal(forged[0], yes[0]);
  assert.equal(verify(request, forged), null);
  no[0] = yes[0];
  assert.equal(verify(request, no), null);
});

test('records cannot be mixed between people or moved between agencies', () => {
  const { request } = ask('casey', [q('age', 3), q('ssi')]);
  const mixed = structuredClone(jordan);
  mixed.attributes['ssa.ssi'] = rosa.attributes['ssa.ssi'];
  assert.throws(() => checkedRecords(mixed));
  assert.equal(verify(request, answer(request, mixed, [true, true])), null);
  const moved = structuredClone(rosa);
  moved.attributes['ssa.ssdi'] = rosa.attributes['ssa.ssi'];
  assert.throws(() => checkedRecords(moved));
  const { request: other } = ask('casey', [q('ssdi')]);
  assert.equal(verify(other, answer(other, moved, [true])), null);
});

test('the verifier input consists only of flags, a holder tag, commitments, signature halves and randomized proofs', () => {
  const { request } = start();
  const reply = answer(request, jordan, all);
  assert.equal(reply.length, 1 + 8 + 3 * 64 + 32 + 64 + 608);
  const bytes = Buffer.from(reply);
  for (const key of ['login.age', 'irs.agi', 'va.veteran']) {
    const attr = jordan.attributes[key];
    assert(bytes.includes(unb64u(attr.commitment)));
    assert(bytes.includes(unb64u(attr.signature).subarray(0, 32)));
    assert(!bytes.includes(unb64u(attr.signature).subarray(32)));
    assert(!bytes.includes(unb64u(attr.blind)));
  }
  assert(!bytes.includes(unb64u(jordan.attributes['va.rating'].commitment)));
  for (const field of ['value', 'blind', 'Jordan', 'Rivera', '72410', '1988-04-12']) assert(!bytes.includes(field));
  assert(verify(request, reply));
  assert.notDeepEqual(answer(request, jordan, all), reply);
});

test('a skipped question has no credential and cannot be hidden or inserted after approval', () => {
  const { request } = start();
  const reply = answer(request, jordan, [true, false, true]);
  assert.equal(reply.length, 1 + 8 + 2 * 64 + 32 + 64 + 480);
  assert(!Buffer.from(reply).includes(unb64u(jordan.attributes['irs.agi'].commitment)));
  assert.deepEqual(verify(request, reply)?.[1], { question: questions[1], result: null });
  assert.equal(verify(request, concatBytes(Uint8Array.of(1), reply.subarray(1))), null);
  assert.throws(() => answer(request, jordan, [false, false, false]));
  const check = start();
  const declined = seal(check.request, 'declined');
  assert.equal(start().open(declined), null);
  assert.equal(check.open(declined), 'declined');
  assert.equal(check.open(declined), null);
});

test('proofs cannot be used under a fresh request even when re-encrypted to it', () => {
  const { request } = start();
  for (const selected of [[true, false, false], [false, true, true]]) {
    const proof = answer(request, jordan, selected);
    for (const attempt of [start(), ask('ana', questions), ask('casey', [q('age', 3), q('agi', 2), veteran], grant)]) {
      assert.equal(verify(attempt.request, proof), null);
      assert.equal(attempt.open(seal(attempt.request, proof)), null);
    }
  }
});

test('tampered tags, commitments, signatures, answer masks, proofs and noncanonical encodings fail closed', () => {
  const { request } = start();
  const proof = answer(request, jordan, all);
  const other = answer(request, boundary, all);
  const sigs = 1 + 8 + 3 * 64;
  const range = sigs + 32 + 64;
  for (const i of [0, 1, 8, 9, 41, 73, 105, 137, 169, sigs, sigs + 31, sigs + 32, sigs + 95, range, range + 128, range + 224, proof.length - 1]) {
    assert.equal(verify(request, flip(proof, i)), null, 'byte ' + i);
  }
  for (const changed of [
    proof.slice(0, -1), concatBytes(proof, Uint8Array.of(1)), new Uint8Array(), randomBytes(100),
    proof.slice().fill(255, range + 128, range + 160), proof.slice().fill(255, sigs, sigs + 32),
    concatBytes(proof.subarray(0, 73), other.subarray(73)), concatBytes(proof.subarray(0, range), other.subarray(range)),
  ]) assert.equal(verify(request, changed), null);
  for (const mask of [0, 3, 64, 85, 149, 213, 255]) assert.equal(verify(request, proof.slice().fill(mask, 0, 1)), null);
});

test('joined issuer signatures accept only the exact set of messages, keys and nonces', () => {
  const a = keygen(), b = keygen();
  const m1 = Uint8Array.of(1), m2 = Uint8Array.of(2);
  const s1 = sign(m1, a.secret), s2 = sign(m2, b.secret);
  assert(verifyOne(s1, m1, a.publicKey));
  assert(!verifyOne(s1, m2, a.publicKey));
  assert(!verifyOne(s1, m1, b.publicKey));
  const items = [{ nonce: s1.subarray(0, 32), publicKey: a.publicKey, message: m1 }, { nonce: s2.subarray(0, 32), publicKey: b.publicKey, message: m2 }];
  const joined = join([{ ...items[0], response: s1.subarray(32) }, { ...items[1], response: s2.subarray(32) }]);
  assert(verifyJoined(items, joined));
  assert(!verifyJoined([items[1], items[0]], joined));
  assert(!verifyJoined([items[0]], joined));
  assert(!verifyJoined([items[0], { ...items[1], message: m1 }], joined));
  assert(!verifyJoined(items, flip(joined)));
  assert(!verifyJoined([], joined));
});

test('inclusive and strict boundaries in both directions for 8, 16 and 24 bit values, alone and together', () => {
  const ctx = new Uint8Array(32);
  const cases = [[8, 55, [0, 1, 54, 55, 56, 255]], [16, 2000, [0, 1999, 2000, 65535]], [24, 60000, [0, 59999, 60000, 2 ** 24 - 1]]] as const;
  for (const [bits, limit, values] of cases) {
    for (const value of values) {
      const { commitment, blind } = commit(value);
      const target = { commitment, below: value < limit, bits, limit };
      const opening = { ...target, value, blind };
      const proof = proveRange(ctx, [opening]);
      assert(checkRange(ctx, [target], proof));
      assert(!checkRange(ctx, [{ ...target, limit: limit + 1 }], proof));
      assert(!checkRange(ctx, [{ ...target, below: !target.below }], proof));
      assert.throws(() => proveRange(ctx, [{ ...opening, below: !target.below }]));
    }
  }
  const four = [[8, 65, 67], [24, 40000, 19840], [8, 2, 2], [16, 2000, 1180]].map(([bits, limit, value]) => {
    const { commitment, blind } = commit(value);
    return { commitment, blind, value, bits, limit, below: value < limit };
  });
  const proof = proveRange(ctx, four);
  assert.equal(proof.length, 9 * 32 + 6 * 64);
  assert(checkRange(ctx, four, proof));
  assert(!checkRange(ctx, [four[1], four[0], four[2], four[3]], proof));
  assert.throws(() => proveRange(ctx, [...four, four[1]]));
  const zero = commit(0);
  assert(!checkOpenings(ctx, [{ commitment: zero.commitment, value: 1 }], proveOpenings(ctx, [{ ...zero, value: 1 }])));
  const two = [commit(1), commit(4)];
  const shown = proveOpenings(ctx, two);
  assert(checkOpenings(ctx, two, shown));
  assert(!checkOpenings(ctx, [two[0], { ...two[1], value: 5 }], shown));
  assert(!checkOpenings(ctx, [two[1], two[0]], shown));
});

test('one line per topic per asker per visit, even after a No, skip or decline', () => {
  const history: History[] = [{ role: 'answered', asker: 'casey', answers: [
    { question: q('agi', 1), result: false }, { question: q('age', 4), result: null }, { question: q('household-size'), result: null },
  ] }];
  assert(changedLimit(history, 'casey', q('agi', 0)));
  assert(changedLimit(history, 'casey', q('age', 1)));
  assert(changedLimit(history, 'casey', q('household', 0)));
  assert(!changedLimit(history, 'casey', q('agi', 1)));
  assert(!changedLimit(history, 'casey', q('household-size')));
  assert(!changedLimit(history, 'ana', q('agi', 0)));
  assert(!changedLimit(history, 'casey', q('rating', 0)));
  history.unshift({ role: 'answered', asker: 'casey', answers: [{ question: q('agi', 0), result: null }] });
  assert(!changedLimit(history, 'casey', q('agi', 1)));
  assert(changedLimit(history, 'casey', q('agi', 0)));
  assert(!changedLimit(history, 'casey', veteran));
  assert(!changedLimit([], 'casey', q('agi', 2)));
});
