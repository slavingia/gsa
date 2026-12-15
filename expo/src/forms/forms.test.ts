import assert from 'node:assert/strict';
import { test } from 'node:test';

import address from './published/address-change.json';
import permit from './published/backcountry-permit.json';
import card from './published/replacement-card.json';
import { ATTRIBUTES, check, matches, problems, say, shiftDate, trimmed, visibleKeys, type Form } from './schema.mjs';
import { acknowledged, canonical, makeAgency, makeHolder, prepare, receive, Refused, schemaDigest, seal, usable } from './submission.mjs';

const today = '2026-12-15';
const forms = [permit, card, address] as unknown as Form[];
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const broken = (change: (form: any) => void, from: unknown = permit) => {
  const form = copy(from) as any;
  change(form);
  return check(form, { today });
};
const has = (found: string[], words: RegExp) => assert.ok(found.some((line) => words.test(line)), `expected ${words} in ${JSON.stringify(found)}`);

const trip = { area: 'cinder-fork', arrive: '2027-01-09', nights: 2, people: 3, animals: false, name: 'Jordan Rivera', storage: 'canister' };
const proved = { name: 'proved:name' };

test('the three published forms pass the check', () => {
  for (const form of forms) assert.deepEqual(check(form, { today }), [], form.id);
});

test('a form whose control number has expired is refused', () => {
  has(check(permit, { today: '2030-01-01' }), /not currently valid/);
});

test('a form must carry the notice, another way and help for every step', () => {
  has(broken((f) => delete f.notice.omb), /OMB control number/);
  has(broken((f) => (f.notice.omb = '12-34')), /OMB control number/);
  has(broken((f) => delete f.notice.purpose), /notice.purpose/);
  has(broken((f) => delete f.notice.authority), /notice.authority/);
  has(broken((f) => (f.otherWays = [])), /without the app/);
  has(broken((f) => delete f.pages[0].help), /page 1 help/);
  assert.deepEqual(broken((f) => delete f.notice.authority, address), []);
});

test('a form cannot ask anyone to type a secret', () => {
  for (const label of ['Social Security number', 'Your password', 'Bank account number', 'SSN']) {
    has(broken((f) => (f.pages[3].elements[2].label = label)), /type a secret/);
  }
  has(broken((f) => delete f.data.properties.note.maxLength), /maxLength/);
});

test('a form can only fill from attributes Login.gov proves', () => {
  has(broken((f) => (f.pages[2].elements[0].fill.attribute = 'bank.balance')), /does not prove/);
  has(broken((f) => delete f.pages[2].elements[0].why), /name why/);
  assert.ok(Object.keys(ATTRIBUTES).length >= 7);
});

test('the pages and the data must agree', () => {
  has(broken((f) => (f.data.properties.extra = { type: 'string' })), /on no page/);
  has(broken((f) => (f.pages[0].elements[0].scope = '#/properties/nowhere')), /not a property/);
  has(broken((f) => f.pages[1].elements.push(copy(f.pages[0].elements[2]))), /asked twice/);
  has(broken((f) => delete f.pages[0].elements[0].options['juniper-draw']), /one option label/);
  has(broken((f) => (f.pages[0].elements[2].control = 'yesno')), /cannot hold/);
  has(broken((f) => (f.data.properties.nights.if = {})), /does not read/);
  has(broken((f) => (f.pages[0].rule = { effect: 'SHOW', condition: { scope: '#/properties/animals', schema: { const: true } } })), /asked later/);
  has(broken((f) => (f.pages[1].elements[2].rule.effect = 'DISABLE')), /SHOW or HIDE/);
  has(broken((f) => f.pages[0].elements.push({}, {})), /more than four/);
});

test('answers go to the agency’s own domain over https', () => {
  has(broken((f) => (f.submit.url = 'https://nps.gov.example.com/forms')), /own domain/);
  has(broken((f) => (f.submit.url = 'http://permits.nps.gov/forms')), /own domain/);
  has(broken((f) => (f.agency.domain = 'parks.example.com')), /\.gov or \.mil/);
});

test('every listed language has every string', () => {
  has(broken((f) => delete f.pages[0].title.es, address), /page 1 title has no es text/);
  has(broken((f) => (f.title = 'Change of address'), address), /one language/);
  assert.equal(say(address.title, 'es'), 'Cambio de domicilio');
  assert.equal(say(address.title, 'fr'), 'Change of address');
});

test('the small part of JSON Schema the format reads', () => {
  assert.ok(matches({ type: 'integer', minimum: 1, maximum: 7 }, 7));
  assert.ok(!matches({ type: 'integer', minimum: 1, maximum: 7 }, 8));
  assert.ok(!matches({ type: 'integer' }, 1.5));
  assert.ok(matches({ type: 'string', format: 'date' }, '2028-02-29'));
  assert.ok(!matches({ type: 'string', format: 'date' }, '2027-02-29'));
  assert.ok(!matches({ type: 'string', maxLength: 3 }, 'four'));
  assert.ok(matches({ type: 'array', items: { enum: ['a', 'b'] }, uniqueItems: true }, ['a', 'b']));
  assert.ok(!matches({ type: 'array', items: { enum: ['a', 'b'] }, uniqueItems: true }, ['a', 'a']));
  assert.ok(!matches({ const: true }, 'true'));
  assert.equal(shiftDate('2026-12-31', 1), '2027-01-01');
});

