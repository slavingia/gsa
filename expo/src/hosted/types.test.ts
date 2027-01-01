import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

import { ANSWERS_KEY as UTAH_KEY } from '../../utah/desk-keys';
import { ANSWERS_KEY } from '../../va/desk-keys';
import { ANSWERS_KEY as IRS_KEY } from '../../irs/desk-keys';
import { b64u, unb64u } from '../notify/envelope';
import { QUESTIONS } from './form';
import { IRS_IDENTITY_THEFT, UTAH_WEEKLY, VA_HEALTH, VA_INTENT } from './published';
import { hex, openForm, sealForm, type Attached } from './typed';
import { addItem, applying, asTyped, bare, dropItem, fillIn, fits, left, outline, plain, readRecord, readType, record, setAll, shown, TYPED, TypeProblem, understood, WITH_IDENTITY, type Answers, type Field, type Form, type Known } from './types';

const known = { FullName: 'Jordan Rivera', BirthDate: '1988-03-14', MailingAddress: '1 Sample St', SocialSecurityNumber: WITH_IDENTITY };
const va = readType(VA_INTENT);
const done = (): Answers => ({ ...fillIn(va, known), filedBefore: true, benefits: ['Pension'], electronicMail: false });

test('a type becomes a form: facts are filled in, and only the rest is asked', () => {
  assert.equal(va.name, 'Intent to File a Claim');
  assert.equal(va.omb, '2900-0826');
  assert.match(va.sign!, /^By filing this form, .* within one year\.$/);
  const answers = fillIn(va, known);
  assert.deepEqual(left(va, answers).map((f) => f.ask), ['Have you ever filed a VA claim?', 'Which benefits do you intend to file for?', 'Do you agree to get electronic mail from VA about your claim?']);
  assert.equal(shown(va.fields[1], answers.dateOfBirth), 'March 14, 1988');
  assert.deepEqual(record(va, done()), { veteranName: 'Jordan Rivera', dateOfBirth: '1988-03-14', socialSecurityNumber: WITH_IDENTITY, mailingAddress: '1 Sample St', filedBefore: true, benefits: ['Pension'], electronicMail: false });
});

test('with every comment taken out it is still a form, with plainer questions and no words to sign', () => {
  const form = readType(bare(VA_INTENT));
  assert.deepEqual(form.fields.map((f) => [f.path, f.kind]), va.fields.map((f) => [f.path, f.kind]));
  assert.deepEqual([form.name, form.sign, form.omb], ['Intent to file', null, null]);
  assert.equal(form.fields[4].ask, 'Filed before?');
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
  says('type A = {\n  ssn: string;\n}', 2, /doesn’t ask people to type “ssn”/);
  for (const name of ['social_security_number', 'password', 'bankAccountNumber', 'cardPin']) says(`type A = { ${name}: string }`, 1, /doesn’t ask/);
  says('type A = {\n  id: DriversLicense;\n}', 2, /doesn’t know the type DriversLicense/);
  says('type A = {\n  /** @rulez x */\n  id: boolean;\n}', 3, /doesn’t know @rulez/);
  says('type A = { people: { n: SocialSecurityNumber }[] }', 1, /is the person filling this in/);
  says('type A = {\n  a: boolean;\n  a: boolean;\n}', 3, /twice/);
  says('type A = {\n  a: boolean;', 2, /stops before/);
  says('type A = { __proto__: boolean }', 1, /can’t be a field/);
  says('type A = { constructor: boolean }', 1, /can’t be a field/);
  says('type A = { a: toString }', 1, /doesn’t know/);
  says('type A = {}', 1, /nothing to ask/);
  says('type A = { a: boolean } hello', 1, /another type/);
  says('type A = { a: B } type B = { b: B }', 1, /too deep/);
  says('type A = { a: boolean } type B = { b: Nope }', 1, /doesn’t know the type Nope/);
  says('type A = { a: boolean } type A = { b: boolean }', 1, /already a type/);
  says('type A = { people: { name: FullName }[] }', 1, /use PersonName/);
  says('type A = { a: { k: \'x\' } | { j: \'y\' } }', 1, /same field with its own choice/);
  says('type A = { a: { k: \'x\' } | { k: \'x\' } }', 1, /twice/);
  says('type A = { a: boolean[] }', 1, /list of these/);
  says('type A = { a: 1 }', 1, /isn’t part/);
  says(`type A = ${'{ a: '.repeat(12)}boolean${' }'.repeat(12)}`, 1, /too deep/);
  says('', 1, /Expected/);
  says('x'.repeat(130000), 1, /too long/);
});

