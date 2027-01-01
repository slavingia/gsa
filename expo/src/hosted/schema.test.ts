import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import Ajv from 'ajv';
import ts from 'typescript';

import { ANSWERS_KEY as IRS_KEY } from '../../irs/desk-keys';
import { unb64u } from '../notify/envelope';
import { IRS_IDENTITY_THEFT, IRS_PAYMENT_PLAN } from './published';
import { readRule, RuleProblem, workOut, type Named, type Worth } from './rules';
import { fromSchema, readForm, recordSchema, toSchema } from './schema';
import { EXAMPLES, published } from './schema.files';
import { openForm, sealForm } from './typed';
import { applying, left, problems, readRecord, readType, record, sampleFor, signers, TypeProblem, understood, WITH_IDENTITY, workedOut, addItem, setAll, type Answers, type Form } from './types';

const today = '2027-01-01';
const sum = (text: string, known: Record<string, Worth>) => {
  const kind = (v: Worth) => (typeof v === 'number' ? 'number' : typeof v === 'boolean' ? 'yesno' : Array.isArray(v) ? 'many' : /^\d{4}-/.test(`${v}`) ? 'date' : 'text');
  const look = (name: string): Named | null => (Object.hasOwn(known, name) ? { path: name, kind: name.startsWith('n') ? 'number' : /^b[12t]$/.test(name) ? 'yesno' : kind(known[name]), list: null, options: null } : null);
  return workOut(readRule(text, look).node, (path) => (path === '#today' ? today : known[path]));
};

test('a rule gives what TypeScript would, and an answer not given yet makes it unknown', () => {
  const known = { n1: 7, n2: 2, n0: 0, b1: true, b2: false, born: '1988-03-14', word: 'yes', many: ['a', 'b'] };
  // The ones with plain answers are worked out by JavaScript as well, and have to agree.
  for (const text of ['n1 + n2 * 3', '(n1 + n2) * 3', 'n1 - n2 - 1', '-n1 + 2', 'n1 > n2 && !b2', 'b1 || b2 && b2', '!b1 === b2', 'n1 >= 7 ? n1 : n2', 'b2 ? 1 : b1 ? 2 : 3', "word === 'yes' && n1 !== n2", '1 + 2 < 4', 'n1 / n2']) {
    assert.equal(sum(text, known), Function(...Object.keys(known), `return ${text}`)(...Object.values(known)), text);
  }
  assert.equal(sum('0.1 + 0.2 === 0.3', {}), true, 'cents add up');
  assert.equal(sum("years(born, today)", known), 38);
  assert.equal(sum("years(born, '2027-03-14')", known), 39);
  assert.equal(sum("days('2026-12-01', today)", known), 31);
  assert.equal(sum("includes(many, 'b') && !includes(many, 'c')", known), true);
  assert.deepEqual(['round(2.5)', 'round(-2.5)', 'floor(2.9)', 'ceil(2.1)', 'max(1, 3, 2)', 'min(4, 2)'].map((t) => sum(t, {})), [3, -3, 2, 3, 3, 2]);
  const open = { n1: undefined, b1: undefined, b2: false, bt: true };
  assert.deepEqual(['n1 + 1', 'b1 && bt', 'b1 && b2', 'b1 || bt', 'b1 || b2', '!b1'].map((t) => sum(t, open)), [undefined, undefined, false, true, undefined, undefined]);
  assert.deepEqual(['n1 + 1', 'n1 > 0', 'has(n1)', 'n1 / 0'].map((t) => sum(t, { n1: null })), [1, false, false, null]);
});

