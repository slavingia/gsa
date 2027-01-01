import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import Ajv from 'ajv';

import { ANSWERS_KEY } from '../../irs/desk-keys';
import { unb64u } from '../notify/envelope';
import * as BUSINESS from './business';
import * as COMMON from './common';
import * as REPORTS from './reports';
import * as RETURNS from './returns';
import { COVERAGE, shares } from './coverage';
import { fromSchema, recordSchema, toSchema } from './schema';
import { EXAMPLES } from './schema.files';
import { openForm, PLAIN_SIGN, sealForm, wordsFor } from './typed';
import { addItem, applying, feeOf, inLanguage, left, problems, readRecord, readType, record, setAll, shown, sampleFor, signers, TypeProblem, understood, WITH_IDENTITY, workedOut, type Answers, type Field, type Form } from './types';

const today = '2027-01-01';
const sample = (f: Field) => f.kind === 'typed' ? understood(f, sampleFor(f, today))! : f.kind === 'many' ? [f.options[0].value as string] : f.kind === 'document' ? { name: 'a.pdf', sha256: 'a'.repeat(64) }
  : f.kind === 'fact' ? (f.fact === 'SocialSecurityNumber' ? WITH_IDENTITY : f.fact.endsWith('Date') ? '1988-03-14' : 'Someone') : 'options' in f ? f.options[0].value : null;
/** Answers everything one person is asked, with the form's own samples and whatever is given. */
function fill(form: Form, given: Answers = {}, by?: string): Answers {
  let answers: Answers = { ...given };
  for (let n = 0; n < 400; n++) {
    const [f] = left(form, answers, by);
    if (!f) return answers;
    answers = f.kind === 'list' ? ((answers[f.path] as number ?? 0) < f.min ? addItem(f, answers) : setAll(f, answers, true)) : { ...answers, [f.path]: sample(f) };
  }
  throw new Error('It never ends');
}
const whole = (form: Form, given: Answers = {}) => signers(form, fill(form, given)).reduce((a, s) => fill(form, a, s.who), fill(form, given));

test('every common form is read, filled in, sent and read back, and is the same form as JSON', () => {
  const ajv = new Ajv({ unknownFormats: 'ignore' });
  for (const [name, source] of Object.entries({ ...COMMON, ...BUSINESS, ...REPORTS, ...RETURNS })) {
    const form = readType(source);
    assert.deepEqual(fromSchema(JSON.stringify(toSchema(form))), form, name);
    const answers = whole(form);
    assert.deepEqual(applying(form.fields, answers).filter((f) => !f.compute && answers[f.path] === undefined).map((f) => f.path), [], name);
    const sent = record(form, answers, today);
    assert.ok(readRecord(form, sent, today) || problems(form, answers, today).length, `${name} comes back`);
    const valid = ajv.compile(recordSchema(form));
    assert.ok(valid(sent), `${name}: ${ajv.errorsText(valid.errors)}`);
  }
});

test('the tax return matches the Tax Table and the credits', () => {
  const form = readType(RETURNS.IRS_1040);
  const file = (status: string, wages: number, kids: string[] = [], more: Answers = {}) => {
    const given: Answers = { 'you.born': '1988-03-14', 'filing.status': status, 'filing.spouse': 'Sam Rivera', dependents: kids.length, 'dependents#all': true, jobs: 1, 'jobs#all': true, 'jobs.0.wages': wages, 'jobs.0.withheld': 5000, interest: 0, ...more };
    kids.forEach((born, i) => { given[`dependents.${i}.born`] = born; });
    return (record(form, fill(form, given), today) as { sums: Record<string, number> }).sums;
  };
  // 74,820 less 16,100 is 58,720, in the row 58,700 to 58,750: 1,240 + 4,560 + 22% of 8,325.
  const single = file('Single', 74820);
  assert.deepEqual([single.taxable, single.tax, single.refund, single.owed], [58720, 7632, 0, 2632]);
  assert.equal(file('Single', 16100 + 27).tax, 4, 'a narrow row at the bottom');
  assert.equal(file('Single', 16100 + 3010).tax, 303);
  assert.equal(file('Married filing jointly', 32200 + 100800 + 50000).tax, 2480 + 9120 + 11000, 'over 100,000 uses the rates as they are');
  assert.equal(file('Head of household', 700000).taxable, 675850);
  const family = file('Married filing jointly', 60000, ['2015-05-01', '2009-12-31']);
  assert.deepEqual([family.tax, family.credit, family.used, family.additional, family.refund], [2843, 2700, 2700, 0, 4857], 'one under 17 and one not');
  const low = file('Head of household', 20000, ['2020-01-01', '2022-01-01'], { 'jobs.0.withheld': 0 });
  assert.deepEqual([low.tax, low.additional, low.refund], [0, 2625, 2625], '15% of what is over 2,500');
  assert.equal(file('Single', 210400, ['2015-05-01']).credit, 2200 - 50 * 11, 'it fades out');
  assert.equal(file('Single', 50000, [], { 'you.born': '1962-01-01' }).deduction, 18150, '65 on January 1 counts');
});

