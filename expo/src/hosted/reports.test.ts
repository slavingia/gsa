import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as REPORTS from './reports';
import { IRS_ESTIMATED } from './returns';
import { applying, left, addItem, problems, readRecord, readType, record, sampleFor, setAll, understood, WITH_IDENTITY, type Answers, type Field, type Form } from './types';

const today = '2027-01-01';
const sample = (f: Field, last: boolean) => f.kind === 'typed' ? understood(f, sampleFor(f, today))! : f.kind === 'many' ? [f.options[0].value as string] : f.kind === 'document' ? { name: 'a.pdf', sha256: 'a'.repeat(64) }
  : f.kind === 'fact' ? (f.fact === 'SocialSecurityNumber' ? WITH_IDENTITY : f.fact.endsWith('Date') ? '1988-03-14' : 'Someone') : 'options' in f ? f.options[last ? f.options.length - 1 : 0].value : null;
/** Answers a form from end to end, taking the first or the last of each choice and adding one to each list. */
function fill(form: Form, given: Answers = {}, last = false): Answers {
  let answers: Answers = { ...given };
  for (let n = 0; n < 500; n++) {
    const [f] = left(form, answers);
    if (!f) return answers;
    answers = f.kind === 'list' ? ((answers[f.path] as number ?? 0) < Math.max(1, f.min) ? addItem(f, answers) : setAll(f, answers, true)) : { ...answers, [f.path]: sample(f, last) };
  }
  throw new Error('It never ends');
}

test('each report comes back whole, whichever way it is answered', () => {
  for (const [name, source] of Object.entries(REPORTS)) {
    const form = readType(source);
    for (const last of [false, true]) {
      const answers = fill(form, {}, last);
      assert.deepEqual(problems(form, answers, today), [], name);
      assert.ok(readRecord(form, record(form, answers, today), today), `${name}, ${last ? 'last' : 'first'} choices`);
    }
  }
});

test('someone else’s account of a day can say they don’t know, and the person’s own can’t', () => {
  const own = readType(REPORTS.SSA_FUNCTION);
  const other = readType(REPORTS.SSA_FUNCTION_OTHER);
  assert.doesNotMatch(REPORTS.SSA_FUNCTION, /Don’t know|(Do|Can|could|Have) they\b/);
  assert.doesNotMatch(REPORTS.SSA_FUNCTION_OTHER, /Do you (drive|cook|make)|@sample .*\b(I|me)\b/);
  const asked = (form: Form, given: Answers) => applying(form.fields, fill(form, given)).map((f) => f.path);
  assert.ok(asked(own, { 'meals.cooks': false }).includes('meals.why') && !asked(own, { 'meals.cooks': false }).includes('meals.which'));
  assert.ok(!asked(other, { 'meals.cooks': 'Don’t know' }).some((p) => p === 'meals.why' || p === 'meals.which'));
});

test('estimated tax follows the worksheet', () => {
  const form = readType(IRS_ESTIMATED);
  const sums = (given: Answers) => (record(form, fill(form, given), today) as { sums: Record<string, number | boolean> }).sums;
  // By hand: 40,000 x 92.35% = 36,940. 15.3% of it is 5,651.82, and half is 2,825.91.
  // 70,000 - 2,825.91 - 16,100 = 51,074.09, which is taxed 5,800 + 22% of 674.09 = 5,948.30. In all 11,600.12.
  const plain = sums({ filing: 'Single' });
  assert.deepEqual([plain.net, plain.selfEmployment, plain.income, plain.taxable, plain.tax, plain.total], [36940, 5651.82, 67174.09, 51074.09, 5948.3, 11600.12]);
  assert.deepEqual([plain.required, plain.needed, plain.each], [9000, true, 1750], 'last year’s 9,000 is less than 90%, and 2,000 is withheld');
  assert.equal(sums({ filing: 'Single', 'last.income': 150001 }).required, 9900, '110% for a higher income');
  assert.equal(sums({ filing: 'Single', 'last.tax': 20000 }).required, 10440.11, '90% of this year’s');
  assert.deepEqual([sums({ filing: 'Single', 'expect.withheld': 10700 }).needed, sums({ filing: 'Single', 'expect.withheld': 10700 }).each], [false, 0]);
  assert.equal(sums({ filing: 'Single', 'expect.wages': 184500 }).selfEmployment, 1071.26, 'only Medicare once wages reach the limit');
  assert.equal(sums({ filing: 'Married filing separately', 'expect.income': 500000, 'expect.own': 0 }).tax, 103291.75 + (483900 - 384350) * 0.37);
});
