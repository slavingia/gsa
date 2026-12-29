import { hexToBytes } from '@noble/hashes/utils.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodeQR } from 'qr/decode.js';

import { checkProof } from './bundle';
import { fact } from './facts';
import { answer, askBytes, askLink, backLink, newAsk, readAsk, readBack, readReturn, RETURNS } from './handoff';
import { agenciesOf, needFor, needLink, needText, opens, readNeed, readNeedLink } from './need';
import { program, PROGRAMS } from './programs';
import { linkModules, readCode, renderCode } from './qr';
import { agencySecret, sampleRecords } from './samples';
import vectors from './vectors.json';

const NOW = Date.UTC(2026, 11, 19, 16);
const rosa = sampleRecords('rosa', false, NOW);
const casey = sampleRecords('casey', false, NOW);
const secrets = { irs: agencySecret('irs', 'transport'), va: agencySecret('va', 'transport') };
const base = RETURNS[0];

test('a need link names a program, an office and catalog facts, and nothing about a person', () => {
  const texts = Object.fromEntries(PROGRAMS.map((p) => [p.id, needText(needFor(p, 1, 'd'))]));
  assert.deepEqual(texts, {
    lifeline: '1.1.1.d.14~6_3p135', snap: '1.2.1.d.6_3p130', 'fee-waiver': '1.3.1.d.14~6_3p150', 'senior-pass': '1.4.1.d.1a62',
    'access-pass': '1.5.1.d.14~15', 'property-tax': '1.6.1.d.8_10a10', 'medicare-savings': '1.7.1.d.6_3p135_16',
    'tax-relief': '1.8.1.d.24_10a10_3u44221', unemployment: '1.9.1.d.24',
  });
  for (const p of PROGRAMS) {
    const need = needFor(p, 2, 'w');
    const read = readNeed(needText(need));
    assert(read.ok && read.listed && read.program === p);
    assert.deepEqual(read.need, need);
    assert.equal(readNeedLink(needLink(base, need)), needText(need));
  }
  assert.equal(Math.max(...PROGRAMS.map((p) => needLink(base, needFor(p, 1, 'd')).length)), 72);
});

test('the printed code is a plain link a phone camera reads, version 5 at most', () => {
  for (const p of PROGRAMS) {
    const link = needLink(base, needFor(p, 1, 'd'));
    const matrix = linkModules(link);
    assert(matrix.length <= 37 + 8);
    const frame = renderCode(matrix, 392);
    assert.equal(decodeQR(frame), link);
  }
});

test('one agency with its own app opens that app, anything else opens Login', () => {
  const to = (id: string, apps?: Parameters<typeof opens>[1]) => opens(needFor(program(id)!, 1, 'd').routes, apps);
  assert.deepEqual(to('snap'), { app: 'agency', agency: 'irs' });
  assert.deepEqual(to('property-tax'), { app: 'agency', agency: 'va' });
  assert.deepEqual(to('access-pass'), { app: 'agency', agency: 'ssa' });
  assert.deepEqual(to('lifeline'), { app: 'login' });
  assert.deepEqual(to('medicare-savings'), { app: 'login' });
  assert.deepEqual(to('senior-pass'), { app: 'login' });
  assert.deepEqual(to('snap', ['va']), { app: 'login' });
  assert.deepEqual(agenciesOf(needFor(program('medicare-savings')!, 1, 'd').routes), ['irs', 'ssa']);
});

test('newer, unknown, altered and malformed need links', () => {
  assert.deepEqual(readNeed('2.2.1.d.6_3p130'), { ok: false, why: 'newer' });
  for (const text of vectors.refused.slice(1)) assert.deepEqual(readNeed(text), { ok: false, why: 'invalid' }, text);
  const unknown = readNeed('1.99.1.d.14');
  assert(unknown.ok && unknown.program === null && !unknown.listed);
  const more = readNeed('1.2.1.d.6_3p130_14');
  assert(more.ok && more.program?.id === 'snap' && !more.listed);
  assert.equal(readNeedLink('http://example.com/?need=1.2.1.d.6'), null);
  assert.equal(readNeedLink('not a link'), null);
});

