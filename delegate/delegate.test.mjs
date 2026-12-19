import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { agencyClient, assertion, personClient } from './client.mjs';
import { AGENCIES, LIMITS } from './forms.mjs';
import { makeSigningKey, readStatement, signJwt } from './keys.mjs';
import { handler, loadKeys, seed } from './server.mjs';
import { Refused, Service } from './service.mjs';

const DAY = 86400000;
const INCOME = { matters: ['income'], periods: [2024, 2025] };

async function world(options = {}) {
  const signing = {};
  for (const a of AGENCIES) signing[a.id] = await makeSigningKey();
  const login = await makeSigningKey();
  const clock = { at: Date.parse('2026-12-19T15:00:00Z') };
  const audit = [];
  const service = new Service({ keys: Object.fromEntries(Object.entries(signing).map(([id, k]) => [id, k.jwk])), signing: login, secret: 'test-secret', now: () => clock.at, audit: (e) => audit.push(e), ...options });
  seed(service);
  const who = (id) => service.accounts.get(id);
  const agency = (id) => service.agencies.get(id);
  const sub = (a, p) => service.sub(a, p);
  /** A representative asks, the person approves, and the agency records it. */
  const appoint = (representative, person, request, answer = request, record = 'ref-1') => {
    const asked = service.start(who(representative), { as: 'representative', declaration: true, ...request });
    const seen = service.open(who(person), asked.code);
    const signed = service.approve(who(person), seen.id, answer);
    if (record !== null && signed.state === 'pending') service.record(agency(request.agency), signed.id, { record });
    return signed.id;
  };
  const read = (token, a, typ) => readStatement(token, { jwk: login.jwk, audience: a, typ, now: clock.at });
  return { service, clock, audit, signing, login, who, agency, sub, appoint, read };
}

const refused = (code) => (e) => e instanceof Refused && e.code === code;
const IRS_2848 = { agency: 'irs', form: '2848', ...INCOME };