test('an 83(b) election has 30 days, and waits for a working day', () => {
  const form = readType(COMMON.IRS_83B);
  const by = (transferred: string) => record(form, fill(form, { 'property.transferred': transferred }), today) as { property: { deadline: string }; value: { income: number; worth: number } };
  assert.equal(by('2026-12-15').property.deadline, '2027-01-14');
  assert.equal(by('2026-12-03').property.deadline, '2027-01-04', 'day 30 is Saturday, January 2');
  assert.equal(by('2026-12-02').property.deadline, '2027-01-04', 'New Year’s Day, then a weekend');
  assert.equal(by('2026-12-19').property.deadline, '2027-01-19', 'Martin Luther King Jr. Day');
  assert.equal(by('2026-12-15').value.income, 0);
  assert.equal(by('2026-12-15').value.worth, 400);
  const late = fill(form, { 'property.transferred': '2026-11-20' });
  assert.match(problems(form, late, today)[0].say, /30 days are over/);
  assert.equal(readRecord(form, record(form, late, today), today), null, 'the IRS’s side refuses a late one too');
  assert.match(problems(form, fill(form, { 'property.transferred': '2027-02-01' }), today)[0].say, /before/);
});

test('someone else fills in and signs their own part, and it can’t go without it', async () => {
  const form = readType(COMMON.USCIS_I9);
  const mine = fill(form, { helped: false });
  assert.deepEqual(left(form, mine), []);
  assert.deepEqual(signers(form, mine, today), [{ who: 'Employer', name: '' }]);
  assert.ok(left(form, mine, 'Employer').every((f) => f.path.startsWith('employer.')));
  assert.throws(() => record(form, mine, today));
  const both = fill(form, mine, 'Employer');
  assert.equal(signers(form, both, today)[0].name, 'Morgan Lee');
  assert.equal((record(form, both, today) as { employer: { lastDay: string } }).employer.lastDay, '2027-01-07');
  assert.equal(signers(form, { ...mine, helped: true }, today).length, 2, 'and a preparer, when someone helped');
  for (const [body, why] of [
    ['/** @signer Boss: a.n */ type F = { /** @by Bos */ a: { n: string } }', /one of the form’s @signers/],
    ['/** @signer Boss: a.n */ type F = { /** @by Boss */ a: { n: FullName } }', /is the person filling this in/],
    ['/** @signer Boss: l.n */ type F = { l: { /** @by Boss */ n: string }[] }', /inside a list|Everyone on a list/],
  ] as const) assert.throws(() => readType(body), (e) => e instanceof TypeProblem && why.test(e.message), body);
});

test('everyone on a list signs, so an S corporation needs every shareholder', async () => {
  const form = readType(COMMON.IRS_S_CORP);
  const answers = fill(form, { shareholders: 2, 'shareholders.0.name': 'Ana Diaz', 'shareholders.1.name': 'Lee Park', 'shareholders.0.percent': 60, 'shareholders.1.percent': 40 });
  const due = signers(form, answers, today);
  assert.deepEqual(due, [{ who: 'Shareholder', name: 'Ana Diaz' }, { who: 'Shareholder', name: 'Lee Park' }]);
  const at = Date.parse(`${today}T12:00:00Z`);
  const key = unb64u(ANSWERS_KEY);
  const send = async (also: typeof due) => openForm('irs', COMMON.IRS_S_CORP, form, await sealForm('irs', COMMON.IRS_S_CORP, form, record(form, answers, today), [], at, also.map((s) => ({ ...s, at: new Date(at).toISOString() }))), key);
  assert.equal((await send(due)).record.shareholders instanceof Array, true);
  await assert.rejects(send(due.slice(0, 1)), /has not/);
  assert.equal(problems(form, { ...answers, 'shareholders.1.percent': 30 }, today).length, 1);
});

test('another person’s number and a bank account are masked, and only an exact one is taken', () => {
  const form = readType('type F = { spouseSSN: PersonSSN; pay: BankAccount; businessName: string; classNumber: string }');
  const [ssn, bank] = form.fields;
  assert.equal(shown(ssn, '000-12-3456'), '•••-••-3456');
  assert.equal(shown(bank, '000000000 000123456'), 'Account ending 3456');
  assert.equal(understood(ssn, '12'), undefined);
  for (const name of ['ssn', 'spouseSSN', 'my_ssn', 'ssnOfChild', 'accountNumber']) assert.throws(() => readType(`type F = { ${name}: string }`), /doesn’t ask people to type/, name);
});

