import assert from 'node:assert/strict';
import { test } from 'node:test';
import { concatBytes, randomBytes } from '@noble/hashes/utils.js';

import { unb64u } from '../online/b64';
import { Reader } from './bytes';
import { dayOf, fact, FACTS, factsFrom, freshness } from './facts';
import { G, H, random, times } from './pedersen';
import { answer, ask, check, prove, seal, signed, validOn, verify, type Claim } from './proof';
import { ask as q, CAP, changedLimit, relief, reliefQuestions, held, matches, PRESETS, questionText, topic, type History, type Question, type Request } from './questions';
import { checkRange, proveRange } from './range';
import { current, lifetime, readRequest, requestBytes } from './request';
import { issueSheet, sampleRecords, type Sheet } from './samples';
import rosaSheet from './samples/rosa.json';
import { keygen, sign, verifyOne } from './signature';

const jordan = sampleRecords('jordan', 'between');
const boundary = sampleRecords('jordan', true);
const casey = sampleRecords('casey', false);
const ana = sampleRecords('ana', false);
const rosa = sampleRecords('rosa', false);
const veteran = q('veteran');
const questions = reliefQuestions;
const start = () => ask('casey', questions, relief);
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
  assert(Buffer.from(wire).includes(relief));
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
  assert.throws(() => ask('jordan', questions, relief));
  assert.throws(() => ask('casey', [veteran], 'A purpose nobody listed'));
  for (const qs of [
    [], [q('age', 4), q('age', 4)], [q('agi', 0), q('agi', 1)], [veteran, q('agi', 0)], [{ fact: 'agi', limit: 59999, under: true }],
    [q('household', 0), q('household-size')], [{ fact: 'veteran', limit: 1 }], [{ fact: 'citizen' }],
    [q('age', 0), q('agi', 0), q('veteran'), q('ssi'), q('active')], [q('age', 0), q('agi', 0), q('rating', 0)], [q('person'), q('agi', 0), q('rating', 0)],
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
  assert.deepEqual(oneSided, ['person', 'filed', 'ssdi', 'ssn-match', 'dependent', 'reserve', 'retired', 'state-id']);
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
  lied[1] = 3;
  assert.equal(verify(first.request, lied), null);
});

test('at $44,221 a dishonest holder cannot prove Yes, and both outcomes are equally long', () => {
  const { request } = start();
  const yes = answer(request, jordan, all);
  const no = answer(request, boundary, all);
  assert.deepEqual(verify(request, yes)?.map((a) => a.result), [true, true, true]);
  assert.deepEqual(verify(request, no)?.map((a) => a.result), [false, true, true]);
  assert.equal(seal(request, yes).length, seal(request, no).length);
  const lie = structuredClone(boundary);
  lie.attributes['irs.agi'].value = 44220;
  assert(!signed(fact('agi'), lie.subject, lie.attributes['irs.agi']));
  const forged = answer(request, lie, all);
  assert.equal(forged[0], yes[0]);
  assert.equal(verify(request, forged), null);
  no[0] = yes[0];
  assert.equal(verify(request, no), null);
});

test('a program’s own limits travel in a request, and the words keep “under” and “or less” apart', () => {
  const scholarship = PRESETS.find((p) => p.id === 'waiver')!;
  const read = readRequest(requestBytes(ask('casey', scholarship.questions, scholarship.purpose).request));
  assert.deepEqual(read?.questions, scholarship.questions);
  const [income] = scholarship.questions;
  assert(matches(income, 46771) && !matches(income, 46772));
  assert.equal(questionText(income, 'they'), 'Was their 2025 adjusted gross income $46,771 or less?');
  assert(matches(reliefQuestions[0], 44220) && !matches(reliefQuestions[0], 44221));
  assert.equal(topic(reliefQuestions[0]), '2025 adjusted gross income under $44,221');
});