test('a listed representative asks under Form 2848, the person narrows it, the IRS records it, and only then can anyone act', async () => {
  const { service, who, agency, sub, read } = await world();
  const asked = service.start(who('dana'), { as: 'representative', agency: 'irs', form: '2848', declaration: true, acts: ['disclose'], matters: ['income', 'employment'], periods: [2023, 2024, 2025] });
  assert.match(asked.code, /^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  const seen = service.open(who('jordan'), asked.code.toLowerCase());
  assert.deepEqual(seen.from, { name: 'Dana Cruz', organization: null, listed_as: 'Enrolled agent', verified: true });
  assert.equal(seen.form.number, 'Form 2848');
  assert.deepEqual(seen.form.never, ['Cash a refund check, or send a refund to an account they control']);
  const signed = service.approve(who('jordan'), seen.id, { acts: [], matters: ['income'], periods: [2024, 2025] });
  assert.equal(signed.state, 'pending');
  assert.deepEqual(signed.acts.map((a) => a.id), ['inspect', 'represent']);
  assert.throws(() => service.acting(agency('irs'), signed.id, { representative: sub('irs', 'dana') }), refused('not_active'));
  const recorded = service.record(agency('irs'), signed.id, { record: 'CAF-0001' });
  assert.equal(recorded.state, 'active');
  const { assertion: proof, expires_in } = service.acting(agency('irs'), signed.id, { representative: sub('irs', 'dana') });
  assert.equal(expires_in, LIMITS.acting);
  const claims = await read(proof, 'irs', 'login-acting+jwt');
  assert.equal(claims.sub, sub('irs', 'jordan'));
  assert.deepEqual(claims.act, { sub: sub('irs', 'dana'), as: 'enrolled-agent' });
  assert.deepEqual(claims.authorization_details, [{ type: 'representation', form: 'irs/2848', actions: ['inspect', 'represent'], until: null, matters: ['income'], periods: [2024, 2025] }]);
  assert.equal(claims.record, 'CAF-0001');
  assert.equal(claims.exp - claims.iat, 120);
});

test('nothing reaches the agency until both have signed, and a declined request never does', async () => {
  const { service, who, agency, audit } = await world();
  const asked = service.start(who('dana'), { as: 'representative', declaration: true, ...IRS_2848 });
  assert.deepEqual(service.appointmentsFor(agency('irs')), []);
  const seen = service.open(who('jordan'), asked.code);
  assert.deepEqual(service.appointmentsFor(agency('irs')), []);
  assert.deepEqual(service.decline(who('jordan'), seen.id), { id: seen.id, state: 'declined' });
  assert.deepEqual(service.appointmentsFor(agency('irs')), []);
  assert.deepEqual(service.auditFor(agency('irs')).map((e) => e.action), ['standing']);
  assert.ok(audit.some((e) => e.action === 'declined'));
  assert.throws(() => service.open(who('jordan'), asked.code), refused('no_such_code'));
  assert.equal(service.requestsOf(who('dana'))[0].state, 'declined');
});

test('the agency gets its own identifiers and a statement signed by Login.gov, never a name', async () => {
  const { service, who, agency, sub, appoint, read, signing } = await world();
  const id = appoint('dana', 'jordan', IRS_2848, IRS_2848, null);
  const [waiting] = service.appointmentsFor(agency('irs'), { state: 'pending' });
  assert.equal(waiting.id, id);
  assert.equal(waiting.person, sub('irs', 'jordan'));
  assert.equal(waiting.representative, sub('irs', 'dana'));
  assert.equal(waiting.as, 'enrolled-agent');
  assert.ok(!JSON.stringify(waiting).includes('Jordan') && !JSON.stringify(waiting).includes('Dana'));
  const claims = await read(waiting.statement, 'irs', 'login-appointment+jwt');
  assert.equal(claims.appointment, id);
  assert.deepEqual(Object.keys(claims.signed), ['person', 'representative']);
  assert.equal(claims.exp, undefined);
  await assert.rejects(read(waiting.statement, 'va', 'login-appointment+jwt'), /another agency/);
  await assert.rejects(read(waiting.statement, 'irs', 'login-acting+jwt'), /not a login-acting/);
  await assert.rejects(readStatement(waiting.statement, { jwk: signing.irs.jwk, audience: 'irs' }), /Login.gov’s key/);
  // The same two people are different identifiers at another agency, so two agencies cannot join their files on them.
  assert.notEqual(sub('irs', 'jordan'), sub('va', 'jordan'));
  assert.throws(() => service.owned(agency('va'), id), refused('not_found'));
  assert.deepEqual(service.appointmentsFor(agency('va')), []);
  assert.equal(who('jordan').name, 'Jordan Rivera');
});

test('a request is choices from the form: no words, no "all years", and nobody is looked up', async () => {
  const { service, who } = await world();
  const ask = (extra) => () => service.start(who('dana'), { as: 'representative', declaration: true, ...IRS_2848, ...extra });
  for (const field of ['note', 'message', 'text', 'other', 'reason_text']) assert.throws(ask({ [field]: 'Call me at 555-0100 to confirm your refund' }), refused('words_refused'));
  for (const field of ['person', 'email', 'ssn', 'name']) assert.throws(ask({ [field]: 'jordan' }), refused('lookup_refused'));
  assert.throws(ask({ periods: 'all' }), refused('bad_periods'));
  assert.throws(ask({ periods: [] }), refused('bad_periods'));
  assert.throws(ask({ periods: [2030] }), refused('bad_periods'));
  assert.doesNotThrow(ask({ periods: [2029] }));
  assert.throws(ask({ matters: ['income', 'everything'] }), refused('bad_matters'));
  assert.throws(ask({ matters: undefined }), refused('bad_matters'));
  assert.throws(ask({ acts: ['sign-return'] }), refused('unknown_act'));
  assert.throws(ask({ declaration: undefined }), refused('no_declaration'));
  assert.throws(ask({ term: 90 }), refused('persons_choice'));
  assert.throws(ask({ keep: true }), refused('persons_choice'));
  assert.throws(ask({ form: '1040' }), refused('unknown_form'));
  assert.throws(ask({ as: 'agency' }), refused('bad_as'));
  assert.throws(() => service.start(who('dana'), { as: 'representative', agency: 'va', form: '21-22a', declaration: true, matters: ['income'] }), refused('no_standing'));
});

test('the person can take things out of a request and never add to it', async () => {
  const { service, who } = await world();
  const asked = service.start(who('dana'), { as: 'representative', declaration: true, agency: 'irs', form: '2848', acts: ['disclose'], matters: ['income'], periods: [2024, 2025] });
  const seen = service.open(who('jordan'), asked.code);
  assert.throws(() => service.approve(who('jordan'), seen.id, { acts: ['substitute'], ...INCOME }), refused('wider'));
  assert.throws(() => service.approve(who('jordan'), seen.id, { matters: ['income', 'employment'], periods: [2024] }), refused('wider'));
  assert.throws(() => service.approve(who('jordan'), seen.id, { matters: ['income'], periods: [2023] }), refused('wider'));
  assert.throws(() => service.approve(who('jordan'), seen.id, { matters: [], periods: [2024] }), refused('bad_matters'));
  assert.throws(() => service.approve(who('jordan'), seen.id, { matters: ['income'], periods: [2024], note: 'thanks' }), refused('words_refused'));
  const signed = service.approve(who('jordan'), seen.id, { matters: ['income'], periods: [2025] });
  assert.deepEqual([signed.acts.map((a) => a.id), signed.periods], [['inspect', 'represent'], [2025]]);
  assert.throws(() => service.approve(who('jordan'), seen.id, INCOME), refused('closed'));
});

test('only someone the agency lists can ask under a form that needs it, and the listing is the agency’s to give and take', async () => {
  const { service, who, agency, sub, appoint } = await world();
  assert.throws(() => service.start(who('alex'), { as: 'representative', declaration: true, ...IRS_2848 }), refused('no_standing'));
  assert.doesNotThrow(() => service.start(who('alex'), { as: 'representative', agency: 'irs', form: '8821', ...INCOME }));
  assert.throws(() => service.setStanding(agency('irs'), sub('irs', 'alex'), { forms: { 2848: 'spouse' } }), refused('unknown_designation'));
  assert.throws(() => service.setStanding(agency('irs'), sub('irs', 'alex'), { forms: { 8821: 'attorney' } }), refused('unknown_form'));
  assert.throws(() => service.setStanding(agency('irs'), sub('va', 'alex'), { forms: { 2848: 'attorney' } }), refused('unknown_person'));
  assert.throws(() => service.setStanding(agency('irs'), sub('irs', 'alex'), { forms: { 2848: 'attorney' }, organization: 'cedarmere' }), refused('unknown_organization'));
  assert.deepEqual(service.setStanding(agency('irs'), sub('irs', 'alex'), { forms: { 2848: 'attorney' } }), { representative: sub('irs', 'alex'), forms: { 2848: 'attorney' }, organization: null });
  assert.deepEqual(service.me(who('alex')).listed, [{ agency: 'irs', forms: { 2848: 'attorney' }, organization: null }]);
  assert.equal(service.standingFor(agency('irs')).length, 2);
  assert.deepEqual(service.standingFor(agency('va')).map((s) => s.organization), ['cedarmere']);
  const id = appoint('alex', 'jordan', IRS_2848);
  assert.equal(service.acting(agency('irs'), id, { representative: sub('irs', 'alex') }).expires_in, 120);
  // The IRS stops listing Alex. The appointment is the IRS's to end, but nobody can act on it meanwhile.
  service.setStanding(agency('irs'), sub('irs', 'alex'), { forms: {} });
  assert.throws(() => service.acting(agency('irs'), id, { representative: sub('irs', 'alex') }), refused('no_standing'));
  assert.equal(service.appointmentsFor(agency('irs'))[0].state, 'active');
  assert.equal(service.endByAgency(agency('irs'), id, { reason: 'standing_ended' }).state, 'ended');
  assert.equal(service.appointmentsOf(who('jordan')).for_me[0].reason, 'The agency no longer lists this representative');
});

test('both people must be verified, and each must be someone the agency already knows', async () => {
  const { service, who } = await world();
  assert.throws(() => service.start(who('lee'), { as: 'representative', agency: 'irs', form: '8821', ...INCOME }), refused('not_verified'));
  const asked = service.start(who('alex'), { as: 'representative', agency: 'irs', form: '8821', ...INCOME });
  assert.throws(() => service.open(who('lee'), asked.code), refused('not_verified'));
  service.known.delete('irs\ncasey');
  assert.throws(() => service.open(who('casey'), asked.code), refused('not_known_here'));
  assert.throws(() => service.start(who('casey'), { as: 'person', agency: 'irs', form: '8821', ...INCOME }), refused('not_known_here'));
  assert.equal(service.open(who('ana'), asked.code).from.name, 'Alex Rivera');
});

test('a code opens for one person, wrong codes run out, and the sender never learns who opened it', async () => {
  const { service, who, clock } = await world();
  const asked = service.start(who('dana'), { as: 'representative', declaration: true, ...IRS_2848 });
  assert.throws(() => service.open(who('dana'), asked.code), refused('own_request'));
  service.open(who('jordan'), asked.code);
  assert.throws(() => service.open(who('casey'), asked.code), refused('no_such_code'));
  const [mine] = service.requestsOf(who('dana'));
  assert.equal(mine.state, 'opened');
  assert.ok(!JSON.stringify(mine).includes('Jordan') && !JSON.stringify(mine).includes('jordan'));
  assert.equal(mine.from, undefined);
  for (let i = 0; i < LIMITS.tries - 1; i++) assert.throws(() => service.open(who('casey'), 'ZZZZ-ZZZZ'), refused('no_such_code'));
  assert.throws(() => service.open(who('casey'), 'ZZZZ-ZZZZ'), refused('too_many_tries'));
  const other = service.start(who('alex'), { as: 'representative', agency: 'irs', form: '8821', ...INCOME });
  assert.throws(() => service.open(who('casey'), other.code), refused('too_many_tries'));
  clock.at += 3600000;
  assert.equal(service.open(who('casey'), other.code).state, 'opened');
  assert.equal(service.cancel(who('dana'), mine.id).state, 'cancelled');
  assert.throws(() => service.approve(who('jordan'), mine.id, INCOME), refused('closed'));
});

test('proof of acting stops the moment the person ends it, the representative withdraws or the agency ends it', async () => {
  const { service, who, agency, sub, appoint } = await world();
  const proof = (id) => () => service.acting(agency('irs'), id, { representative: sub('irs', 'dana') });
  const first = appoint('dana', 'jordan', IRS_2848);
  assert.throws(() => service.acting(agency('irs'), first, { representative: sub('irs', 'alex') }), refused('not_the_representative'));
  assert.throws(() => service.acting(agency('va'), first, { representative: sub('va', 'dana') }), refused('not_found'));
  assert.throws(() => service.end(who('casey'), first), refused('not_found'));
  assert.doesNotThrow(proof(first));
  assert.deepEqual([service.end(who('jordan'), first).state, service.appointmentsOf(who('dana')).by_me[0].ended_by], ['ended', 'person']);
  assert.throws(proof(first), refused('not_active'));
  assert.throws(() => service.end(who('jordan'), first), refused('not_active'));
  const second = appoint('dana', 'casey', IRS_2848);
  assert.equal(service.end(who('dana'), second).ended_by, 'representative');
  assert.throws(proof(second), refused('not_active'));
  const third = appoint('dana', 'ana', IRS_2848);
  assert.throws(() => service.endByAgency(agency('irs'), third, { reason: 'because' }), refused('bad_reason'));
  service.endByAgency(agency('irs'), third, { reason: 'record_ended' });
  assert.throws(proof(third), refused('not_active'));
  assert.deepEqual(service.auditFor(agency('irs')).filter((e) => e.action === 'ended').map((e) => e.actor), ['person', 'representative', 'agency:irs']);
});

test('the person sees each time an appointment was used, and the representative does not see that list', async () => {
  const { service, who, agency, sub, appoint, clock } = await world();
  const id = appoint('dana', 'jordan', IRS_2848);
  service.acting(agency('irs'), id, { representative: sub('irs', 'dana') });
  clock.at += 5 * 60000;
  service.acting(agency('irs'), id, { representative: sub('irs', 'dana') });
  assert.deepEqual(service.appointmentsOf(who('jordan')).for_me[0].used, [{ at: '2026-12-19T15:00:00.000Z', by: 'Dana Cruz' }, { at: '2026-12-19T15:05:00.000Z', by: 'Dana Cruz' }]);
  const theirs = service.appointmentsOf(who('dana')).by_me[0];
  assert.equal(theirs.used, undefined);
  assert.equal(theirs.person, 'Jordan Rivera');
  assert.deepEqual(service.appointmentsOf(who('dana')).for_me, []);
});

test('a new Form 2848 ends an earlier one for the same matters and years, unless the person keeps it', async () => {
  const { service, who, agency, sub, appoint } = await world();
  service.setStanding(agency('irs'), sub('irs', 'alex'), { forms: { 2848: 'cpa' } });
  const first = appoint('dana', 'jordan', IRS_2848);
  const elsewhere = appoint('dana', 'jordan', { agency: 'irs', form: '2848', matters: ['employment'], periods: [2025] }, undefined, 'ref-2');
  const tia = appoint('dana', 'jordan', { agency: 'irs', form: '8821', ...INCOME }, undefined, 'ref-3');
  const asked = service.start(who('alex'), { as: 'representative', declaration: true, agency: 'irs', form: '2848', matters: ['income'], periods: [2025, 2026] });
  const seen = service.open(who('jordan'), asked.code);
  assert.deepEqual(seen.ends, [{ id: first, who: 'Dana Cruz', form: 'Form 2848' }]);
  const second = service.approve(who('jordan'), seen.id, { matters: ['income'], periods: [2025, 2026] });
  assert.equal(service.appointments.get(first).state, 'active');
  service.record(agency('irs'), second.id, {});
  const states = () => [first, elsewhere, tia, second.id].map((id) => service.appointments.get(id).state);
  assert.deepEqual(states(), ['ended', 'active', 'active', 'active']);
  assert.deepEqual([service.appointments.get(first).endedBy, service.appointments.get(first).reason], ['service', 'replaced']);
  // Line 6 of the form: the person may keep the earlier ones.
  const third = appoint('dana', 'jordan', { agency: 'irs', form: '2848', matters: ['income'], periods: [2026] }, { matters: ['income'], periods: [2026], keep: true }, 'ref-4');
  assert.deepEqual([...states(), service.appointments.get(third).state], ['ended', 'active', 'active', 'active', 'active']);
});

test('at VA the person can start, names an organization, and any representative VA lists with it can accept and act', async () => {
  const { service, who, agency, sub, read } = await world();
  assert.throws(() => service.start(who('jordan'), { as: 'person', agency: 'va', form: '21-22', organization: 'some-llc' }), refused('unknown_organization'));
  const started = service.start(who('jordan'), { as: 'person', agency: 'va', form: '21-22', organization: 'cedarmere', acts: ['address'] });
  assert.throws(() => service.open(who('dana'), started.code), refused('no_standing'));
  const seen = service.open(who('robin'), started.code);
  assert.deepEqual([seen.from.name, seen.organization, seen.asked.acts.map((a) => a.id)], ['Jordan Rivera', 'Cedarmere Veterans Council', ['claims', 'address']]);
  assert.throws(() => service.approve(who('robin'), seen.id, {}), refused('wrong_step'));
  assert.throws(() => service.accept(who('robin'), seen.id, {}), refused('no_declaration'));
  // If VA moves Robin out of the organization before Robin signs, Robin cannot sign for it.
  service.setStanding(agency('va'), sub('va', 'robin'), { forms: { '21-22': 'vso-representative' } });
  assert.throws(() => service.accept(who('robin'), seen.id, { declaration: true }), refused('no_standing'));
  service.setStanding(agency('va'), sub('va', 'robin'), { forms: { '21-22': 'vso-representative' }, organization: 'cedarmere' });
  const signed = service.accept(who('robin'), seen.id, { declaration: true });
  assert.deepEqual([signed.state, signed.representative.organization, signed.representative.listed_as], ['pending', 'Cedarmere Veterans Council', 'Accredited representative of the organization']);
  service.record(agency('va'), signed.id, { record: 'VBMS.77' });
  // A colleague VA lists with the same organization can act, and the proof says which of them it was.
  service.setStanding(agency('va'), sub('va', 'dana'), { forms: { '21-22': 'vso-representative' }, organization: 'cedarmere' });
  const claims = await read(service.acting(agency('va'), signed.id, { representative: sub('va', 'dana') }).assertion, 'va', 'login-acting+jwt');
  assert.deepEqual(claims.act, { sub: sub('va', 'dana'), org: 'cedarmere', as: 'vso-representative' });
  assert.deepEqual(claims.authorization_details[0].actions, ['claims', 'address']);
  assert.deepEqual(service.appointmentsOf(who('jordan')).for_me[0].used.map((u) => u.by), ['Dana Cruz']);
  assert.equal(service.appointmentsOf(who('dana')).by_me.length, 1);
  assert.throws(() => service.acting(agency('va'), signed.id, { representative: sub('va', 'alex') }), refused('not_the_representative'));
});

test('at VA a new representative replaces the last one, whichever of its two forms names them', async () => {
  const { service, who, agency, sub, appoint } = await world();
  const vso = appoint('robin', 'casey', { agency: 'va', form: '21-22' });
  service.setStanding(agency('va'), sub('va', 'dana'), { forms: { '21-22a': 'claims-agent' } });
  const asked = service.start(who('dana'), { as: 'representative', declaration: true, agency: 'va', form: '21-22a', acts: ['protected-records'] });
  const seen = service.open(who('casey'), asked.code);
  assert.deepEqual(seen.ends, [{ id: vso, who: 'Cedarmere Veterans Council', form: 'VA Form 21-22' }]);
  assert.equal(seen.form.keep, false);
  const agent = service.approve(who('casey'), seen.id, { acts: [], keep: true });
  service.record(agency('va'), agent.id, {});
  assert.deepEqual([service.appointments.get(vso).state, service.appointments.get(agent.id).state], ['ended', 'active']);
  assert.deepEqual(service.appointmentsOf(who('casey')).for_me.map((a) => [a.form.number, a.state, a.reason]), [['VA Form 21-22', 'ended', 'replaced'], ['VA Form 21-22a', 'active', null]]);
});

test('Colorado takes the multistate form: at least one act is chosen, nobody needs to be listed, and it ends earlier ones on the same form', async () => {
  const { service, who, agency, appoint } = await world();
  assert.throws(() => service.start(who('alex'), { as: 'representative', agency: 'co-revenue', form: 'm-poa' }), refused('choose_acts'));
  assert.throws(() => service.start(who('alex'), { as: 'representative', agency: 'co-revenue', form: 'm-poa', acts: ['inspect'], matters: ['income'] }), refused('bad_matters'));
  const first = appoint('alex', 'jordan', { agency: 'co-revenue', form: 'm-poa', acts: ['inspect', 'represent'] }, { acts: ['inspect'] });
  assert.deepEqual(service.appointments.get(first).acts, ['inspect']);
  assert.equal(service.appointments.get(first).signed.representative, null);
  const asked = service.start(who('dana'), { as: 'representative', agency: 'co-revenue', form: 'm-poa', acts: ['any'] });
  const seen = service.open(who('jordan'), asked.code);
  assert.equal(seen.from.listed_as, null);
  assert.throws(() => service.approve(who('jordan'), seen.id, { acts: [] }), refused('choose_acts'));
  const second = service.approve(who('jordan'), seen.id, { acts: ['any'] });
  service.record(agency('co-revenue'), second.id, {});
  assert.deepEqual([service.appointments.get(first).state, service.appointments.get(first).reason], ['ended', 'replaced']);
});

test('a form that needs a notary or ink is not offered, and the service says which and why', async () => {
  const { service, who } = await world();
  assert.throws(() => service.start(who('dana'), { as: 'representative', agency: 'utah-tax', form: 'tc-737', declaration: true }), (e) => refused('needs_notary')(e) && e.status === 422 && /Utah State Tax Commission takes this form only when a notary/.test(e.message));
  assert.throws(() => service.start(who('jordan'), { as: 'person', agency: 'ca-ftb', form: '3520-pit' }), (e) => refused('needs_ink')(e) && /does not accept electronic signatures/.test(e.message));
  const offered = Object.fromEntries(service.directory().flatMap((a) => a.forms.map((f) => [`${a.id}/${f.id}`, f.offered])));
  assert.deepEqual(offered, { 'irs/2848': true, 'irs/8821': true, 'va/21-22': true, 'va/21-22a': true, 'co-revenue/m-poa': true, 'utah-tax/tc-737': false, 'ca-ftb/3520-pit': false, 'anytown/helper': true });
  for (const agency of service.directory()) for (const form of agency.forms) assert.ok(agency.invented || form.source.every((s) => s.startsWith('https://')) && form.source.length > 0, `${form.number} names where it came from`);
});

test('a city with no code of its own: live when both have signed, for the term the person chose, and over when it runs out', async () => {
  const { service, who, agency, sub, clock } = await world();
  const asked = service.start(who('alex'), { as: 'representative', agency: 'anytown', form: 'helper', acts: ['pay'] });
  const seen = service.open(who('jordan'), asked.code);
  assert.deepEqual(seen.form.terms, [90, 365, null]);
  assert.throws(() => service.approve(who('jordan'), seen.id, { acts: [] }), refused('bad_term'));
  assert.throws(() => service.approve(who('jordan'), seen.id, { acts: [], term: 30 }), refused('bad_term'));
  const signed = service.approve(who('jordan'), seen.id, { acts: [], term: 90 });
  assert.deepEqual([signed.state, signed.recorded, signed.until, signed.acts.map((a) => a.id)], ['active', false, '2027-03-19T15:00:00.000Z', ['permits']]);
  assert.throws(() => service.record(agency('anytown'), signed.id, {}), refused('not_pending'));
  assert.equal(service.acting(agency('anytown'), signed.id, { representative: sub('anytown', 'alex') }).expires_in, 120);
  clock.at += 90 * DAY;
  assert.throws(() => service.acting(agency('anytown'), signed.id, { representative: sub('anytown', 'alex') }), refused('not_active'));
  assert.deepEqual(service.appointmentsOf(who('jordan')).for_me.map((a) => [a.state, a.ended_by, a.reason]), [['ended', 'service', 'expired']]);
  const forever = service.start(who('jordan'), { as: 'person', agency: 'anytown', form: 'helper', term: null });
  assert.equal(service.accept(who('alex'), service.open(who('alex'), forever.code).id).until, null);
});

test('a request waits as long as its form says and then expires', async () => {
  const { service, who, clock } = await world();
  const irs = service.start(who('dana'), { as: 'representative', declaration: true, ...IRS_2848 });
  const city = service.start(who('dana'), { as: 'representative', agency: 'anytown', form: 'helper' });
  assert.deepEqual([irs.expires_at, city.expires_at], ['2027-04-18T15:00:00.000Z', '2027-01-18T15:00:00.000Z']);
  const seen = service.open(who('jordan'), irs.code);
  clock.at += 30 * DAY;
  assert.throws(() => service.open(who('jordan'), city.code), refused('no_such_code'));
  assert.deepEqual(service.requestsOf(who('dana')).map((r) => [r.form.id, r.state, 'code' in r]), [['2848', 'opened', true], ['helper', 'expired', false]]);
  clock.at += 90 * DAY;
  assert.throws(() => service.approve(who('jordan'), seen.id, INCOME), refused('closed'));
});

test('"I wasn’t expecting this" declines, and three reports stop the sender from asking anyone else', async () => {
  const { service, who } = await world({ limits: { ...LIMITS, open: 4 } });
  for (const person of ['jordan', 'casey', 'ana']) {
    const asked = service.start(who('alex'), { as: 'representative', agency: 'irs', form: '8821', ...INCOME });
    assert.equal(service.report(who(person), service.open(who(person), asked.code).id).state, 'declined');
  }
  assert.throws(() => service.start(who('alex'), { as: 'representative', agency: 'irs', form: '8821', ...INCOME }), refused('paused'));
  for (let i = 0; i < 4; i++) service.start(who('dana'), { as: 'representative', declaration: true, ...IRS_2848 });
  assert.throws(() => service.start(who('dana'), { as: 'representative', declaration: true, ...IRS_2848 }), refused('too_many_open'));
});

test('the agency records under its own reference or refuses with a reason from a short list, and the person is told which', async () => {
  const { service, who, agency, sub, appoint } = await world();
  const id = appoint('dana', 'jordan', IRS_2848, IRS_2848, null);
  assert.throws(() => service.record(agency('irs'), id, { record: 'Jordan Rivera, SSN 000-00-0000' }), refused('bad_record'));
  assert.throws(() => service.refuse(agency('irs'), id, { reason: 'We think this person owes money' }), refused('bad_reason'));
  assert.throws(() => service.refuse(agency('va'), id, { reason: 'no_match' }), refused('not_found'));
  assert.equal(service.refuse(agency('irs'), id, { reason: 'no_match' }).state, 'refused');
  assert.throws(() => service.record(agency('irs'), id, {}), refused('not_pending'));
  assert.throws(() => service.acting(agency('irs'), id, { representative: sub('irs', 'dana') }), refused('not_active'));
  assert.deepEqual(service.appointmentsOf(who('jordan')).for_me.map((a) => [a.state, a.reason]), [['refused', 'The agency could not match this to a person in its records']]);
});

test('the log is chained, holds no name, and an agency reads only its own part of it', async () => {
  const { service, agency, appoint, audit } = await world();
  appoint('dana', 'jordan', IRS_2848);
  appoint('robin', 'casey', { agency: 'va', form: '21-22' });
  let prev = '0'.repeat(64);
  for (const entry of audit) {
    const { hash, ...rest } = entry;
    assert.equal(rest.prev, prev);
    assert.equal(createHash('sha256').update(JSON.stringify(rest)).digest('hex'), hash);
    prev = hash;
  }
  const text = JSON.stringify(audit);
  for (const name of ['Jordan', 'Dana', 'Casey', 'Robin', 'jordan', 'dana']) assert.ok(!text.includes(name));
  assert.deepEqual(service.auditFor(agency('irs')).map((e) => e.action), ['standing', 'signed', 'recorded']);
  assert.deepEqual(service.auditFor(agency('va')).map((e) => e.action), ['standing', 'signed', 'recorded']);
  assert.ok(service.auditFor(agency('irs')).every((e) => !e.form || e.form.startsWith('irs/')));
});

test('over HTTP: an agency signs every call, a call cannot be replayed, and the whole story runs with the two clients', async (t) => {
  const keys = await loadKeys(mkdtempSync(join(tmpdir(), 'delegate-')));
  const service = new Service({ keys: Object.fromEntries(Object.entries(keys.agencies).map(([id, k]) => [id, k.jwk])), signing: keys.login, secret: keys.secret });
  seed(service);
  const server = createServer(handler({ service, keys, demo: true }));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  const get = async (path, headers = {}) => {
    const response = await fetch(base + path, { headers });
    return [response.status, await response.json()];
  };
  const signIn = async (account) => personClient({ base, token: (await (await fetch(`${base}/demo/sessions`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ account }) })).json()).token });

  assert.equal((await get('/v1/standing'))[0], 401);
  assert.equal((await get('/v1/me'))[0], 401);
  const once = await assertion({ agency: 'irs', privateJwk: keys.agencies.irs.privateJwk });
  assert.equal((await get('/v1/standing', { authorization: `Bearer ${once}` }))[0], 200);
  assert.deepEqual((await get('/v1/standing', { authorization: `Bearer ${once}` }))[1].error, 'replayed');
  const forged = await assertion({ agency: 'irs', privateJwk: keys.agencies.va.privateJwk });
  assert.equal((await get('/v1/standing', { authorization: `Bearer ${forged}` }))[1].error, 'bad_signature');
  const late = await signJwt({ iss: 'irs', sub: 'irs', aud: 'login-delegate', exp: Math.floor(Date.now() / 1000) + 3600, jti: 'a'.repeat(16) }, keys.agencies.irs.privateJwk);
  assert.equal((await get('/v1/standing', { authorization: `Bearer ${late}` }))[1].error, 'bad_expiry');

  const [, directory] = await get('/v1/forms');
  assert.deepEqual(directory.agencies.map((a) => a.id), ['irs', 'va', 'co-revenue', 'utah-tax', 'ca-ftb', 'anytown']);
  const [, published] = await get('/v1/keys');
  const irs = agencyClient({ base, agency: 'irs', privateJwk: keys.agencies.irs.privateJwk });
  const dana = await signIn('dana');
  const jordan = await signIn('jordan');
  const dan = service.sub('irs', 'dana');

  const asked = await dana.start({ as: 'representative', declaration: true, ...IRS_2848 });
  await assert.rejects(dana.start({ as: 'representative', declaration: true, ...IRS_2848, message: 'Urgent: approve now' }), (e) => e.status === 400 && e.code === 'words_refused');
  const seen = await jordan.open(asked.code);
  const signed = await jordan.approve(seen.id, { matters: ['income'], periods: [2025] });
  const { appointments: [waiting] } = await irs.appointments('?state=pending');
  assert.equal(waiting.id, signed.id);
  await readStatement(waiting.statement, { jwk: published.keys[0], audience: 'irs', typ: 'login-appointment+jwt' });
  assert.equal((await irs.record(signed.id, 'CAF-7')).state, 'active');
  const proof = await irs.acting(signed.id, dan);
  assert.equal((await readStatement(proof.assertion, { jwk: published.keys[0], audience: 'irs', typ: 'login-acting+jwt' })).act.sub, dan);
  assert.equal((await jordan.appointments()).for_me[0].used.length, 1);
  assert.equal((await jordan.end(signed.id)).state, 'ended');
  await assert.rejects(irs.acting(signed.id, dan), (e) => e.status === 409 && e.code === 'not_active');
  assert.deepEqual((await irs.audit()).entries.map((e) => e.action), ['standing', 'signed', 'recorded', 'acted', 'ended']);
  assert.equal((await get('/demo/setup'))[0], 200);
  // The demo answers only to this computer's own name, so another site that points its name here gets nothing.
  const named = (host) => new Promise((done) => request({ host: '127.0.0.1', port: server.address().port, path: '/demo/setup', headers: { host } }, (res) => done(res.resume().statusCode)).end());
  assert.equal(await named('rebound.example'), 404);
  assert.equal(await named(`localhost:${server.address().port}`), 200);
  for (const page of ['/representative/', '/person/', '/agency/', '/delegate/client.mjs']) assert.equal((await fetch(base + page)).status, 200, page);
  for (const hidden of ['/delegate/service.mjs', '/delegate/.data/keys.json', '/person/../server.mjs']) assert.equal((await fetch(base + hidden)).status, 404, hidden);
});

