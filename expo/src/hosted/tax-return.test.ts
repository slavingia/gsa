import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

import { addEngine, makeEngine, type Library } from './graph';
import { IRS_BUSINESS_EXTENSION } from './business';
import { IRS_83B, IRS_EXTENSION } from './common';
import * as RETURNS from './returns';
import { readForm, toSchema } from './schema';
import { IRS_RETURN } from './tax-return';
import { addItem, left, problems, readRecord, readType, record, sampleFor, setAll, understood, WITH_IDENTITY, workedOut, type Answers, type Form } from './types';

const today = '2027-01-01';
const where = join(__dirname, '../../phone/fact-graph');

test('with the flag off, every tax return is refused, and a request for more time is not', () => {
  assert.throws(() => readType(IRS_RETURN), /Tax returns are turned off/);
  // Nor is one of the others, as types or as JSON, whoever pastes it.
  for (const source of Object.values(RETURNS)) for (const text of [source, JSON.stringify(toSchema(readType(source)))]) assert.throws(() => readForm(text), /Tax returns are turned off/);
  for (const source of [IRS_EXTENSION, IRS_BUSINESS_EXTENSION, IRS_83B]) assert.ok(readForm(source));
});

let form: Form;
test('with it, the form is read, and is not in the published schema', async () => {
  const library = (await import(pathToFileURL(join(where, 'engine.mjs')).href)) as Library;
  addEngine('irs-2026', makeEngine(library, readFileSync(join(where, 'tax-2026.xml'), 'utf8')));
  form = readType(IRS_RETURN);
  assert.equal(form.finish, 'ink');
  assert.throws(() => toSchema(form), /not in the published schema/);
});

/** Answers what is left: nothing in a list, no to a yes or no, zero for money, and the first choice. */
function fill(of: Form, given: Answers): Answers {
  let answers: Answers = { ...given };
  for (let n = 0; n < 300; n++) {
    const [f] = left(of, answers);
    if (!f) return answers;
    answers = f.kind === 'list' ? ((answers[f.path] as number ?? 0) < f.min ? addItem(f, answers) : setAll(f, answers, true))
      : { ...answers, [f.path]: f.kind === 'yesno' ? false : f.kind === 'one' ? f.options[0].value : f.kind === 'typed' ? (f.is === 'dollars' ? 0 : understood(f, sampleFor(f, today))!) : f.kind === 'fact' ? (f.fact === 'SocialSecurityNumber' ? WITH_IDENTITY : f.fact.endsWith('Date') ? '1988-03-14' : 'Someone') : null };
  }
  throw new Error('It never ends');
}
const one = (list: string, item: Record<string, string | number | boolean>, i = 0): Answers => ({ [list]: i + 1, [`${list}#all`]: true, ...Object.fromEntries(Object.entries(item).map(([k, v]) => [`${list}.${i}.${k}`, v])) });
const figures = (given: Answers) => {
  const answers = fill(form, given);
  assert.deepEqual(problems(form, answers, today), []);
  const sent = record(form, answers, today) as { result: Record<string, number> };
  assert.ok(readRecord(form, sent, today), 'the agency’s side works out the same figures');
  return sent.result;
};

test('a simple return comes out the same as the one written by hand', () => {
  const simple = readType(RETURNS.IRS_1040);
  for (const status of ['Single', 'Married filing jointly', 'Head of household']) for (const wages of [14000, 31000, 74820, 128000, 260000, 640000]) for (const kids of [[], ['2015-05-01', '2012-02-02']]) {
    const family: Answers = { dependents: kids.length, 'dependents#all': true };
    kids.forEach((born, i) => { family[`dependents.${i}.born`] = born; family[`dependents.${i}.home`] = true; });
    const job = one('jobs', { wages, withheld: 5000 });
    const mine = (record(simple, fill(simple, { ...family, ...job, interest: 140, 'you.born': '1988-03-14', 'filing.status': status, 'filing.spouseBorn': '1989-02-09' }), today) as { sums: Record<string, number> }).sums;
    const theirs = figures({ ...family, ...job, other: true, 'other.interest': 140, 'you.born': '1988-03-14', 'filing.status': status, 'filing.spouseBorn': '1989-02-09' });
    const say = `${status}, ${wages}, ${kids.length} children`;
    assert.deepEqual([theirs.deduction, theirs.taxable], [mine.deduction, mine.taxable], say);
    // What the one by hand leaves out, and says so: two taxes on people paid more than this, and the earned income credit.
    const over = status === 'Married filing jointly' ? 250000 : 200000;
    const extra = Math.round(0.009 * Math.max(0, wages - over) + 0.038 * Math.min(140, Math.max(0, wages + 140 - over)));
    assert.ok(Math.abs(theirs.tax - mine.total - extra) <= 1, `${say}: ${theirs.tax} and ${mine.total}`);
    assert.equal(theirs.payments - theirs.eitc, mine.withheld + mine.additional, say);
  }
});