test('a question behind a rule is asked only when its condition holds', () => {
  const form = forms[0];
  assert.ok(!visibleKeys(form, {}).includes('head'));
  assert.ok(!visibleKeys(form, { animals: false }).includes('head'));
  assert.ok(visibleKeys(form, { animals: true }).includes('head'));
  assert.deepEqual(trimmed(form, { ...trip, head: 3, note: '' }), trip);
  assert.deepEqual(problems(form, trip, proved), {});
  assert.deepEqual(problems(form, { ...trip, head: 3 }, proved), { head: 'unasked' });
});

test('answers are checked against the data schema', () => {
  const form = forms[0];
  assert.deepEqual(problems(form, {}, {}), { area: 'missing', arrive: 'missing', nights: 'missing', people: 'missing', animals: 'missing', name: 'missing', storage: 'missing' });
  assert.deepEqual(problems(form, { ...trip, nights: 9, area: 'elsewhere' }, proved), { area: 'invalid', nights: 'invalid' });
  assert.deepEqual(problems(form, trip, {}), { name: 'unproved' });
  assert.deepEqual(problems(form, trip, { name: 'proved:birth_date' }), { name: 'unproved' });
});

async function published() {
  const agency = await makeAgency();
  const form = { ...forms[0], submit: { ...forms[0].submit, key: agency.key, receipt: agency.receipt } } as Form;
  return { agency, form, holder: await makeHolder() };
}

test('a submission is sealed to the agency, opens there and comes back with a receipt the phone can check', async () => {
  const { agency, form, holder } = await published();
  assert.deepEqual(usable(form, today), []);
  has(usable(forms[0], today), /public keys/);
  const signed = await prepare({ form, answers: { ...trip, head: 4 }, origins: proved, holder, subject: 'pairwise-1' });
  assert.deepEqual(signed.statement.answers, trip);
  assert.equal(signed.statement.origins.name, 'proved:name');
  assert.equal(signed.statement.origins.area, 'answered');
  const envelope = await seal(form, signed);
  assert.ok(!JSON.stringify(envelope).includes('Jordan'));
  assert.ok(!JSON.stringify(envelope).includes('cinder'));
  const seen = new Set<string>();
  const { statement, receipt } = await receive({ form, envelope, agency, number: 'BC-1', seen });
  assert.deepEqual(statement, signed.statement);
  assert.ok(await acknowledged({ form, signed, receipt }));
  assert.ok(!(await acknowledged({ form, signed, receipt: { ...receipt, number: 'BC-2' } })));
  const other = await prepare({ form, answers: { ...trip, nights: 3 }, origins: proved, holder, subject: 'pairwise-1' });
  assert.ok(!(await acknowledged({ form, signed: other, receipt })));
  await assert.rejects(receive({ form, envelope, agency, number: 'BC-3', seen }), (e: Refused) => e.code === 'duplicate');
});

test('the agency refuses what it should', async () => {
  const { agency, form, holder } = await published();
  const refuses = async (act: () => Promise<unknown>, code: string) => assert.rejects(act(), (e: Refused) => e instanceof Refused && e.code === code, code);
  const good = await prepare({ form, answers: trip, origins: proved, holder, subject: 'pairwise-1' });

  const stranger = await makeAgency();
  await refuses(async () => receive({ form, envelope: await seal({ ...form, submit: { ...form.submit, key: stranger.key } }, good), agency, number: 'n' }), 'unreadable');

  const tampered = { ...good, statement: { ...good.statement, answers: { ...good.statement.answers, people: 12 } } };
  await refuses(async () => receive({ form, envelope: await seal(form, tampered), agency, number: 'n' }), 'bad_signature');

  const unproved = await prepare({ form, answers: trip, origins: {}, holder, subject: 'pairwise-1' });
  await refuses(async () => receive({ form, envelope: await seal(form, unproved), agency, number: 'n' }), 'invalid_answers');

  const short = await prepare({ form, answers: { ...trip, storage: undefined }, origins: proved, holder, subject: 'pairwise-1' });
  await refuses(async () => receive({ form, envelope: await seal(form, short), agency, number: 'n' }), 'invalid_answers');

  const old = await prepare({ form, answers: trip, origins: proved, holder, subject: 'pairwise-1', now: new Date(Date.now() - 3600000) });
  await refuses(async () => receive({ form, envelope: await seal(form, old), agency, number: 'n' }), 'stale');

  const reworded = copy(form);
  reworded.pages[0].elements[0].label = 'Where will you park?';
  await refuses(async () => receive({ form: reworded, envelope: await seal(form, good), agency, number: 'n' }), 'schema_changed');

  const next = { ...form, version: '2027-01-01' };
  await refuses(async () => receive({ form: next, envelope: await seal(form, good), agency, number: 'n' }), 'old_version');
});

test('the schema digest ignores the keys and the order of the fields', async () => {
  const { form } = await published();
  assert.equal(await schemaDigest(form), await schemaDigest(forms[0]));
  assert.equal(canonical({ b: 1, a: [2, { d: 3, c: undefined }] }), '{"a":[2,{"d":3}],"b":1}');
});