test('a rule that can’t be read is refused in words, and nothing in one is ever run', () => {
  const names: Record<string, Named> = { amount: { path: 'amount', kind: 'number', list: null, options: null }, state: { path: 'state', kind: 'text', list: null, options: ['Utah', 'Ohio'] }, pay: { path: 'jobs.pay', kind: 'number', list: 'jobs', options: null } };
  const look = (name: string): Named | null => (Object.hasOwn(names, name) ? names[name] : null);
  for (const [text, why] of [
    ['amount = 1', /isn’t part/], ['amount +', /stops too soon/], ['amuont + 1', /no “amuont”/], ["state === 'Uthah'", /isn’t one of the choices/], ["amount === 'x'", /can’t compare/],
    ["state > 'a'", /number or a date/], ['pay + 1', /is in a list/], ['sum(amount)', /inside a list/], ['amount && amount', /yes or no/], ['process.exit()', /There is no|no “process/], ['constructor', /no “constructor/],
    ['alert(1)', /There is no alert/], ['toString()', /There is no toString/], ['amount;', /isn’t part/], ['`x`', /isn’t part/], ['amount[0]', /isn’t part/], ['('.repeat(60), /too deep/], ['1+'.repeat(400) + '1', /too long/], ['amount > 1 ? 1', /Expected “:”/],
  ] as const) assert.throws(() => readRule(text, look), (e) => e instanceof RuleProblem && why.test(e.message), text);
});

/** Fills a form in with its own samples, and the answers given. */
function fill(form: Form, given: Answers = {}): Answers {
  let answers: Answers = { ...given };
  for (let n = 0; n < 300; n++) {
    // Then whatever part belongs to someone else.
    const [f] = [...left(form, answers), ...signers(form, answers, today).flatMap((who) => left(form, answers, who.who))];
    if (!f) return answers;
    if (f.kind === 'list') { answers = (answers[f.path] as number ?? 0) < f.min ? addItem(f, answers) : setAll(f, answers, true); continue; }
    const value = f.kind === 'typed' ? understood(f, sampleFor(f, today))! : f.kind === 'many' ? [f.options[0].value as string] : f.kind === 'document' ? { name: 'a.pdf', sha256: 'a'.repeat(64) }
      : f.kind === 'fact' ? (f.fact === 'SocialSecurityNumber' ? WITH_IDENTITY : f.fact.endsWith('Date') ? '2000-01-02' : 'Someone') : 'options' in f ? f.options[0].value : null;
    answers = { ...answers, [f.path]: value };
  }
  throw new Error('It never ends');
}

test('the payment plan does its own sums, and the agency does them again', async () => {
  const form = readType(IRS_PAYMENT_PLAN);
  const answers = fill(form, { joint: true, 'plan.monthly': null });
  const sent = record(form, answers, today) as Record<string, Record<string, unknown>>;
  assert.deepEqual(sent.owed, { onReturn: 8400, otherBalances: 1200, total: 9600, payment: 600, balance: 9000 });
  assert.deepEqual(sent.plan, { planned: 125, day: 15 }, '9,000 over 72 months');
  assert.equal((record(form, { ...answers, 'plan.monthly': 250 }, today).plan as { planned: number }).planned, 250);
  assert.deepEqual(readRecord(form, sent, today), workedOut(form, answers, today));
  const wrong = JSON.parse(JSON.stringify(sent));
  wrong.owed.balance = 1;
  assert.equal(readRecord(form, wrong, today), null, 'a changed sum');
  const less = JSON.parse(JSON.stringify(sent));
  delete less.owed.total;
  assert.equal(readRecord(form, less, today), null, 'a missing sum');
  const over = { ...answers, 'owed.payment': 99999 };
  assert.deepEqual(problems(form, over, today), [{ path: 'owed', say: 'The payment can’t be more than you owe.' }]);
  assert.equal(readRecord(form, record(form, over, today), today), null, 'a record that breaks a rule');

  // A joint return needs both of them, and the IRS won't open one that only one person signed.
  assert.deepEqual(signers(form, answers, today), [{ who: 'Spouse', name: 'Someone' }]);
  assert.deepEqual(signers(form, { ...answers, joint: false }, today), []);
  const now = Date.now();
  const open = async (also: { who: string; name: string; at: string }[]) => openForm('irs', IRS_PAYMENT_PLAN, form, await sealForm('irs', IRS_PAYMENT_PLAN, form, sent as never, [], now, also), unb64u(IRS_KEY));
  const spouse = { who: 'Spouse', name: 'Someone', at: new Date(now).toISOString() };
  assert.equal((await open([spouse])).signed.also.length, 1);
  for (const also of [[], [{ ...spouse, name: 'Somebody' }], [spouse, spouse]]) await assert.rejects(open(also), /has not/);
});

