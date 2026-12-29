import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { inStep } from '../../scripts/make_facts';
import { checkProof, deskBytes, deskCode, linked, linkFragment, prepare, readDesk, readFragment, shown } from './bundle';
import { ceiling, guideline, program, PROGRAMS, standing } from './programs';
import { sampleRecords } from './samples';

const NOW = Date.UTC(2026, 11, 19, 16);
const rosa = sampleRecords('rosa', false, NOW);
const jordan = sampleRecords('jordan', false, NOW);
const casey = sampleRecords('casey', false, NOW);
const everything = ['login', 'irs', 'va', 'ssa', 'dod', 'utah'];
const lifeline = program('lifeline')!;
const snap = program('snap')!;

test('the 2026 poverty guideline and each program line by household size', () => {
  assert.deepEqual([1, 2, 4, 8].map(guideline), [15960, 21640, 33000, 55720]);
  assert.deepEqual([130, 135, 150].map((percent) => ceiling(percent, 2)), [28132, 29214, 32460]);
  assert.equal(ceiling(130, 4), 42900);
});

test('what each sample person appears to meet, and which agency is still missing', () => {
  const met = (records: typeof rosa, agencies: string[]) => PROGRAMS.map((p) => standing(p, records, agencies).state);
  assert.deepEqual(met(rosa, everything), ['met', 'met', 'met', 'met', 'met', 'unmet', 'met', 'unmet', 'unmet']);
  assert.deepEqual(met(rosa, ['login']), ['missing', 'missing', 'missing', 'met', 'missing', 'missing', 'missing', 'missing', 'missing']);
  assert.deepEqual(met(rosa, ['login', 'irs']), ['met', 'met', 'met', 'met', 'missing', 'missing', 'missing', 'missing', 'missing']);
  assert.deepEqual(met(jordan, everything), ['unmet', 'unmet', 'unmet', 'unmet', 'unmet', 'met', 'unmet', 'unmet', 'met']);
  assert.deepEqual(met(casey, everything), ['unmet', 'unmet', 'unmet', 'unmet', 'unmet', 'unmet', 'unmet', 'unmet', 'unmet']);
  assert.deepEqual(standing(lifeline, rosa, ['login', 'irs']), { state: 'met', route: 1, questions: [{ fact: 'household-size' }, { fact: 'agi', limit: 29215, under: true }] });
  assert.deepEqual(standing(lifeline, rosa, everything), { state: 'met', route: 0, questions: [{ fact: 'ssi' }] });
  assert.deepEqual(standing(lifeline, rosa, ['login']), { state: 'missing', agencies: ['ssa', 'irs'] });
  assert.deepEqual(standing(program('medicare-savings')!, jordan, ['login', 'irs']), { state: 'unmet' });
  assert.deepEqual(standing(program('medicare-savings')!, rosa, ['login', 'irs']), { state: 'missing', agencies: ['ssa'] });
});

test('a prepared proof carries only the program’s answers and verifies with no request', () => {
  const now = NOW;
  const bytes = prepare(rosa, { program: snap, route: 0, office: 1, link: false, now });
  assert.equal(bytes.length, 5 + 4 + 16 + 1 + 1 + 192 + 304 + 64 + 14 * 48 + 160);
  const result = checkProof(bytes, { now: now + 1000 });
  assert(result.ok);
  assert.deepEqual(result.answers, [{ question: { fact: 'household-size' }, result: true, value: 2 }, { question: { fact: 'agi', limit: 28133, under: true }, result: true }]);
  assert.deepEqual([result.program.id, result.office, result.fresh, result.link, result.expires - result.minted], ['snap', 1, false, false, shown]);
  for (const text of ['19840', 'Rosa', 'Delgado']) assert(!Buffer.from(bytes).includes(text));
  assert.throws(() => prepare(jordan, { program: snap, route: 0, office: 1, link: false, now }), /Not met/);
  assert.throws(() => prepare(casey, { program: program('property-tax')!, route: 0, office: 0, link: false, now }), /Not met/);
  assert.throws(() => prepare(rosa, { program: snap, route: 0, office: 9, link: false, now }));
});

