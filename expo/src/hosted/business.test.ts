import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as BUSINESS from './business';
import * as RETURNS from './returns';
import { fromSchema, toSchema } from './schema';
import { addItem, left, problems, readRecord, readType, record, sampleFor, setAll, understood, type Answers, type Field, type Form } from './types';

const today = '2027-01-01';
const sample = (f: Field) => f.kind === 'typed' ? understood(f, sampleFor(f, today))! : f.kind === 'many' ? [f.options[0].value as string] : f.kind === 'fact' ? 'Jordan Rivera' : 'options' in f ? f.options[0].value : null;
function fill(form: Form, given: Answers = {}): Answers {
  let answers: Answers = { ...given };
  for (let n = 0; n < 400; n++) {
    const [f] = left(form, answers);
    if (!f) return answers;
    answers = f.kind === 'list' ? ((answers[f.path] as number ?? 0) < f.min ? addItem(f, answers) : setAll(f, answers, true)) : { ...answers, [f.path]: sample(f) };
  }
  throw new Error('It never ends');
}
const send = (form: Form, given: Answers) => {
  const answers = fill(form, given);
  const sent = record(form, answers, today);
  return { sent: sent as Record<string, never>, wrong: problems(form, answers, today).map((p) => p.say), back: readRecord(form, sent, today) };
};

test('each business form is the same as JSON', () => {
  for (const [name, source] of Object.entries(BUSINESS)) assert.deepEqual(fromSchema(JSON.stringify(toSchema(readType(source)))), readType(source), name);
});

test('a quarter’s payroll taxes match the IRS’s own test return', () => {
  const form = readType(RETURNS.IRS_QUARTERLY);
  // Daffodil Accounting, ATS scenario 3 for 2026: 10,200 of wages and 1,200 of tax on unreported tips.
  const daffodil = { 'paid.wages': 10200, 'paid.withheld': 0, subject: true, 'subject.socialSecurityWages': 10200, 'subject.socialSecurityTips': 0, 'subject.medicareWages': 10200, 'subject.additionalWages': 0, adjustments: true, 'adjustments.unreportedTips': 1200, 'adjustments.fractions': 0, 'adjustments.sickPay': 0, 'adjustments.tipsAndInsurance': 0, deposited: 2760.6, 'deposits.how': 'Less than $2,500 this quarter or last quarter' };
  const { sent, wrong, back } = send(form, daffodil);
  const sums = sent.sums as Record<string, number>;
  assert.deepEqual([sums.socialSecurityAndMedicare, sums.before, sums.total, sums.balance, sums.overpayment], [1560.6, 2760.6, 2760.6, 0, 0]);
  assert.deepEqual(wrong, []);
  assert.ok(back);
  const monthly = { subject: true, adjustments: false, 'deposits.how': 'More, and I deposit every month' };
  assert.deepEqual(send(form, monthly).wrong, [], 'the samples add up: 2,400 and 15.3% of 30,000');
  assert.match(send(form, { ...monthly, 'months.third': 2000 }).wrong[0], /add up/);
  assert.equal(send(form, { ...monthly, 'months.third': 2000 }).back, null, 'the IRS’s side refuses it too');
  assert.equal((send(form, { ...monthly, subject: false }).sent.sums as Record<string, number>).total, 2400, 'no Social Security or Medicare tax');
  assert.match(send(form, { ...monthly, 'paid.withheld': 120000, 'deposits.how': 'Less than $2,500 this quarter or last quarter' }).wrong.join(), /100,000/);
});

test('federal unemployment tax matches the IRS’s own test return', () => {
  const form = readType(RETURNS.IRS_UNEMPLOYMENT);
  // Poppy Company, ATS scenario 2 for 2026: 250,000 taxable, all of it in a state with a 1.5% credit reduction.
  const poppy = { 'pay.total': 350000, 'pay.exempt': 100000, 'pay.over': 0, noStateTax: false, states: 1, 'states#all': true, 'states.0.state': 'California', 'states.0.wages': 250000, deposited: 5500, 'quarters.first': 500, 'quarters.second': 500, 'quarters.third': 500, 'quarters.fourth': 3750 };
  const { sent, wrong, back } = send(form, poppy);
  const sums = sent.sums as Record<string, number>;
  assert.deepEqual([sums.taxable, sums.before, sums.reduction, sums.total, sums.overpayment], [250000, 1500, 3750, 5250, 250]);
  assert.deepEqual(wrong, []);
  assert.ok(back);
  assert.match(send(form, { ...poppy, 'quarters.fourth': 3000 }).wrong[0], /add up/);
  const small = send(form, { noStateTax: false });
  assert.deepEqual([(small.sent.sums as Record<string, number>).total, small.wrong.length, 'quarters' in small.sent && !!small.sent.quarters], [168, 0, false], 'under $500, no quarters are asked');
  assert.equal((send(form, { ...poppy, noStateTax: true }).sent.sums as Record<string, number>).total, 15000, 'the whole 6%, and no credit reduction');
  assert.match(send(form, { ...poppy, 'states.0.wages': 260000 }).wrong.join(), /taxable wages/);
});

test('the truck tax matches the IRS’s tables', () => {
  const form = readType(RETURNS.IRS_HEAVY_VEHICLE);
  const tax = (firstUsed: string, weight: number, logging = false) => send(form, { firstUsed, trucks: 1, 'trucks#all': true, 'trucks.0.weight': weight, 'trucks.0.logging': logging, suspended: 0, 'suspended#all': true }).sent.tax as number;
  for (const [month, weight, plain, logging] of [
    ['July 2026', 55000, 100, 75], ['July 2026', 55001, 122, 91.5], ['July 2026', 75000, 540, 405], ['July 2026', 75001, 550, 412.5], ['July 2026', 80000, 550, 412.5],
    ['August 2026', 55000, 91.67, 68.75], ['September 2026', 55000, 83.33, 62.49], ['December 2026', 55000, 58.33, 43.74], ['June 2027', 55000, 8.33, 6.24],
    ['August 2026', 56000, 111.83, 83.87], ['November 2026', 56000, 81.33, 60.99], ['May 2027', 56000, 20.33, 15.24], ['June 2027', 56000, 10.17, 7.62],
  ] as const) assert.deepEqual([tax(month, weight), tax(month, weight, true)], [plain, logging], `${month}, ${weight}`);
  assert.equal(tax('August 2026', 75000), 495);
  assert.equal(tax('February 2027', 80000), 229.17);
  assert.match(send(form, { trucks: 0, 'trucks#all': true, suspended: 0, 'suspended#all': true }).wrong[0], /at least one truck/);
});

test('more time for a business and a nonprofit', () => {
  for (const source of [BUSINESS.IRS_BUSINESS_EXTENSION, BUSINESS.IRS_NONPROFIT_EXTENSION]) {
    const form = readType(source);
    for (const otherwise of [true, false]) {
      const { sent, wrong, back } = send(form, { otherwise });
      assert.deepEqual(wrong, []);
      assert.ok(back);
      assert.equal(!!sent.otherYear, otherwise);
      assert.equal(!!sent.calendarYear, !otherwise);
    }
    assert.match(send(form, { otherwise: true, 'otherYear.to': '2026-01-01' }).wrong[0], /after it begins/);
    assert.equal(form.sign ?? null, null, 'the IRS asks for no signature');
  }
  assert.equal(send(readType(BUSINESS.IRS_BUSINESS_EXTENSION), { estimate: 4000, paid: 3000 }).sent.balance, 1000);
});
