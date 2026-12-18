import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { b64u, unb64u } from '../online/b64';
import { jweEncrypt } from '../online/jwe';
import { answer, ask, checkedRecords, current, lifetime, seal, verify } from './proof';
import { ages, changedLimit, grant, incomes, type History, type Question, type Records, type Request } from './questions';
import { checkBit, checkRange, commit, proveBit, proveRange } from './range';

const records = (sample: string): Records => checkedRecords(JSON.parse(readFileSync(`public/sample-${sample}.json`, 'utf8')));
const jordan = records('jordan');
const boundary = records('jordan-at-limit');
const veteran: Question = { kind: 'veteran' };
const questions: Question[] = [veteran, ages[2], incomes[1]];
const start = () => ask('casey', questions, grant);
const all = [true, true, true];
const change = (text: string) => {
  const bytes = unb64u(text);
  bytes[0] ^= 1;
  return b64u(bytes);
};

test('three agencies, one sealed reply, one use, only the questions, issuers and answers kept', () => {
  const first = start();
  const second = start();
  assert.notEqual(first.request.nonce, second.request.nonce);
  assert.notEqual(first.request.key, second.request.key);
  const reply = answer(first.request, jordan, all);
  const encrypted = seal(first.request, reply);
  assert.equal(second.open(encrypted), null);
  assert.deepEqual(first.open(encrypted), [
    { question: veteran, issuer: 'va', result: true },
    { question: ages[2], issuer: 'utah', result: true },
    { question: incomes[1], issuer: 'irs', result: true },
  ]);
  assert.equal(first.open(encrypted), null);
});

test('exactly $60,000 proves No, including when a dishonest holder tries to answer Yes', () => {
  const { request } = start();
  const honest = answer(request, boundary, all);
  assert.deepEqual(verify(request, honest)?.map((a) => a.result), [true, true, false]);
  const lie = structuredClone(boundary);
  lie.attributes.income.value = 59999;
  assert.throws(() => checkedRecords(lie));
  const forged = answer(request, lie, all);
  assert.equal(forged.statements[2]?.answer, 'Y');
  assert.equal(verify(request, forged), null);
  honest.statements[2]!.answer = 'Y';
  assert.equal(verify(request, honest), null);
});

test('the encrypted length hides which side of an income line was proved', () => {
  const { request } = start();
  const yes = answer(request, jordan, all);
  const no = answer(request, boundary, all);
  assert.equal(yes.statements[2]?.answer, 'Y');
  assert.equal(no.statements[2]?.answer, 'N');
  assert.equal(seal(request, yes).length, seal(request, no).length);
  Object.assign(no.statements[2]!, { answer: false });
  assert.equal(verify(request, no), null);
});

test('an active duty sample has a signed No and uses a passport for age', () => {
  const { request } = ask('jordan', [veteran, ages[0], incomes[0]]);
  const casey = records('casey');
  const proof = answer(request, casey, all);
  assert.deepEqual(verify(request, proof)?.map((a) => a.result), [false, true, false]);
  assert.equal(proof.statements[1]?.issuer, 'passport');
  casey.attributes.veteran.value = 1;
  assert.equal(verify(request, answer(request, casey, all)), null);
  casey.attributes.age.value = 20;
  assert.equal(verify(request, answer(request, casey, [false, true, false])), null);
});

test('the verifier never receives an attribute value, opening, record or name', () => {
  const { request } = start();
  const reply = answer(request, jordan, all);
  assert.deepEqual(Object.keys(reply), ['batch', 'statements', 'proofs']);
  for (const claim of reply.statements) assert.deepEqual(Object.keys(claim!), ['issuer', 'commitment', 'signature', 'answer']);
  const input = JSON.stringify([request, reply]);
  for (const attr of Object.values(jordan.attributes)) {
    assert(!input.includes(attr.blind));
    assert(!input.includes(':' + attr.value + ','));
  }
  assert.doesNotMatch(input, /"value"|"blind"|"birth_date"|Jordan|Rivera|1988-04-12/i);
  assert(verify(request, JSON.parse(JSON.stringify(reply))));
  assert.notDeepEqual(answer(request, jordan, all).proofs, reply.proofs);
});

test('an encrypted reply with an extra field, another nonce or no proof releases no answer', () => {
  for (const change of ['extra', 'nonce', 'empty']) {
    const attempt = ask('casey', [veteran]);
    const { request } = attempt;
    const response = answer(request, jordan, [true]);
    const payload = {
      nonce: change === 'nonce' ? start().request.nonce : request.nonce,
      response: change === 'empty' ? { ...response, proofs: [null] } : response,
      ...(change === 'extra' ? { value: 1 } : {}),
    };
    assert.equal(attempt.open(jweEncrypt(unb64u(request.key), payload)), null);
    assert.equal(attempt.open(seal(request, response)), null);
  }
});