/** Answers a whole form the way a person with the samples would, one question at a time. */
function complete(form: Form, known: Known, pick: (f: Field) => unknown = () => undefined) {
  let answers = fillIn(form, known);
  for (let turn = 0; turn < 200; turn++) {
    const [next] = left(form, answers);
    if (!next) return answers;
    const chosen = pick(next);
    if (next.kind === 'list') answers = chosen ? addItem(next, answers) : setAll(next, answers, true);
    else {
      const value = chosen ?? (next.kind === 'typed' ? understood(next, next.sample) : next.kind === 'many' ? [next.options[0].value] : next.kind === 'document' ? { name: 'dd214.pdf', sha256: 'a'.repeat(64) } : next.kind === 'fact' ? (next.fact === 'SocialSecurityNumber' ? WITH_IDENTITY : next.fact.endsWith('Date') ? '2000-01-02' : 'Someone') : 'options' in next ? next.options[0].value : null);
      answers = { ...answers, [next.path]: value as Answers[string] };
      assert.ok(fits(next, answers[next.path]), `${next.path}: ${JSON.stringify(value)}`);
    }
  }
  throw new Error('It never ends');
}
const family: Known = { ...known, SpouseName: 'Alex Rivera', MarriageDate: '2014-06-14', ServiceBranch: 'Navy', DischargeType: 'Honorable', children: [{ ChildName: 'Sam Rivera', ChildBirthDate: '2017-08-30' }, { ChildName: 'Mia Rivera', ChildBirthDate: '2025-05-14' }] };

test('a six-page form works: sections, branches, people who repeat, dates, money and a document', () => {
  const form = readType(VA_HEALTH);
  for (const known of [family, {}]) {
    const answers = complete(form, known);
    const sent = JSON.parse(JSON.stringify(record(form, answers)));
    const back = readRecord(form, sent)!;
    assert.deepEqual(record(form, back), sent);
  }
  const sent = record(form, complete(form, family)) as Record<string, Record<string, unknown>>;
  assert.deepEqual(sent.marital, { status: 'Married', spouse: 'Alex Rivera', marriedOn: '2014-06-14', spouseBorn: '1989-02-09' });
  assert.deepEqual(sent.children, [{ name: 'Sam Rivera', born: '2017-08-30', relationship: 'Son', disabled: true }, { name: 'Mia Rivera', born: '2025-05-14', relationship: 'Son', disabled: true }]);
  assert.deepEqual(sent.service.exposed, { hazards: ['Air pollutants'], from: '2010-06', to: '2010-06' });
  assert.ok(readType(bare(VA_HEALTH)).fields.length === form.fields.length);
  const single = complete(form, family, (f) => (f.path === 'marital.status' ? 'Divorced' : f.path === 'work.status' ? 'Not employed' : f.path === 'finances' ? false : undefined));
  const alone = record(form, single);
  assert.deepEqual([alone.marital, alone.work, alone.finances], [{ status: 'Divorced' }, { status: 'Not employed' }, false]);
  assert.equal(readRecord(form, { ...JSON.parse(JSON.stringify(alone)), marital: { status: 'Divorced', spouse: 'Alex Rivera' } }), null, 'a spouse on a divorced answer');
});

test('the IRS affidavit works for every answer to who it is for, and only the IRS opens it', async () => {
  const form = readType(IRS_IDENTITY_THEFT);
  const [who] = form.fields[0].kind === 'group' ? form.fields[0].then : form.fields;
  assert.ok(who.kind === 'one' && who.options.length === 4);
  for (const o of who.options) for (const turn of [0, 1, 2, 3]) {
    const answers = complete(form, known, (f) => (f.path === who.path ? o.value : f.kind === 'one' && f.path.endsWith('.reason') ? f.options[turn].value : undefined));
    const sent = JSON.parse(JSON.stringify(record(form, answers)));
    assert.deepEqual(record(form, readRecord(form, sent)!), sent);
  }
  const mine = record(form, complete(form, known));
  assert.deepEqual(mine.situation, { who: 'Myself' });
  assert.equal(readRecord(form, { ...JSON.parse(JSON.stringify(mine)), situation: { who: 'Myself', victim: 'Someone' } }), null);
  const parcel = await sealForm('irs', IRS_IDENTITY_THEFT, form, mine, []);
  assert.deepEqual((await openForm('irs', IRS_IDENTITY_THEFT, form, parcel, unb64u(IRS_KEY))).record, mine);
  await assert.rejects(openForm('va', IRS_IDENTITY_THEFT, form, parcel, unb64u(ANSWERS_KEY)));
  assert.equal(readType(bare(IRS_IDENTITY_THEFT)).fields.length, form.fields.length);
});