test('the affidavit can’t go with a no to everything', () => {
  const form = readType(IRS_IDENTITY_THEFT);
  const none = fill(form, { 'impact.returnFiled': false, 'impact.claimedAsDependent': false, 'impact.usedForWork': false });
  assert.match(problems(form, none, today)[0].say, /^Say yes to at least one/);
  assert.equal(readRecord(form, record(form, none, today), today), null);
  assert.deepEqual(problems(form, { ...none, 'impact.usedForWork': true }, today), []);
});

test('a question with a “when” comes and goes, and a list can be added up', () => {
  const form = readType(`type A = {
    /** @min 1 */ jobs: { pay: Dollars; /** @compute pay * 52 */ year: Dollars; /** @when pay > 1000 */ why: string }[];
    /** @compute sum(jobs.year) */ total: Dollars;
    /** @when any(jobs.big) || total >= 50000 */ proof: Document;
    /** @compute count(jobs) */ many: number;
  }`.replace('why: string', 'why: string; big: boolean'));
  const [jobs] = form.fields;
  let a: Answers = addItem(jobs, addItem(jobs, {}));
  a = { ...setAll(jobs, a, true), 'jobs.0.pay': 100, 'jobs.0.big': false, 'jobs.1.pay': 200.5, 'jobs.1.big': false };
  assert.deepEqual(record(form, a, today), { jobs: [{ pay: 100, year: 5200, big: false }, { pay: 200.5, year: 10426, big: false }], total: 15626, many: 2 });
  a = { ...a, 'jobs.1.pay': 2000 };
  assert.deepEqual(left(form, a).map((f) => f.path), ['jobs.1.why', 'proof']);
  const hidden = { jobs: [{ pay: 100, year: 5200, big: false, why: 'x' }], total: 5200, many: 1 };
  assert.equal(readRecord(form, hidden, today), null, 'an answer to a question that wasn’t asked');
  const { why: _, ...job } = hidden.jobs[0];
  assert.ok(readRecord(form, { ...hidden, jobs: [job] }, today));
  assert.deepEqual(applying(form.fields, { ...a, 'jobs.1.pay': undefined as never }).filter((f) => f.path === 'proof'), [], 'not asked while it isn’t known');
});

test('a form that goes in a circle, or could grow without end, is refused', () => {
  const says = (source: string, words: RegExp) => assert.throws(() => readType(source), (e) => e instanceof TypeProblem && words.test(e.message), source);
  says('type A = { /** @compute b + 1 */ a: number; /** @compute a + 1 */ b: number }', /depends on itself/);
  says('type A = { /** @when a */ a: boolean }', /depends on itself/);
  says('type A = { /** @when b */ a: false | { b: boolean } }', /no “b”/);
  says('type A = { /** @when constructor */ a: number }', /no “constructor/);
  says('type A = { a: number; /** @compute a > 1 */ b: number }', /wrong kind/);
  says('type A = { a: number; /** @compute 1 */ b: Document }', /can be worked out/);
  says('type A = { a: number; /** @rule a > 1 */ b: number }', /a colon/);
  says('/** @finish wax */ type A = { a: number }', /@finish is one of/);
  says('/** @signer Spouse */ type A = { a: number }', /@signer is who/);
  says('type A = { a: { b: { c: { d: number; e: number }[] }[] }[] }', /too long/);
});

test('types and the schema’s JSON are the same form, both ways', () => {
  for (const [name, source] of Object.entries(EXAMPLES)) {
    const form = readType(source);
    const text = JSON.stringify(toSchema(form));
    assert.deepEqual(JSON.parse(JSON.stringify(fromSchema(text))), JSON.parse(JSON.stringify(form)), name);
    assert.equal(JSON.stringify(toSchema(readForm(text))), text, name);
  }
});

