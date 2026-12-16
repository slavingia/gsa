import assert from 'node:assert/strict';
import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, test } from 'node:test';

import { createApp } from '../../../idp-mock/server.mjs';
import { nodeTransport } from '../../scripts/login-http';
import { readSample } from '../chip';
import { activeChallenge, evidenceFrom } from '../chip/evidence';
import { PERSON as ACTED, ZONE } from './acted';
import { handoff } from './handoff';
import { connect, filled, initial, masked, read, shown, tick, type Form, type Page, type Pages } from './pages';

const servers: HttpServer[] = [];
after(() => servers.forEach((s) => s.close()));

async function mock(options: Record<string, unknown> = {}) {
  const server = createServer();
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  servers.push(server);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  server.on('request', createApp({ issuer: base, ...options }));
  return base;
}

const inbox = async (base: string) => (await (await fetch(`${base}/mock/inbox`)).json()) as { messages: { to: string; code: string | null }[] };

function answer(page: Page, said: Record<string, string | true>, press?: string) {
  const typed = initial(page);
  const labels = new Set(Object.keys(said));
  let form: Form | null = null;
  for (const candidate of page.forms) {
    for (const field of candidate.fields.filter(shown)) {
      const label = field.label ?? '';
      if (!(label in said)) continue;
      labels.delete(label);
      form = candidate;
      if (field.type === 'checkbox') typed.checks[tick(field)] = true;
      else if (field.type === 'radio') typed.values[field.name] = field.value;
      else typed.values[field.name] = masked(field.mask, said[label] as string);
    }
  }
  assert.deepEqual([...labels], [], `${page.screen} has no field labelled ${[...labels].join(', ')}`);
  form ??= page.forms.find((f) => f.submits.some((s) => (press ? s.label === press : s.primary))) ?? page.forms[0];
  const submit = form.submits.find((s) => (press ? s.label === press : s.primary)) ?? form.submits[0];
  return [form, typed, submit] as const;
}

const say = (to: Pages, page: Page, said: Record<string, string | true> = {}, press?: string) => to.send(...answer(page, said, press));

const PERSON = { email: 'ana.lima@example.com', password: 'tall green kettle sings' };

async function signUp(base: string, to: Pages) {
  let page = await to.open('/sign_up/enter_email');
  assert.equal(page.screen, 'enter_email');
  page = await say(to, page, { 'Email address': PERSON.email, 'I agree to the rules of use.': true });
  assert.equal(page.screen, 'verify_email');
  assert.match(page.body[0].text ?? '', /ana\.lima@example\.com/);
  const token = (await inbox(base)).messages.find((m) => m.to === PERSON.email)?.code;
  assert.ok(token);
  page = await to.open(`/sign_up/email/confirm?confirmation_token=${encodeURIComponent(token)}`);
  assert.equal(page.screen, 'enter_password');
  page = await say(to, page, { Password: PERSON.password, 'Password again': PERSON.password });
  assert.equal(page.screen, 'methods_setup');
  page = await say(to, page, { 'Backup codes': true });
  assert.equal(page.screen, 'backup_codes');
  const codes = page.body.find((b) => b.type === 'code')?.items ?? [];
  assert.ok(codes.length >= 5);
  page = await say(to, page, { 'I have saved these codes.': true });
  return { page, codes };
}