test('a list grows, loses one in the middle and waits to hear that is all', () => {
  const form = readType('type A = { /** @max 3 */ jobs: { employer: string; left?: Date }[]; tags: string[] }');
  const [jobs, tags] = form.fields;
  let answers: Answers = {};
  for (const name of ['One', 'Two', 'Three']) {
    answers = addItem(jobs, answers);
    answers[`jobs.${(answers.jobs as number) - 1}.employer`] = name;
    answers[`jobs.${(answers.jobs as number) - 1}.left`] = null;
  }
  answers = dropItem(jobs, answers, 1);
  assert.deepEqual([answers.jobs, answers['jobs.0.employer'], answers['jobs.1.employer'], answers['jobs.2.employer']], [2, 'One', 'Three', undefined]);
  assert.deepEqual(outline(form.fields, answers).flatMap((e) => (e.at === 'section' ? [e.title] : [])), ['Job 1', 'Job 2']);
  assert.deepEqual(left(form, answers).map((f) => f.path), ['jobs', 'tags']);
  answers = setAll(jobs, answers, true);
  answers = setAll(tags, { ...addItem(tags, answers), 'tags.0.value': 'red' }, true);
  assert.deepEqual(record(form, answers), { jobs: [{ employer: 'One' }, { employer: 'Three' }], tags: ['red'] });
  assert.deepEqual(record(form, readRecord(form, record(form, answers))!), record(form, answers));
  assert.equal(readRecord(form, { jobs: Array(4).fill({ employer: 'x' }), tags: [] }), null, 'more than the type allows');
});

test('what someone types is kept only once it is what the type asks for', () => {
  const form = readType(`type A = { ${Object.keys(TYPED).map((t, i) => `f${i}: ${t}`).join('; ')} }`);
  for (const f of form.fields) {
    if (f.kind !== 'typed') throw new Error(f.path);
    const value = understood(f, f.sample);
    assert.ok(value !== undefined, `${f.is}: its own sample`);
    assert.equal(understood(f, asTyped(f, value)), value, `${f.is}: there and back`);
    assert.equal(understood(f, '  '), undefined);
  }
  const of = (type: string, tags = '') => readType(`type A = { /** ${tags} */ a: ${type} }`).fields[0];
  assert.equal(understood(of('Dollars'), '$41,000.50'), 41000.5);
  assert.equal(shown(of('Dollars'), 41000.5), '$41,000.50');
  assert.equal(shown(of('Year'), 2024), '2024');
  for (const [type, text] of [['Year', '2024.5'], ['Year', '24'], ['Date', '02/30/2026'], ['Date', '2026'], ['Month', '13/2020'], ['Dollars', '-5'], ['Dollars', '1.005'], ['Dollars', '4,2'], ['number', 'two'], ['Email', 'jordan'], ['Phone', '12']]) assert.equal(understood(of(type), text), undefined, `${type} ${text}`);
  assert.equal(understood(of('number', '@max 5'), '6'), undefined);
});

test('only the agency opens it, and only for the type it published', async () => {
  const parcel = await sealForm('va', VA_INTENT, va, record(va, done()), []);
  assert.doesNotMatch(JSON.stringify(parcel), /Jordan|Pension/);
  const got = await openForm('va', VA_INTENT, va, parcel, unb64u(ANSWERS_KEY));
  assert.deepEqual(got.answers, done());
  assert.equal(got.signed.words, va.sign);
  await assert.rejects(openForm('utah', VA_INTENT, va, parcel, unb64u(UTAH_KEY)), 'another agency');
  await assert.rejects(openForm('va', VA_INTENT, va, { ...parcel, id: 'another' }, unb64u(ANSWERS_KEY)), 'changed on the way');
  const other = VA_INTENT.replace('electronicMail', 'electronicPost');
  await assert.rejects(openForm('va', other, readType(other), parcel, unb64u(ANSWERS_KEY)), /another version/);
});

test('a document goes sealed with the form, and has to be the one the record names', async () => {
  const source = 'type A = { paper: Document; more?: Document }';
  const form = readType(source);
  const bytes = new TextEncoder().encode('a discharge paper');
  const sent = record(form, { paper: { name: 'dd214.pdf', sha256: hex(bytes) }, more: null });
  const seal = (documents: Attached[]) => sealForm('va', source, form, sent, documents);
  const open = async (documents: Attached[]) => openForm('va', source, form, await seal(documents), unb64u(ANSWERS_KEY));
  const good = { path: 'paper', type: 'application/pdf', data: b64u(bytes) };
  assert.equal((await open([good])).documents.length, 1);
  for (const bad of [[], [{ ...good, path: 'more' }], [good, good], [{ ...good, data: b64u(new Uint8Array(3)) }]]) await assert.rejects(open(bad), /missing or was changed/);
});

test('the VA’s and the IRS stand-in’s private keys are not in America’s code or its built files', () => {
  const root = new URL('../../', import.meta.url);
  for (const [folder, ends] of [['src/', /\.tsx?$/], ['america/', /\.tsx?$/], ['../prototype/america/', /\.js$/]] as const) {
    const at = new URL(folder, root);
    for (const f of readdirSync(at, { recursive: true, encoding: 'utf8' }).filter((n) => ends.test(n) && !n.includes('node_modules') && !n.endsWith('.test.ts'))) for (const key of [ANSWERS_KEY, IRS_KEY]) assert.ok(!readFileSync(new URL(f, at), 'utf8').includes(key), f);
  }
});
