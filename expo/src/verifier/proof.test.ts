import assert from 'node:assert/strict';
import { test } from 'node:test';
import { concatBytes, randomBytes } from '@noble/hashes/utils.js';

import { unb64u } from '../online/b64';
import { checkBit, commit, proveBit } from './pedersen';
import { answer, ask, checkedRecords, seal, verify } from './proof';
import { ages, changedLimit, grant, incomes, type History, type Question, type Request } from './questions';
import { checkRange, proveRange } from './range';
import { current, lifetime, readRequest, requestBytes } from './request';
import { sampleRecords } from './samples';

const jordan = sampleRecords('jordan', false);
const boundary = sampleRecords('jordan', true);
const veteran: Question = { kind: 'veteran' };
const questions: Question[] = [veteran, ages[2], incomes[1]];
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

test('no anonymous, altered, duplicated or off-menu questions', () => {
  const { request } = start();
  const other = start().request;
  const changes: Partial<Request>[] = [
    { asker: 'ana' }, { asker: 'anonymous' as Request['asker'] }, { key: other.key }, { nonce: other.nonce },
    { issued: request.issued - 1000, expires: request.expires - 1000 }, { purpose: null },
    { questions: [veteran, ages[1], incomes[1]] }, { signature: other.signature },
  ];
  for (const changed of changes) assert(!current({ ...request, ...changed }));
  assert.throws(() => ask('jordan', questions, grant));
  for (const qs of [[], [ages[2], ages[2]], [incomes[0], incomes[1]], [incomes[0], veteran], [{ ...incomes[0], limit: 59999 }]]) {
    assert.throws(() => ask('casey', qs));
  }
});

test('three agencies, one sealed reply, one use, only questions, issuers and answers kept', () => {
  const first = start();
  const second = start();
  assert.notDeepEqual(first.request.nonce, second.request.nonce);
  assert.notDeepEqual(first.request.key, second.request.key);
  const reply = answer(first.request, jordan, all);
  const encrypted = seal(first.request, reply);
  assert.equal(second.open(encrypted), null);
  assert.equal(first.open(flip(encrypted, 40)), null);
  assert.deepEqual(first.open(encrypted), [
    { question: veteran, issuer: 'va', result: true },
    { question: ages[2], issuer: 'utah', result: true },
    { question: incomes[1], issuer: 'irs', result: true },
  ]);
  assert.equal(first.open(encrypted), null);
});

test('at $60,000 a dishonest holder cannot prove Yes, and both outcomes are equally long', () => {
  const { request } = start();
  const yes = answer(request, jordan, all);
  const no = answer(request, boundary, all);
  assert.deepEqual(verify(request, no)?.map((a) => a.result), [true, true, false]);
  assert.equal(seal(request, yes).length, seal(request, no).length);
  const lie = structuredClone(boundary);
  lie.attributes.income.value = 59999;
  assert.throws(() => checkedRecords(lie));
  const forged = answer(request, lie, all);
  assert.equal(forged[0], yes[0]);
  assert.equal(verify(request, forged), null);
  no[0] = yes[0];
  assert.equal(verify(request, no), null);
});

test('the same app proves No for veteran status, 21 or older from a passport and an income No', () => {
  const { request } = ask('jordan', [veteran, ages[0], incomes[0]]);
  const casey = structuredClone(sampleRecords('casey', false));
  const proof = answer(request, casey, all);
  assert.deepEqual(verify(request, proof)?.map((a) => a.result), [false, true, false]);
  assert.equal(verify(request, proof)?.[1]?.issuer, 'passport');
  casey.attributes.veteran.value = 1;
  assert.equal(verify(request, answer(request, casey, all)), null);
  casey.attributes.age.value = 20;
  assert.equal(verify(request, answer(request, casey, [false, true, false])), null);
  const ana = answer(request, sampleRecords('ana', false), [false, true, false]);
  assert.equal(verify(request, ana)?.[1]?.issuer, 'ny');
});

test('the verifier input consists only of flags, signed commitments and randomized proofs', () => {
  const { request } = start();
  const reply = answer(request, jordan, all);
  assert.equal(reply.length, 1 + 3 * (32 + 64) + 64 + 608);
  const bytes = Buffer.from(reply);
  for (const attr of Object.values(jordan.attributes)) {
    assert(bytes.includes(unb64u(attr.signature)));
    assert(bytes.includes(unb64u(attr.commitment)));
    assert(!bytes.includes(unb64u(attr.blind)));
  }
  for (const field of ['value', 'blind', 'Jordan', 'Rivera', '52640', '1988-04-12']) assert(!bytes.includes(field));
  assert(verify(request, reply));
  assert.notDeepEqual(answer(request, jordan, all), reply);
});

test('a skipped question has no credential and cannot be hidden or inserted after approval', () => {
  const { request } = start();
  const reply = answer(request, jordan, [true, true, false]);
  assert.equal(reply.length, 1 + 32 + 2 * 96 + 64 + 480);
  assert(!Buffer.from(reply).includes(unb64u(jordan.attributes.income.commitment)));
  assert.deepEqual(verify(request, reply)?.[2], { question: incomes[1], result: null });
  const stripped = concatBytes(Uint8Array.of(1), reply.subarray(1, 129), reply.subarray(225, 289));
  assert.equal(verify(request, stripped), null);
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
    for (const attempt of [start(), ask('ana', questions), ask('casey', [veteran, ages[1], incomes[1]], grant)]) {
      assert.equal(verify(attempt.request, proof), null);
      assert.equal(attempt.open(seal(attempt.request, proof)), null);
    }
  }
});

test('tampered signatures, issuer, answer mask, batch, proof and noncanonical encodings fail closed', () => {
  const { request } = start();
  const proof = answer(request, jordan, all);
  const partial = answer(request, jordan, [true, true, false]);
  const other = answer(request, boundary, all);
  const range = 1 + 3 * 96 + 64;
  for (const i of [0, 1, 33, 97, 129, 193, 225, 289, 321, range, range + 32, range + 128, range + 224, proof.length - 1]) {
    assert.equal(verify(request, flip(proof, i)), null, 'byte ' + i);
  }
  for (const changed of [
    flip(partial, 3), proof.slice(0, -1), concatBytes(proof, Uint8Array.of(1)), new Uint8Array(), randomBytes(100),
    proof.slice().fill(255, range + 128, range + 160), proof.slice().fill(255, 321, 353),
    concatBytes(proof.subarray(0, 193), other.subarray(193)), concatBytes(proof.subarray(0, range), other.subarray(range)),
  ]) assert.equal(verify(request, changed), null);
  for (const mask of [0, 3, 64, 85, 149, 213, 255]) assert.equal(verify(request, proof.slice().fill(mask, 0, 1)), null);
});

test('inclusive and strict boundaries, both directions, maximal values and the padded income-only proof', () => {
  const ctx = new Uint8Array(32);
  for (const [bits, limit, values] of [[8, 55, [0, 1, 54, 55, 56, 255]], [24, 60000, [0, 59999, 60000, 2 ** 24 - 1]]] as const) {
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
  const zero = commit(0);
  assert(!checkBit(ctx, zero.commitment, true, proveBit(ctx, zero.commitment, true, zero.blind)));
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