test('the rules reach what the one by hand can’t', () => {
  const me: Answers = { 'you.born': '1959-06-01', 'filing.status': 'Single' };
  // 40,000 less 16,100, 2,050 for age, 6,000 for the senior deduction, 5,000 in tips and the extra third of 3,000.
  const waiter = figures({ ...me, ...one('jobs', { wages: 40000, tips: 5000, overtime: 3000, withheld: 2000 }) });
  assert.deepEqual([waiter.taxable, waiter.tax, waiter.refund], [9850, 988, 1012]);
  // 15,300 x 92.35% x 15.3% is 2,162, and half of it comes off income.
  const own = figures({ 'you.born': '1988-03-14', 'filing.status': 'Single', ...one('business', { gross: 18400, costs: 3100 }) });
  assert.deepEqual([own.income, own.agi, own.tax + own.refund - own.payments], [15300, 14219, own.owed]);
  assert.equal(own.tax, 2162);
  // Half of 12,000 and the 20,000 is 1,000 over 25,000, so half of that 1,000 is taxed. Gains this low are taxed at 0%.
  const retired = figures({ ...me, ...one('benefits', { month: 1000 }), other: true, 'other.longGain': 20000, withheld: 1200 });
  assert.deepEqual([retired.income, retired.tax, retired.refund], [20500, 0, 1200]);
  // Qualified dividends are part of the ordinary ones, and are counted once.
  assert.equal(figures({ ...me, other: true, 'other.dividends': 900, 'other.qualified': 400 }).income, 900);
  // A child who lives somewhere else brings 500, not 2,200.
  const kid = (home: boolean) => figures({ 'you.born': '1988-03-14', 'filing.status': 'Single', ...one('jobs', { wages: 90000 }), ...one('dependents', { born: '2015-05-01', home }) }).tax;
  assert.equal(kid(false) - kid(true), 1700);
});

test('figures wait for the answers, and what the rules don’t take is said', () => {
  const part = workedOut(form, { 'filing.status': 'Single', 'you.born': '1988-03-14' }, today);
  assert.equal(part['result.tax'], undefined, 'nothing is worked out from half a return');
  const small = (tell: string, compute = `fact('/agi')`) => `/** A form\n * @facts irs-2026 */\ntype A = {\n  /** What is it?\n   *  @fact ${tell} */\n  a: string;\n  /** @compute ${compute} */\n  b: number;\n};`;
  const odd = (tell: string, a: string) => problems(readType(small(tell)), { a }, today)[0]?.say;
  assert.match(odd('/cdccQualifyingPersons', '-1'), /don’t take this answer: A\./);
  assert.match(odd('/noSuchThing', '1'), /don’t take this answer/);
  assert.match(odd('/filingStatus', 'Somehow'), /don’t take this answer/);
  assert.match(problems(readType(small('/educatorExpenses', `fact('/noSuchFigure')`)), { a: '5' }, today)[0]?.say, /have no figure/);
  assert.throws(() => readType(small('/agi: b')), /depends on a figure from it/);
  assert.throws(() => readType(small('agi')), /where the Fact Graph keeps it/);
  assert.throws(() => readType(small('/jobs/#/income')), /only something in a list/);
  assert.throws(() => readType(small('/agi').replace('irs-2026', 'irs-1913')), /doesn’t have the rules/);
  assert.throws(() => readType(small('/agi').replace(' * @facts irs-2026', ' *')), /needs @facts/);
  assert.throws(() => readType(small('/agi', `fact('agi')`)), /needs the name of a figure/);
});
