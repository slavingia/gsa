import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

import { ANSWERS_KEY as UTAH_KEY } from '../../utah/desk-keys';
import { ANSWERS_KEY } from '../../va/desk-keys';
import { unb64u } from '../notify/envelope';
import { QUESTIONS } from './form';
import { UTAH_WEEKLY, VA_INTENT } from './published';
import { openForm, sealForm } from './typed';
import { applying, bare, fillIn, left, plain, readRecord, readType, record, shown, TypeProblem, type Answers } from './types';

const known = { FullName: 'Jordan Rivera', BirthDate: '1988-03-14', MailingAddress: '1 Sample St' };
const va = readType(VA_INTENT);
const done = (): Answers => ({ ...fillIn(va, known), filedBefore: true, benefits: ['Pension'], electronicMail: false });

test('a type becomes a form: facts are filled in, and only the rest is asked', () => {
  assert.equal(va.name, 'Intent to File a Claim');
  assert.equal(va.omb, '2900-0826');
  assert.match(va.sign!, /^By filing this form, .* within one year\.$/);
  const answers = fillIn(va, known);
  assert.deepEqual(left(va, answers).map((f) => f.ask), ['Have you ever filed a VA claim?', 'Which benefits do you intend to file for?', 'Do you agree to get electronic mail from VA about your claim?']);
  assert.equal(shown(va.fields[1], answers.dateOfBirth), 'March 14, 1988');
  assert.deepEqual(record(va, done()), { veteranName: 'Jordan Rivera', dateOfBirth: '1988-03-14', mailingAddress: '1 Sample St', filedBefore: true, benefits: ['Pension'], electronicMail: false });
});

test('with every comment taken out it is still a form, with plainer questions and no words to sign', () => {
  const form = readType(bare(VA_INTENT));
  assert.deepEqual(form.fields.map((f) => [f.path, f.kind]), va.fields.map((f) => [f.path, f.kind]));
  assert.deepEqual([form.name, form.sign, form.omb], ['Intent to file', null, null]);
  assert.equal(form.fields[3].ask, 'Filed before?');
  assert.equal(plain('dateOfBirth'), 'Date of birth');
  assert.ok(readType(bare(UTAH_WEEKLY)).fields.every((f) => !f.worded));
});

test('a question inside a yes is asked only after the yes, and a changed mind leaves nothing behind', () => {
  const form = readType(UTAH_WEEKLY);
  const answers: Answers = { ...fillIn(form, known), worked: true, 'worked.pay': 420, ableToWork: true, refusedWork: false, newEmployers: 'Four or more' };
  assert.deepEqual(record(form, answers).worked, { pay: 420 });
  assert.equal(record(form, { ...answers, worked: false }).worked, false);
  assert.deepEqual(left(form, { ...answers, 'worked.pay': undefined as never }).map((f) => f.path), ['worked.pay']);
  assert.equal(applying(form.fields, { ...answers, worked: false }).some((f) => f.path === 'worked.pay'), false);
});

test('Utah’s type asks what its weekly claim asks', () => {
  const every = applying(readType(UTAH_WEEKLY).fields, { worked: true });
  assert.deepEqual(every.slice(1).map((f) => f.ask), QUESTIONS.map((q) => q.ask));
});

test('a record that is not exactly the type is refused', () => {
  const good = record(va, done());
  assert.deepEqual(readRecord(va, JSON.parse(JSON.stringify(good))), done());
  const { filedBefore: _, ...short } = good;
  for (const bad of [null, [], short, { ...good, extra: 1 }, { ...good, filedBefore: 'yes' }, { ...good, benefits: [] }, { ...good, benefits: ['Pension', 'Pension'] }, { ...good, benefits: ['Cash'] }, { ...good, dateOfBirth: 'March' }, { ...good, filedBefore: null }]) assert.equal(readRecord(va, bad), null, JSON.stringify(bad));
  const weekly = readType(UTAH_WEEKLY);
  assert.equal(readRecord(weekly, { name: 'J', worked: true, ableToWork: true, refusedWork: false, newEmployers: 'Four or more' }), null, 'a yes without the pay');
});

test('an optional question can be left out', () => {
  const form = readType('type A = { b?: boolean; c: { d: number } }');
  assert.deepEqual(record(form, { b: null, 'c.d': 2 }), { c: { d: 2 } });
  assert.deepEqual(readRecord(form, { c: { d: 2 } }), { b: null, 'c.d': 2 });
});

test('what cannot be a question is refused in words, with its line', () => {
  const says = (source: string, line: number, words: RegExp) => assert.throws(() => readType(source), (e) => e instanceof TypeProblem && e.line === line && words.test(e.message), source);
  says('type A = {\n  note: string;\n}', 2, /open text/);
  says('type A = {\n  ssn: SocialSecurityNumber;\n}', 2, /doesn’t know the type SocialSecurityNumber/);
  says('type A = {\n  a: boolean;\n  a: boolean;\n}', 3, /twice/);
  says('type A = {\n  a: boolean;', 2, /stops before/);
  says('type A = { __proto__: boolean }', 1, /can’t be a field/);
  says('type A = { constructor: boolean }', 1, /can’t be a field/);
  says('type A = { a: toString }', 1, /doesn’t know/);
  says('type A = {}', 1, /nothing to ask/);
  says('type A = { a: boolean } type B = { b: boolean }', 1, /more after it/);
  says('type A = { a: 1 }', 1, /isn’t part/);
  says('type A = { a: {b: {c: {d: {e: boolean}}}} }', 1, /too deep/);
  says('', 1, /Expected/);
  says('x'.repeat(9000), 1, /too long/);
});

test('only the agency opens it, and only for the type it published', async () => {
  const parcel = await sealForm('va', VA_INTENT, va, record(va, done()));
  assert.doesNotMatch(JSON.stringify(parcel), /Jordan|Pension/);
  const got = await openForm('va', VA_INTENT, va, parcel, unb64u(ANSWERS_KEY));
  assert.deepEqual(got.answers, done());
  assert.equal(got.signed.words, va.sign);
  await assert.rejects(openForm('utah', VA_INTENT, va, parcel, unb64u(UTAH_KEY)), 'another agency');
  await assert.rejects(openForm('va', VA_INTENT, va, { ...parcel, id: 'another' }, unb64u(ANSWERS_KEY)), 'changed on the way');
  const other = VA_INTENT.replace('electronicMail', 'electronicPost');
  await assert.rejects(openForm('va', other, readType(other), parcel, unb64u(ANSWERS_KEY)), /another version/);
});

test('the VA stand-in’s private key is not in America’s code or its built files', () => {
  const root = new URL('../../', import.meta.url);
  for (const [folder, ends] of [['src/', /\.tsx?$/], ['america/', /\.tsx?$/], ['../prototype/america/', /\.js$/]] as const) {
    const at = new URL(folder, root);
    for (const f of readdirSync(at, { recursive: true, encoding: 'utf8' }).filter((n) => ends.test(n) && !n.includes('node_modules') && !n.endsWith('.test.ts'))) assert.ok(!readFileSync(new URL(f, at), 'utf8').includes(ANSWERS_KEY), f);
  }
});