test('a skipped question has neither an answer nor a commitment and cannot be stripped or inserted later', () => {
  const { request } = start();
  const reply = answer(request, jordan, [true, true, false]);
  assert.equal(reply.statements[2], null);
  assert.equal(reply.proofs[2], null);
  assert(!JSON.stringify(reply).includes(jordan.attributes.income.commitment));
  assert.deepEqual(verify(request, reply)?.[2], { question: incomes[1], result: null });
  reply.proofs[0] = reply.statements[0] = null;
  assert.equal(verify(request, reply), null);
  assert.throws(() => answer(request, jordan, [false, false, false]));
  const check = start();
  const declined = seal(check.request, 'declined');
  assert.equal(check.open(declined), 'declined');
  assert.equal(check.open(declined), null);
});

test('the proof covers the asker, key, time, nonce, purpose and even a question left unanswered', () => {
  const { request } = ask('casey', questions);
  const proof = answer(request, jordan, [true, false, false]);
  const other = start().request;
  const changes: Request[] = [
    { ...request, asker: 'ana' }, { ...request, key: other.key }, { ...request, nonce: other.nonce },
    { ...request, issued: request.issued - 1 }, { ...request, purpose: grant },
    { ...request, questions: [veteran, ages[1], incomes[1]] },
  ];
  for (const altered of changes) {
    assert(current(altered));
    assert.equal(verify(altered, proof), null);
  }
  const range = answer(request, jordan, [false, true, true]);
  assert.equal(verify({ ...request, nonce: other.nonce }, range), null);
});

test('reject ambiguous, expired, duplicated and off-menu requests', () => {
  const { request } = start();
  assert(!current(request, request.issued - 1));
  assert(!current(request, request.issued + lifetime));
  assert(!current({ ...request, nonce: request.nonce + '=' }));
  assert(!current({ ...request, asker: 'anonymous' } as unknown as typeof request));
  for (const qs of [[], [ages[2], ages[2]], [incomes[0], incomes[1]], [incomes[0], veteran], [{ ...incomes[0], limit: 59999 }]]) {
    assert(!current({ ...request, questions: qs }));
  }
});

test('tampered signatures, issuer, proofs, batches, extra fields and invalid encodings fail closed', () => {
  const { request } = start();
  const proof = answer(request, jordan, all);
  const other = answer(request, boundary, all);
  for (const tamper of [
    (r) => { r.statements[0]!.signature = change(r.statements[0]!.signature); },
    (r) => { r.statements[0]!.commitment = change(r.statements[0]!.commitment); },
    (r) => { r.statements[1]!.issuer = 'passport'; },
    (r) => { r.statements[1] = other.statements[1]; },
    (r) => { r.proofs[0] = other.proofs[0]; },
    (r) => { r.batch = other.batch; },
    (r) => { r.proofs[0] = change(r.proofs[0]!); },
    (r) => { r.proofs[1] = change(r.proofs[1]!); },
    (r) => { r.proofs[2] = r.proofs[2]!.slice(0, -2); },
    (r) => { r.proofs[0] = b64u(new Uint8Array(64).fill(255)); },
    (r) => { r.proofs[1] = b64u(unb64u(r.proofs[1]!).fill(255, 32, 64)); },
    (r) => { r.proofs[0] += '='; },
    (r) => { r.proofs.push(null); },
    (r) => { Object.assign(r.statements[0]!, { value: 1 }); },
  ] as ((r: typeof proof) => void)[]) {
    const copy = structuredClone(proof);
    tamper(copy);
    assert.equal(verify(request, copy), null);
  }
  assert.equal(verify(request, {}), null);
  assert.equal(verify(request, null), null);
});

test('even valid bit proofs must sum to the signed distance, on the correct side of the line', () => {
  const ctx = new Uint8Array(32);
  for (const value of [0, 1, 54, 55, 56, 255]) {
    const { commitment, blind } = commit(value);
    const below = value < 55;
    const gap = below ? 54 - value : value - 55;
    const proof = proveRange(ctx, 8, gap, blind, below);
    assert(checkRange(ctx, 8, commitment, 55, below, proof));
    assert(!checkRange(ctx, 8, commitment, 56, below, proof));
    assert(!checkRange(ctx, 8, commitment, 55, !below, proveRange(ctx, 8, gap, blind, !below)));
  }
  const zero = commit(0);
  assert(!checkBit(ctx, zero.commitment, true, proveBit(ctx, zero.commitment, true, zero.blind)));
  assert.throws(() => proveRange(ctx, 8, -1, zero.blind, true));
  assert.throws(() => proveRange(ctx, 8, 256, zero.blind, true));
});

test('one age and income line per asker per visit, even after a No, skip or decline', () => {
  const history: History[] = [{ role: 'answered', asker: 'casey', answers: [
    { question: incomes[1], result: false }, { question: ages[2], result: null },
  ] }];
  assert(changedLimit(history, 'casey', incomes[0]));
  assert(changedLimit(history, 'casey', ages[1]));
  assert(!changedLimit(history, 'casey', incomes[1]));
  assert(!changedLimit(history, 'ana', incomes[0]));
  history.unshift({ role: 'answered', asker: 'casey', answers: [{ question: incomes[0], result: null }] });
  assert(!changedLimit(history, 'casey', incomes[1]));
  assert(changedLimit(history, 'casey', incomes[0]));
  assert(!changedLimit(history, 'casey', veteran));
  assert(!changedLimit([], 'casey', incomes[2]));
});