test('a fee, a picture and a box that has to be agreed to', () => {
  const form = readType(COMMON.STATE_PASSPORT);
  const fee = (card: string) => feeOf(form, { card }, today);
  assert.deepEqual([fee('Passport book'), fee('Passport card'), fee('Both'), feeOf(form, {}, today)], [130, 30, 160, null]);
  const answers = fill(form);
  const no = record(form, answers, today) as { eligible: Record<string, boolean> };
  no.eligible.haveIt = false;
  assert.equal(readRecord(form, no, today), null);
  assert.ok(form.fields.some((f) => f.kind === 'document' && f.photo));
  const license = readType(COMMON.CO_LICENSE);
  assert.equal(feeOf(license, fill(license, { motorcycle: true, donation: null }), today), 34);
});

test('a form in Spanish gives the same record, and the Spanish words are the ones signed', async () => {
  const form = readType(COMMON.UTAH_SNAP);
  const es = inLanguage(form, 'es');
  assert.equal(es.name, 'Solicite SNAP');
  const missing = (a: Field[], b: Field[]): string[] => a.flatMap((f, i) => [...(f.ask === b[i].ask ? [f.ask] : []), ...('then' in f ? missing(f.then, (b[i] as typeof f).then) : 'of' in f ? missing(f.of, (b[i] as typeof f).of) : [])]);
  assert.deepEqual(missing(form.fields, es.fields).filter((w) => w !== 'Total'), [], 'every question has its Spanish');
  const answers = fill(form, { 'home.household': 1, 'home.household#all': true });
  assert.deepEqual(record(es, answers, today), record(form, answers, today));
  const at = Date.parse(`${today}T12:00:00Z`);
  const parcel = await sealForm('irs', COMMON.UTAH_SNAP, form, record(form, answers, today), [], at, [], 'es');
  const got = await openForm('irs', COMMON.UTAH_SNAP, form, parcel, unb64u(ANSWERS_KEY));
  assert.equal(got.signed.words, wordsFor(form, 'es'));
  assert.match(got.signed.words, /Bajo pena de perjurio/);
  assert.notEqual(got.signed.words, PLAIN_SIGN);
  const french = await sealForm('irs', COMMON.UTAH_SNAP, form, record(form, answers, today), [], at, [], 'fr');
  await assert.rejects(openForm('irs', COMMON.UTAH_SNAP, form, french, unb64u(ANSWERS_KEY)), /language/);
  assert.throws(() => readType('/** @es Hello = Hola */ type F = { a: string }'), /doesn’t say “Hello”/);
});

test('a table has to go up, and a rule has to name one', () => {
  for (const [source, why] of [
    ['/** @table t 0 1, 0 2 */ type F = { a: number }', /going up/],
    ['/** @table t 0 1 */ type F = { a: number; /** @compute lookup(u, a) */ b: number }', /needs a @table/],
    ['/** @fee 3 */ type F = { a: number }', /who takes it/],
  ] as const) assert.throws(() => readType(source), why, source);
  const form = readType('/** @table t 0 5, 10 7 */ type F = { a: number; /** @compute lookup(t, a) */ b: number }');
  assert.deepEqual([-1, 0, 9, 10].map((a) => workedOut(form, { a }, today).b), [null, 5, 5, 7]);
});

test('the coverage list points at forms that exist, and its sums hold', () => {
  for (const row of COVERAGE) {
    assert.ok(row.source.startsWith('https://'), row.form);
    assert.equal(!!row.example, row.status === 'written' || row.status === 'part', row.form);
    if (row.example) assert.ok(Object.hasOwn(EXAMPLES, row.example), row.example);
  }
  // The page says the same as the list: each form's count and state, and the shares.
  const page = readFileSync(new URL('../../../schema/index.html', import.meta.url), 'utf8');
  const label = { written: 'Written', part: 'Simplest case', likely: 'Should fit', no: 'Doesn’t fit', off: 'Off' };
  for (const row of COVERAGE) {
    const line = page.split('\n').find((l) => l.includes(`data-l="Form">${row.form}<`));
    assert.ok(line?.includes(row.yearly?.toLocaleString('en-US') ?? 'Not counted') && line.includes(`>${label[row.status]}<`), `schema/index.html: ${row.form}`);
  }
  const people = shares(false);
  for (const share of [people.written, people.part, people.likely, people.off]) assert.ok(page.includes(`<td data-l="Share">${share < 0.1 ? (share * 100).toFixed(1) : Math.round(share * 100)}%</td>`), `schema/index.html: ${share}`);
  for (const business of [true, false]) {
    const { total, ...parts } = shares(business);
    assert.ok(total > 0 && Math.abs(Object.values(parts).reduce((n, v) => n + v, 0) - 1) < 1e-9);
  }
});