test('an agency app answers one request and Login accepts only that answer', () => {
  const ask = newAsk('irs', rosa.subject, ['household-size', 'agi', 'household'].map(fact));
  assert.deepEqual(ask.facts, [6, 3]);
  assert.deepEqual(readAsk(askBytes(ask)), ask);
  const reply = answer(ask, rosa, secrets.irs);
  const back = readReturn(reply, ask);
  assert(back.ok && back.status === 'facts');
  assert.deepEqual(back.attributes, { 'irs.household': rosa.attributes['irs.household'], 'irs.agi': rosa.attributes['irs.agi'] });
  assert.deepEqual(readBack(new URL(backLink(ask, reply)).hash), reply);
  assert(askLink('https://apps.example/irs/', ask).length < 140);

  const again = newAsk('irs', rosa.subject, [fact('agi'), fact('household')]);
  assert.deepEqual(readReturn(reply, again), { ok: false });
  assert.deepEqual(readReturn(reply, { ...ask, back: 'https://evil.example/' }), { ok: false });
  assert.deepEqual(readReturn(answer(ask, rosa, secrets.va), ask), { ok: false });
  assert.deepEqual(readReturn(answer(ask, casey, secrets.irs), ask), { ok: true, status: 'none', agency: 'irs' });
  for (let i = 0; i < reply.length; i += 13) {
    const changed = reply.slice();
    changed[i] ^= 1;
    assert.deepEqual(readReturn(changed, ask), { ok: false }, 'byte ' + i);
  }
  assert.deepEqual(readReturn(reply.subarray(0, reply.length - 1), ask), { ok: false });
});

test('declined, no record and a return address the agency does not know', () => {
  const ask = newAsk('va', casey.subject, [fact('veteran'), fact('rating')]);
  assert.deepEqual(readReturn(answer(ask, casey, secrets.va), ask), { ok: true, status: 'none', agency: 'va' });
  assert.deepEqual(readReturn(answer(ask, casey, secrets.va, 'declined'), ask), { ok: true, status: 'declined', agency: 'va' });
  const elsewhere = { ...newAsk('irs', rosa.subject, [fact('agi')]), back: 'https://evil.example/' };
  assert.deepEqual(readReturn(answer(elsewhere, rosa, secrets.irs), elsewhere), { ok: true, status: 'refused', agency: 'irs' });
  assert.equal(readAsk(askBytes(ask).subarray(1)), null);
  const mixed = askBytes(ask);
  mixed[1] = 1;
  assert.equal(readAsk(mixed), null);
});

test('the committed vectors parse and verify', () => {
  for (const item of vectors.needs) {
    const read = readNeed(readNeedLink(item.link));
    assert(read.ok && read.listed && read.program?.id === item.program && needText(read.need) === item.text);
    const to = opens(read.need.routes);
    assert.equal(to.app === 'agency' ? to.agency : 'login', item.opens);
  }
  const ask = readAsk(hexToBytes(vectors.ask.hex))!;
  assert.deepEqual([ask.agency, ask.facts, ask.back, ask.subject], [vectors.ask.agency, vectors.ask.facts, vectors.ask.back, vectors.ask.subject]);
  assert.equal(askLink(vectors.ask.app, ask), vectors.ask.link);
  const facts = readReturn(hexToBytes(vectors.returns.facts.hex), ask);
  assert(facts.ok && facts.status === 'facts');
  assert.deepEqual(Object.fromEntries(Object.entries(facts.attributes).map(([key, a]) => [key, a.value])), vectors.values);
  assert.deepEqual(readBack(new URL(vectors.returns.facts.link).hash), hexToBytes(vectors.returns.facts.hex));
  assert.deepEqual(readReturn(hexToBytes(vectors.returns.declined.hex), ask), { ok: true, status: 'declined', agency: 'irs' });
  assert.deepEqual(readReturn(hexToBytes(vectors.returns.refused.hex), ask), { ok: true, status: 'refused', agency: 'irs' });
  assert.deepEqual(readReturn(hexToBytes(vectors.none.hex), readAsk(hexToBytes(vectors.none.ask))!), { ok: true, status: 'none', agency: 'va' });
  const proof = checkProof(readCode('proof', vectors.proof.code)!, { now: vectors.proof.now + 1000 });
  assert(proof.ok && proof.program.id === vectors.proof.program && proof.office === vectors.proof.office);
  assert.deepEqual(proof.answers.map((a) => a.value ?? a.result), [2, true]);
  assert.deepEqual(readCode('proof', vectors.proof.code), hexToBytes(vectors.proof.hex));
});