test('without the demo switch there is no way to sign in as someone and no agency key to fetch', async (t) => {
  const keys = await loadKeys(mkdtempSync(join(tmpdir(), 'delegate-')));
  const service = new Service({ keys: Object.fromEntries(Object.entries(keys.agencies).map(([id, k]) => [id, k.jwk])), signing: keys.login, secret: keys.secret });
  const server = createServer(handler({ service, keys }));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  assert.equal((await fetch(`${base}/demo/sessions`, { method: 'POST', body: '{"account":"jordan"}' })).status, 404);
  assert.equal((await fetch(`${base}/demo/setup`)).status, 404);
  assert.deepEqual(await (await fetch(`${base}/health`)).json(), { ok: true, demo: false });
});

test('the API description lists every route the service answers, and no other', async () => {
  const keys = await loadKeys(mkdtempSync(join(tmpdir(), 'delegate-')));
  const service = new Service({ keys: Object.fromEntries(Object.entries(keys.agencies).map(([id, k]) => [id, k.jwk])), signing: keys.login, secret: keys.secret });
  const { routes } = handler({ service, keys });
  const described = [];
  let path = null;
  for (const line of readFileSync(new URL('../docs/delegation/openapi.yaml', import.meta.url), 'utf8').split('\n')) {
    if (line.startsWith('components:')) break;
    path = /^ {2}(\/\S*):$/.exec(line)?.[1] ?? path;
    const method = /^ {4}(get|put|post|delete):$/.exec(line)?.[1];
    if (method) described.push({ method: method.toUpperCase(), path });
  }
  // A path as a caller would send it, with an id of the right kind in each place.
  const sent = (p) => p.replace('{sub}', '1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed').replace('{id}', p.includes('/appointments/') ? 'apt_0f' : 'req_0f');
  assert.equal(described.length, routes.length);
  for (const { method, path: p } of described) assert.equal(routes.filter((r) => r.method === method && r.pattern.test(sent(p))).length, 1, `${method} ${p} is described and not answered`);
  for (const r of routes) assert.ok(described.some((d) => d.method === r.method && r.pattern.test(sent(d.path))), `${r.method} ${r.pattern} is answered and not described`);
});