test('a person who found the app creates an account, proves who they are with a passport, and ends verified, from page descriptions alone', async () => {
  const base = await mock();
  const to = connect(base, nodeTransport());
  let { page } = await signUp(base, to);
  assert.equal(page.screen, 'account');
  assert.deepEqual({ email: page.email, verified: page.verified, signedIn: page.signedIn }, { email: PERSON.email, verified: false, signedIn: true });

  page = await to.open('/verify');
  assert.deepEqual([page.screen, page.step?.current, page.step?.total], ['idv_welcome', 1, 5]);
  page = await say(to, page);
  assert.equal(page.screen, 'idv_agreement');
  const refused = await say(to, page);
  assert.deepEqual([refused.screen, refused.alert], ['idv_agreement', 'Agree to continue.']);
  page = await say(to, refused, { 'I agree to share my information to verify my identity.': true });
  assert.equal(page.screen, 'idv_how_to_verify');
  page = await say(to, page, { 'On this phone': true });
  assert.equal(page.screen, 'idv_document');
  assert.ok(page.capture);
  assert.equal(page.capture.next, '/verify/ssn');

  const skipped = await to.open('/verify/enter_password');
  const early = await say(to, skipped, { Password: PERSON.password });
  assert.equal(early.screen, 'idv_welcome');

  const chip = handoff(base, nodeTransport());
  const asked = await chip.begin(page.capture.session);
  assert.equal(asked.chip, true);
  const nonce = asked.nonce as string;
  const evidence = evidenceFrom(await readSample({ activeChallenge: activeChallenge(nonce) }), nonce);
  const dg1 = Buffer.from(evidence.data_groups['1'], 'base64').toString('latin1');
  assert.ok(dg1.includes(ZONE), 'the acted photo page carries the two lines the chip holds');
  assert.match(dg1, new RegExp(`P<${ACTED.state}${ACTED.surname}<<${ACTED.givenNames}<`));
  const outcome = await chip.submit(page.capture.session, evidence);
  assert.equal(outcome.verified, true);
  assert.equal((await to.open('/account')).verified, false);

  page = await to.open(page.capture.next);
  assert.deepEqual([page.screen, page.forms[0].fields.find(shown)?.mask], ['idv_ssn', 'ssn']);
  const short = await say(to, page, { 'Social Security number': '12345' });
  assert.equal(short.forms[0].fields.find(shown)?.error, 'Enter a 9-digit Social Security number.');
  page = await say(to, short, { 'Social Security number': '900123456' });
  assert.equal(page.screen, 'idv_verify_info');
  assert.deepEqual(page.body[0].facts?.map((f) => f.value), [`${ACTED.givenNames} ${ACTED.surname}`, '1991-02-17', '***-**-3456']);
  page = await say(to, page);
  assert.equal(page.screen, 'idv_phone');
  page = await say(to, page, { 'Phone number': '(202) 555-0143' });
  assert.equal(page.screen, 'idv_phone_confirmation');
  const wrong = await say(to, page, { 'One-time code': '000000' });
  assert.equal(wrong.alert, 'That code is not right.');
  const code = (await inbox(base)).messages.find((m) => m.to === '(202) 555-0143')?.code;
  page = await say(to, wrong, { 'One-time code': code as string });
  assert.equal(page.screen, 'idv_enter_password');
  page = await say(to, page, { Password: PERSON.password });
  assert.equal(page.screen, 'idv_personal_key');
  assert.match(page.body.find((b) => b.type === 'code')?.text ?? '', /^[0-9A-F]{4}(-[0-9A-F]{4}){3}$/);
  page = await say(to, page, { 'I have saved my personal key.': true });
  assert.deepEqual([page.screen, page.verified], ['account', true]);

  page = await say(to, page, {}, 'Sign out');
  assert.equal(page.screen, 'sign_in');
});

test('the same person signs in again with a backup code, and a step that needs its own script is handed to a browser sheet', async () => {
  const base = await mock();
  const first = connect(base, nodeTransport());
  const { codes } = await signUp(base, first);

  const to = connect(base, nodeTransport());
  let page = await to.open('/');
  assert.deepEqual([page.screen, page.links[0]], ['sign_in', { text: 'Create an account', href: '/sign_up/enter_email' }]);
  const bad = await say(to, page, { 'Email address': PERSON.email, Password: 'not the password at all' });
  assert.equal(bad.screen, 'sign_in');
  assert.ok(bad.alert);
  page = await say(to, bad, { 'Email address': PERSON.email, Password: PERSON.password });
  assert.equal(page.screen, 'backup_code');
  page = await say(to, page, { 'Backup code': codes[0] });
  assert.equal(page.screen, 'account');

  page = await to.open('/verify/in_person');
  assert.equal(page.script, true);
  assert.equal(await to.sheet(page.path, null), null);
  const link = await to.sheet(page.path, page.csrf);
  assert.match(link ?? '', /\/app_session\/[\w-]+\?to=%2Fverify%2Fin_person$/);
  const sheet = await fetch(link as string, { redirect: 'manual' });
  assert.deepEqual([sheet.status, sheet.headers.get('location')], [302, '/verify/in_person']);
  assert.equal((await fetch(link as string, { redirect: 'manual' })).headers.get('location'), '/');
});

test('an answer that is not a page description is not guessed at, and unknown versions and fields do no harm', () => {
  assert.deepEqual([read('https://x.test/a', 'text/html', '<form></form>').screen, read('https://x.test/a', 'application/json', '{"v":9,"screen":"sign_in"}').screen, read('https://x.test/a', 'application/json', 'nope').screen], ['outside', 'outside', 'outside']);
  const page = read('https://x.test/a', 'application/json', JSON.stringify({ v: 1, screen: 'other', forms: [{ action: '/a', fields: [{ name: 'a', type: 'hidden', value: '1' }, { name: 'a', type: 'checkbox', value: '2' }, { type: 'text' }, { name: 'r', type: 'radio', value: 'x', checked: true }, { name: 'r', type: 'radio', value: 'y' }, { name: 'new_kind', type: 'colour', value: 'z' }] }] }));
  assert.deepEqual(page.forms[0].submits, [{ label: 'Continue', primary: true }]);
  const typed = initial(page);
  assert.deepEqual(filled(page.forms[0], typed), [['a', '1'], ['r', 'x'], ['new_kind', 'z']]);
  typed.checks['a=2'] = true;
  typed.values.r = 'y';
  assert.deepEqual(filled(page.forms[0], typed, { label: 'Go', name: 'commit', value: 'go' }), [['a', '1'], ['a', '2'], ['r', 'y'], ['new_kind', 'z'], ['commit', 'go']]);
  assert.deepEqual([masked('ssn', '900123456789'), masked('ssn', '9001'), masked('code', '12 34x'), masked('date', '02171991'), masked(undefined, 'a b')], ['900-12-3456', '900-1', '1234', '02/17/1991', 'a b']);
});