test('the published schema takes each example, the record schema takes its record, and both refuse the rest', () => {
  const files = published();
  const ajv = new Ajv({ allErrors: false });
  const fits = ajv.compile(JSON.parse(files['form.v1.json']));
  for (const [name, source] of Object.entries(EXAMPLES)) {
    const form = readType(source);
    const json = JSON.parse(files[`examples/${name}.json`]);
    assert.ok(fits(json), `${name}: ${ajv.errorsText(fits.errors)}`);
    const check = new Ajv().compile(recordSchema(form));
    // Each answer to each choice, so every branch is tried.
    const choices = applying(form.fields, fill(form)).flatMap((f) => ('options' in f && f.kind !== 'many' ? f.options.map((o) => ({ [f.path]: o.value })) : []));
    for (const given of [{}, ...choices]) {
      const made = JSON.parse(JSON.stringify(record(form, fill(form, given), today)));
      assert.ok(check(made), `${name} ${JSON.stringify(given)}: ${new Ajv().errorsText(check.errors)}`);
      assert.ok(!check({ ...made, extra: 1 }), name);
    }
  }
  const good = { $schema: JSON.parse(files['form.v1.json']).$id, name: 'A', fields: [{ name: 'a', type: 'yesno' }] };
  assert.ok(fits(good) && fromSchema(JSON.stringify(good)));
  for (const bad of [
    null, [], {}, { ...good, $schema: 'x' }, { ...good, more: 1 }, { ...good, fields: [] }, { ...good, name: ' ' }, { ...good, finish: 'wax' }, { ...good, signers: [{ who: 'x' }] }, { ...good, rules: [{ check: 'a' }] },
    ...[{ name: 'a' }, { name: 'a', type: 'wat' }, { name: '1a', type: 'text' }, { name: 'a', type: 'text', options: ['x'] }, { name: 'a', type: 'choice' }, { name: 'a', type: 'choice', options: ['x', 'x'] }, { name: 'a', type: 'choice', options: ['x', { value: 'y' }] }, { name: 'a', type: 'fact', fact: 'Nope' }, { name: 'a', type: 'text', min: 'x' }, { name: 'a', type: 'text', optional: false }, { name: 'a', type: 'list', fields: [{ name: 'b', type: 'text' }], max: 999 }].map((f) => ({ ...good, fields: [f] })),
  ]) {
    assert.ok(!fits(bad), `the schema: ${JSON.stringify(bad)}`);
    assert.throws(() => fromSchema(JSON.stringify(bad)), TypeProblem, JSON.stringify(bad));
  }
  // What a JSON Schema can't say, the reader still holds.
  for (const f of [{ name: 'ssn', type: 'text' }, { name: 'password', type: 'text' }, { name: '__proto__', type: 'text' }, { name: 'constructor', type: 'text' }, { name: 'a', type: 'list', fields: [{ name: 'b', type: 'fact', fact: 'FullName' }] }, { name: 'a', type: 'fact', fact: 'ChildName' }, { name: 'a', type: 'text', when: 'b' }]) {
    assert.throws(() => fromSchema(JSON.stringify({ ...good, fields: [f] })), TypeProblem, JSON.stringify(f));
  }
});

test('the files in schema/ are what the code would write, and the types in them are good TypeScript', () => {
  const at = new URL('../../../schema/', import.meta.url);
  const files = published();
  for (const [name, text] of Object.entries(files)) assert.equal(readFileSync(new URL(name, at), 'utf8'), text, `${name}: run npm run schema`);
  assert.deepEqual(readdirSync(new URL('examples/', at)).sort(), Object.keys(files).flatMap((f) => (f.startsWith('examples/') ? [f.slice(9)] : [])).sort());
  const host = ts.createCompilerHost({});
  const base = host.getSourceFile;
  host.getSourceFile = (name, version) => (Object.hasOwn(files, name) ? ts.createSourceFile(name, files[name], version) : base(name, version));
  for (const name of Object.keys(files).filter((f) => f.startsWith('examples/') && f.endsWith('.ts'))) {
    const problems = ts.getPreEmitDiagnostics(ts.createProgram(['form.d.ts', name], { noEmit: true, strict: true, types: [], lib: ['lib.es2022.d.ts'] }, host));
    assert.deepEqual(problems.map((d) => ts.flattenDiagnosticMessageText(d.messageText, ' ')), [], name);
  }
});