test('records cannot be mixed between people or moved between agencies', () => {
  const { request } = ask('casey', [q('age', 3), q('ssi')]);
  const mixed = structuredClone(jordan);
  mixed.attributes['ssa.ssi'] = rosa.attributes['ssa.ssi'];
  assert(signed(fact('ssi'), rosa.subject, mixed.attributes['ssa.ssi']) && !signed(fact('ssi'), mixed.subject, mixed.attributes['ssa.ssi']));
  assert.equal(verify(request, answer(request, mixed, [true, true])), null);
  const moved = structuredClone(rosa);
  moved.attributes['ssa.ssdi'] = rosa.attributes['ssa.ssi'];
  assert(!signed(fact('ssdi'), moved.subject, moved.attributes['ssa.ssdi']));
  const { request: other } = ask('casey', [q('ssdi')]);
  assert.equal(verify(other, answer(other, moved, [true])), null);
});

test('one issuance gives any number of presentations, and no two share a signature, a commitment or a tag', () => {
  const { request } = start();
  const replies = [0, 1, 2, 3, 4].map(() => answer(request, jordan, all));
  assert.equal(new Set(replies.map((r) => r.length)).size, 1);
  for (const reply of replies) assert.deepEqual(verify(request, reply)?.map((a) => a.result), [true, true, true]);
  const windows = new Set<string>();
  for (const reply of replies) {
    for (let i = 1; i + 16 <= reply.length; i += 16) {
      const piece = Buffer.from(reply.subarray(i, i + 16)).toString('hex');
      assert(!windows.has(piece), 'repeated bytes at ' + i);
      windows.add(piece);
    }
  }
  const bytes = Buffer.from(replies[0]);
  assert(!bytes.includes(unb64u(jordan.subject)));
  for (const key of ['login.age', 'irs.agi', 'va.veteran']) {
    const signature = unb64u(jordan.attributes[key].signature);
    assert(!bytes.includes(signature.subarray(0, 48)));
    assert(!bytes.includes(signature.subarray(48)));
  }
  for (const field of ['value', 'attested', 'Jordan', 'Rivera', '72410', '1988-04-12']) assert(!bytes.includes(field));
});

test('a fact is valid now or it cannot be shown, and the dates never appear', () => {
  const today = dayOf(Date.now());
  const context = new Uint8Array(32);
  const sheet = rosaSheet as Sheet;
  const claim = (records: ReturnType<typeof issueSheet>, question: Question): Claim => ({ question, yes: true, ...held(records, question)! });
  const windows = Object.fromEntries(FACTS.map((f) => [f.id, freshness(f).window ?? (freshness(f).until ? 'until' : 'none')]));
  assert.deepEqual([windows.ssi, windows.agi, windows.veteran, windows.rating, windows.active, windows.person, windows.age], [35, 'none', 'none', 90, 30, 'until', 31]);

  const ssi = q('ssi');
  const edge = issueSheet(sheet, today, today - 35);
  const stale = issueSheet(sheet, today, today - 36);
  const proof = prove(context, today, edge.subject, [claim(edge, ssi)]);
  assert(check(context, today, [{ question: ssi, yes: true }], new Reader(proof)));
  assert(!check(context, today + 1, [{ question: ssi, yes: true }], new Reader(proof)));
  assert(!check(context, today - 1, [{ question: ssi, yes: true }], new Reader(proof)));
  assert(!validOn(fact('ssi'), stale.attributes['ssa.ssi'], today));
  assert.throws(() => prove(context, today, stale.subject, [claim(stale, ssi)]), /Not valid today/);
  const { request } = ask('casey', [ssi]);
  assert.throws(() => answer(request, issueSheet(sheet, dayOf(request.issued), dayOf(request.issued) - 36), [true]), /No record/);

  const old = issueSheet(sheet, today, today - 3000);
  const filed = q('filed');
  assert(check(context, today, [{ question: filed, yes: true }], new Reader(prove(context, today, old.subject, [claim(old, filed)]))));

  const person = q('person');
  const lapsed = issueSheet(sheet, today - 400);
  assert.equal(lapsed.attributes['login.person'].until, today - 52);
  assert.throws(() => prove(context, today, lapsed.subject, [claim(lapsed, person)]), /Not valid today/);
  const good = issueSheet(sheet, today);
  const shown = prove(context, today, good.subject, [claim(good, person)]);
  assert(check(context, today, [{ question: person, yes: true }], new Reader(shown)));
  assert(!check(context, today + 349, [{ question: person, yes: true }], new Reader(shown)));
  const redated = structuredClone(stale);
  redated.attributes['ssa.ssi'].attested = today;
  assert(!signed(fact('ssi'), redated.subject, redated.attributes['ssa.ssi']));
  assert(!check(context, today, [{ question: ssi, yes: true }], new Reader(prove(context, today, redated.subject, [claim(redated, ssi)]))));
});