test('a proof is tied to its program, route, office and time, and every byte matters', () => {
  const now = NOW;
  const bytes = prepare(rosa, { program: lifeline, route: 1, office: 2, link: false, now });
  for (let i = 0; i < bytes.length; i += i < 40 ? 1 : 37) {
    const changed = bytes.slice();
    changed[i] ^= 1;
    assert.equal(checkProof(changed, { now }).ok, false, 'byte ' + i);
  }
  const asSnap = bytes.slice();
  asSnap[1] = snap.code;
  asSnap[2] = 0;
  assert.deepEqual(checkProof(asSnap, { now }), { ok: false, why: 'invalid' });
  const size = bytes.slice();
  size[5 + 4 + 16 + 1] = 3;
  assert.deepEqual(checkProof(size, { now }), { ok: false, why: 'invalid' });
  assert.deepEqual(checkProof(bytes, { now: now + shown }), { ok: false, why: 'expired' });
  assert.deepEqual(checkProof(bytes, { now: now - 61000 }), { ok: false, why: 'expired' });
  assert(checkProof(bytes, { now: now + shown - 1 }).ok);
});

test('a desk remembers what it has seen, and its own code upgrades a proof to fresh', () => {
  const now = NOW;
  const seen = new Set<string>();
  const bytes = prepare(rosa, { program: lifeline, route: 0, office: 0, link: false, now });
  assert(checkProof(bytes, { now, seen }).ok);
  assert.deepEqual(checkProof(bytes, { now, seen }), { ok: false, why: 'replayed' });
  assert(checkProof(bytes, { now, seen: new Set() }).ok);
  const again = prepare(rosa, { program: lifeline, route: 0, office: 0, link: false, now });
  assert(checkProof(again, { now, seen }).ok);

  const desk = deskCode(3, now);
  const wire = deskBytes(desk);
  assert.equal(wire.length, 22);
  assert.deepEqual(readDesk(wire, now), desk);
  assert.equal(readDesk(wire, now + shown), null);
  assert.equal(readDesk(wire.slice(0, -1), now), null);
  const bound = prepare(rosa, { program: lifeline, route: 0, office: 0, link: false, desk, now });
  const fresh = checkProof(bound, { now, desk, seen });
  assert(fresh.ok && fresh.fresh && fresh.office === 3);
  assert.deepEqual(checkProof(bound, { now, desk: deskCode(3, now) }), { ok: false, why: 'other-desk' });
  assert.deepEqual(checkProof(bound, { now }), { ok: false, why: 'other-desk' });
  assert.throws(() => prepare(rosa, { program: lifeline, route: 0, office: 0, link: true, desk, now }));
});

test('a link keeps the proof in the fragment, lasts a day and stays short', () => {
  const now = NOW;
  const bytes = prepare(rosa, { program: snap, route: 0, office: 1, link: true, now });
  const fragment = linkFragment(bytes);
  assert(fragment.length < 2000);
  assert.deepEqual(readFragment('#' + fragment), bytes);
  assert.equal(readFragment('#p=' + 'A'.repeat(10)), null);
  assert.equal(readFragment('#' + fragment + '='), null);
  assert.equal(readFragment('#q=' + fragment.slice(2)), null);
  const result = checkProof(bytes, { now: now + linked - 1 });
  assert(result.ok && result.link);
  assert.deepEqual(checkProof(bytes, { now: now + linked }), { ok: false, why: 'expired' });
  const short = prepare(rosa, { program: snap, route: 0, office: 1, link: false, now });
  short[4] = 1;
  assert.deepEqual(checkProof(short, { now }), { ok: false, why: 'invalid' });
});

test('the facts table in VERIFY.md is the catalog', () => {
  assert(inStep(readFileSync('VERIFY.md', 'utf8')), 'run npx tsx scripts/make_facts.ts');
});