test('a skipped question has no credential and cannot be hidden or inserted after approval', () => {
  const { request } = start();
  const reply = answer(request, jordan, [false, true, true]);
  assert(reply.length < answer(request, jordan, all).length - 300);
  assert.deepEqual(verify(request, reply)?.[0], { question: questions[0], result: null });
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
    for (const attempt of [start(), ask('ana', questions), ask('casey', [q('age', 3), q('agi', 2), veteran], relief)]) {
      assert.equal(verify(attempt.request, proof), null);
      assert.equal(attempt.open(seal(attempt.request, proof)), null);
    }
  }
});

test('tampered points, answer masks, responses, range proofs and truncated replies fail closed', () => {
  const { request } = start();
  const proof = answer(request, jordan, all);
  const other = answer(request, boundary, all);
  for (let i = 0; i < proof.length; i += 41) assert.equal(verify(request, flip(proof, i)), null, 'byte ' + i);
  assert.equal(verify(request, flip(proof, proof.length - 1)), null);
  for (const changed of [
    proof.slice(0, -1), concatBytes(proof, Uint8Array.of(1)), new Uint8Array(), randomBytes(100),
    proof.slice().fill(255, 1, 49), proof.slice().fill(0, 1, 49),
    concatBytes(proof.subarray(0, 97), other.subarray(97)), concatBytes(proof.subarray(0, 600), other.subarray(600)),
  ]) assert.equal(verify(request, changed), null);
  for (const mask of [0, 3, 64, 85, 149, 213, 255]) assert.equal(verify(request, proof.slice().fill(mask, 0, 1)), null);
});

test('a transport signature accepts only its message and key', () => {
  const a = keygen(), b = keygen();
  const m1 = Uint8Array.of(1), m2 = Uint8Array.of(2);
  const s1 = sign(m1, a.secret);
  assert(verifyOne(s1, m1, a.publicKey));
  assert(!verifyOne(s1, m2, a.publicKey));
  assert(!verifyOne(s1, m1, b.publicKey));
  assert(!verifyOne(flip(s1, 60), m1, a.publicKey));
  assert(!verifyOne(s1.subarray(1), m1, a.publicKey));
});

test('inclusive and strict boundaries in both directions for 8, 16 and 24 bit values, alone and together', () => {
  const ctx = new Uint8Array(32);
  const commit = (value: number) => {
    const blind = random();
    return { commitment: times(H, BigInt(value)).add(times(G, blind)), blind };
  };
  const cases = [[8, 55, [0, 54, 55, 255]], [16, 2000, [1999, 2000, 65535]], [24, 60000, [0, 59999, 60000, 2 ** 24 - 1]]] as const;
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
  assert.equal(proof.length, 16 * 48 + 5 * 32);
  assert(checkRange(ctx, four, proof));
  assert(!checkRange(ctx, [four[1], four[0], four[2], four[3]], proof));
  assert.throws(() => proveRange(ctx, [...four, ...four, four[1]]));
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
