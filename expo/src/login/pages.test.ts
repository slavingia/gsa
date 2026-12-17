import assert from 'node:assert/strict';
import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { generateKeyPairSync, randomBytes, sign, type KeyObject } from 'node:crypto';
import { after, test } from 'node:test';

import { createApp } from '../../../idp-mock/server.mjs';
import { nodeTransport } from '../../scripts/login-http';
import { readSample } from '../chip';
import { activeChallenge, evidenceFrom } from '../chip/evidence';
import { PERSON as ACTED, ZONE } from './acted';
import { code128c, runs } from './code128';
import { flagsOf, unsupported } from './passkey';
import { answerWebauthn, type Signer } from './credential';
import { handoff } from './handoff';
import { connect, destructive, filled, initial, fold, foldForms, masked, read, shown, SIGN_OUT, tick, type Form, type Page, type Pages } from './pages';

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

  const skipped = await to.open('/verify/enter_password');
  const early = await say(to, skipped, { Password: PERSON.password });
  assert.equal(early.screen, 'idv_welcome');

  assert.deepEqual([page.capture.next, page.inPerson], ['/verify/link_sent', '/verify/in_person/usps_locations']);
  const early2 = await say(to, await to.open(page.capture.next));
  assert.deepEqual([early2.screen, !!early2.alert], ['idv_document_waiting', true]);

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

  page = await say(to, await to.open(page.capture.next));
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
  assert.deepEqual([page.screen, page.verified, page.heading], ['account', true, 'Identity verified']);

  const leave = page.forms.find((form) => form.id === SIGN_OUT)!;
  assert.deepEqual([leave.action, leave.method, leave.submits], ['/logout', 'delete', [{ label: 'Sign out', primary: false }]]);
  page = await to.send(leave, initial(page), leave.submits[0]);
  assert.equal(page.screen, 'sign_in');
});

test('after signing in the server offers a conversation: its turns, actions, ask box, memory and sign-out all come from descriptions', async () => {
  const base = await mock();
  const to = connect(base, nodeTransport());
  const { page: account } = await signUp(base, to);
  assert.equal(account.chat, '/app/chat');
  let page = await to.open(account.chat!);
  assert.deepEqual([page.screen, page.drawable, page.signedIn], ['chat', true, true]);
  assert.match(page.turns![0].text, /mock/i);
  assert.deepEqual(page.turns![0].actions.map((link) => link.href), ['/verify', '/account/two_factor_authentication']);
  assert.deepEqual(page.links.map((link) => link.text), ['Profile', 'Memory']);
  const ask = page.forms.find((form) => form.id !== SIGN_OUT)!;
  const box = ask.fields.find(shown)!;
  const typed = initial(page);
  page = await to.send(ask, { ...typed, values: { ...typed.values, [box.name]: 'How do I add a passkey? Remember that I use a screen reader' } }, ask.submits[0]);
  assert.deepEqual(page.turns!.slice(-2).map((turn) => [turn.from, turn.actions.map((link) => link.text)]), [['person', []], ['assistant', ['Sign-in methods']]]);
  let memory = await to.open(page.links[1].href);
  assert.deepEqual(memory.body.find((block) => block.type === 'facts')?.facts?.map((fact) => fact.value), ['Prefers messages in English', 'I use a screen reader']);
  const kept = foldForms(memory.body, memory.forms);
  assert.deepEqual([...kept.rows.values()].map((row) => row.verb), ['Forget', 'Forget']);
  assert.deepEqual(kept.rest.filter((form) => form.id !== SIGN_OUT).map((form) => [form.submits[0].label, destructive(form, form.submits[0])]), [['Forget everything', true], ['Turn memory off', false]]);
  const forget = memory.forms.find((form) => form.method === 'delete' && form.id !== SIGN_OUT)!;
  memory = await to.send(forget, initial(memory), forget.submits[0]);
  assert.deepEqual(memory.body.find((block) => block.type === 'facts')?.facts?.map((fact) => fact.value), ['I use a screen reader']);
  const off = memory.forms.find((form) => form.submits[0].label === 'Turn memory off')!;
  memory = await to.send(off, initial(memory), off.submits[0]);
  assert.match(memory.body[0].text ?? '', /Memory is off/);
  assert.deepEqual(read('https://x.example/app/chat', 'application/json', JSON.stringify({ v: 2, screen: 'chat', data: { turns: [{ from: 'agency', text: 'x' }, { from: 'assistant', text: 'y', actions: [{ text: 1 }] }, 'z'] } })).turns, [{ id: 'turn-0', from: 'assistant', text: 'y', actions: [] }]);
  assert.equal(read('https://x.example/account', 'application/json', JSON.stringify({ v: 2, screen: 'account' })).turns, null);
});

test('the same person signs in again with a backup code, and no address signs a browser in to the app’s session', async () => {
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

  assert.notEqual((await fetch(`${base}/api/internal/app_session/browser_link`, { method: 'POST', headers: { 'X-CSRF-Token': page.csrf ?? '' } })).status, 200);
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

function softwareSigner(): Signer & { keys: Map<string, KeyObject> } {
  const keys = new Map<string, KeyObject>();
  return {
    keys,
    async create(id) {
      const pair = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
      keys.set(id, pair.privateKey);
      const jwk = pair.publicKey.export({ format: 'jwk' });
      return { publicKey: Uint8Array.from(Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x!, 'base64url'), Buffer.from(jwk.y!, 'base64url')])), attestation: { format: 'none' } };
    },
    async sign(id, data) {
      return Uint8Array.from(sign('sha256', Buffer.from(data), keys.get(id)!));
    },
  };
}

async function passkey(to: Pages, page: Page, phone: ReturnType<typeof softwareSigner>) {
  assert.ok(page.webauthn);
  const made = await answerWebauthn(phone, page.webauthn, to.origin, async (id) => phone.keys.has(id), () => Uint8Array.from(randomBytes(32)));
  const over: Record<string, string> = {};
  for (const [key, name] of Object.entries(page.webauthn.fields)) if (key in made) over[name] = made[key];
  const form = page.forms[page.webauthn.form ?? 0];
  return to.send(form, initial(page), form.submits[0], over);
}

async function untilAccount(to: Pages, page: Page) {
  let at = page;
  for (let turn = 0; turn < 4 && at.screen !== 'account'; turn += 1) at = await say(to, at, {}, at.forms[0]?.submits.find((s) => !s.primary)?.label);
  return at;
}

test('a passkey is made and used natively from the description: no page script, no field names in the app', async () => {
  const base = await mock();
  const to = connect(base, nodeTransport());
  const phone = softwareSigner();
  let page = await to.open('/sign_up/enter_email');
  page = await say(to, page, { 'Email address': PERSON.email, 'I agree to the rules of use.': true });
  const token = (await inbox(base)).messages.find((m) => m.to === PERSON.email)?.code as string;
  page = await to.open(`/sign_up/email/confirm?confirmation_token=${token}`);
  page = await say(to, page, { Password: PERSON.password, 'Password again': PERSON.password });
  page = await say(to, page, { 'Face or touch unlock': true });
  assert.deepEqual([page.screen, page.drawable, page.webauthn?.kind, page.webauthn?.user?.name], ['webauthn_setup', true, 'create', PERSON.email]);
  assert.deepEqual([page.webauthn?.platform, page.webauthn?.encoding, page.webauthn?.user_verification, page.webauthn?.exclude, page.webauthn?.algorithms?.includes(-7)], [true, 'base64', 'discouraged', [], true]);
  assert.deepEqual(Object.keys(page.webauthn?.fields ?? {}), ['credential_id', 'attestation_object', 'client_data_json', 'authenticator_data_flags', 'transports']);
  assert.equal(unsupported({ ...page.webauthn!, platform: false }), 'This app adds face or touch unlock only. Add a security key on the website.');
  assert.equal(unsupported({ ...page.webauthn!, encoding: 'hex' }), 'Update the app to use a passkey here.');
  assert.equal(unsupported(page.webauthn!), null);
  page = await untilAccount(to, await passkey(to, page, phone));
  assert.equal(page.screen, 'account');
  assert.equal(phone.keys.size, 1);

  page = await to.open('/account/two_factor_authentication');
  assert.deepEqual([page.screen, page.body[0].facts?.map((f) => f.label)], ['methods', ['Passkey']]);
  assert.deepEqual(page.forms.map((form) => form.id), [SIGN_OUT]);
  assert.deepEqual(page.links.filter((link) => link.text === 'Manage').map((link) => link.label), ['Manage: Login app on this phone']);
  const fact = page.body.find((block) => block.type === 'facts')!.facts![0];
  const inRow = fold(page.body, page.links);
  assert.equal(inRow.rows.get(fact)?.label, 'Manage: Login app on this phone');
  assert.ok(!inRow.rest.some((link) => link.text === 'Manage'), 'a link that names a row is drawn as the row');
  const stray = [{ text: 'Manage', label: 'Manage: Security key', href: '/manage/method/9' }, { text: 'Manage', href: '/manage/method/8' }, { text: 'Help', label: 'Help with Login app on this phone', href: 'https://example.com/help', external: true }];
  const apart = fold(page.body, stray);
  assert.deepEqual([apart.rows.size, apart.rest], [0, stray], 'a link that names no row, has no label or leaves the site stays a link');
  const manage = await to.open(page.links.find((link) => link.text === 'Manage')!.href);
  assert.deepEqual(manage.forms[0].submits, [{ label: 'Delete this method', primary: false }]);
  const stuck = await to.send(manage.forms[0], initial(manage), manage.forms[0].submits[0]);
  assert.match(stuck.alert ?? '', /Add another sign-in method/);

  const again = connect(base, nodeTransport());
  page = await say(again, await again.open('/'), { 'Email address': PERSON.email, Password: PERSON.password });
  assert.deepEqual([page.screen, page.webauthn?.kind, page.webauthn?.allow?.length], ['webauthn', 'get', 1]);
  const stranger = softwareSigner();
  await assert.rejects(passkey(again, page, stranger), /No passkey/);
  page = await passkey(again, page, phone);
  assert.equal(page.screen, 'account');
});

test('in person: a Post Office is found by a lookup, the ID and address are typed, and the barcode comes back as data', async () => {
  const base = await mock();
  const to = connect(base, nodeTransport());
  let { page } = await signUp(base, to);
  page = await to.open('/verify/how_to_verify');
  page = await say(to, page, { 'In person': true });
  assert.deepEqual([page.screen, page.path], ['idv_in_person_location', '/verify/in_person/usps_locations']);
  const where = page.forms[0].fields.find(shown)!;
  assert.deepEqual([where.type, where.name, where.lookup, page.forms[0].action, page.forms[0].method], ['lookup', 'usps_location', { path: '/verify/in_person/location/search', param: 'address' }, '/verify/in_person/location', 'put']);
  assert.deepEqual(await to.lookup(where, '100 Example St, Sample City, DC 20001', null), { results: [], message: 'The search did not work. Try again.' });
  assert.deepEqual(await to.lookup(where, '20001', page.csrf), { results: [], message: where.hint });
  assert.match((await to.lookup(where, '1 Far St, Elsewhere, CA 99999', page.csrf)).message ?? '', /no participating Post Offices/);
  const found = await to.lookup(where, '100 Example St, Sample City, DC 20001', page.csrf);
  assert.deepEqual([found.results.length, found.message, Object.keys(found.results[0])], [2, null, ['value', 'label', 'hint']]);
  const unchosen = await say(to, page, { 'Search for a Post Office': 'not a choice' });
  assert.deepEqual([unchosen.screen, unchosen.alert], ['idv_in_person_location', where.hint]);
  const typed = initial(unchosen);
  typed.values[where.name] = found.results[0].value;
  page = await to.send(unchosen.forms[0], typed, unchosen.forms[0].submits[0]);
  assert.equal(page.screen, 'idv_in_person_state_id');
  assert.deepEqual(page.forms[0].fields.filter((f) => f.group === 'Date of birth').map((f) => [f.label, f.mask]), [['Month', 'month'], ['Day', 'day'], ['Year', 'year']]);
  assert.deepEqual([masked('year', '19915'), masked('month', '2'), masked('day', '175'), masked('date', '02171991')], ['1991', '2', '17', '02/17/1991']);
  const id = initial(page);
  const answers: Record<string, string> = { 'First name': 'Ana', 'Last name': 'Lima', Month: '2', Day: '17', Year: '1991', 'Issuing state': 'DC', 'ID number': 'D1234567', 'Address line 1': '1 Example Street', City: 'Sample City', State: 'DC', 'ZIP Code': '20001' };
  for (const field of page.forms[0].fields.filter(shown)) id.values[field.name] = answers[field.label ?? ''] ?? '';
  page = await to.send(page.forms[0], id, page.forms[0].submits[0]);
  page = await say(to, page, { 'Social Security number': '900123456' });
  assert.deepEqual(page.body[0].facts?.map((f) => f.value).slice(0, 2), ['ANA LIMA', '1991-02-17']);
  page = await say(to, page);
  page = await say(to, page, { 'Phone number': '2025550143' });
  page = await say(to, page, { 'One-time code': (await inbox(base)).messages.find((m) => m.to === '2025550143')?.code as string });
  page = await say(to, page, { Password: PERSON.password });
  page = await say(to, page, { 'I have saved my personal key.': true });
  assert.equal(page.screen, 'idv_in_person_ready');
  const barcode = page.body.find((b) => b.type === 'barcode');
  assert.match(barcode?.value ?? '', /^\d{16}$/);
  assert.equal(barcode?.format, 'code128');
  assert.equal(page.pending, 'in_person');
  assert.equal(code128c(barcode?.value ?? '')?.length, 11 * 10 + 13);
  page = await to.open('/account');
  assert.deepEqual([page.verified, page.pending, page.links[0].href], [false, 'in_person', '/verify/in_person/ready_to_verify']);
});

test('by mail: the letter is asked for, waits as a page, and its code is entered in the app', async () => {
  const base = await mock();
  const to = connect(base, nodeTransport());
  let { page } = await signUp(base, to);
  page = await to.open('/verify/choose_id_type');
  const chip = handoff(base, nodeTransport());
  const nonce = (await chip.begin(page.capture!.session)).nonce as string;
  await chip.submit(page.capture!.session, evidenceFrom(await readSample({ activeChallenge: activeChallenge(nonce) }), nonce));
  page = await say(to, await to.open('/verify/ssn'), { 'Social Security number': '900123456' });
  page = await say(to, page);
  assert.equal(page.links[0].text, 'Get a letter instead');
  page = await to.open(page.links[0].href);
  page = await say(to, page, {}, 'Send a letter');
  page = await say(to, page, { Password: PERSON.password });
  page = await say(to, page, { 'I have saved my personal key.': true });
  assert.equal(page.screen, 'idv_letter_sent');
  page = await to.open('/account');
  assert.deepEqual([page.verified, page.pending, page.heading], [false, 'letter', 'Almost verified']);
  page = await to.open(page.links[0].href);
  const wrong = await say(to, page, { 'Code from your letter': 'AAAAAAAAAA' });
  assert.equal(wrong.alert, 'That code is not right.');
  page = await say(to, wrong, { 'Code from your letter': (await inbox(base)).messages.find((m) => m.to === PERSON.email && /letter/.test(JSON.stringify(m)))?.code as string });
  assert.deepEqual([page.screen, page.verified], ['account', true]);
});

test('an account made in the app can be deleted in the app, and documents come back as text', async () => {
  const base = await mock();
  const to = connect(base, nodeTransport());
  let { page } = await signUp(base, to);
  assert.deepEqual(page.links.map((l) => l.text), ['Verify your identity', 'Sign-in methods', 'Connections', 'Delete account']);
  const signUpPage = await connect(base, nodeTransport()).open('/sign_up/enter_email');
  assert.deepEqual(signUpPage.links, [{ text: 'Rules of Use', href: 'https://www.login.gov/policy/rules-of-use/', external: true }]);
  const rules = await to.open('/app/documents/rules-of-use');
  assert.deepEqual([rules.screen, rules.heading, rules.body.filter((b) => b.type === 'heading').length], ['document', 'Rules of use', 2]);
  page = await to.open('/account/delete');
  const refused = await say(to, page, { Password: 'not it' });
  assert.equal(refused.forms[0].fields.find(shown)?.error, 'That password is not right.');
  page = await say(to, refused, { Password: PERSON.password });
  assert.equal(page.screen, 'sign_in');
  assert.equal(page.body[0].text, 'PIV or CAC? Sign in on the website.');
  const gone = await say(to, page, { 'Email address': PERSON.email, Password: PERSON.password });
  assert.deepEqual([gone.screen, !!gone.alert], ['sign_in', true]);
});

test('the barcode is Code 128 set C, bar for bar', () => {
  assert.equal(code128c('123456'), '11010011100101100111001000101100011100010110100011011101100011101011');
  assert.equal(code128c('0042'), '110100111001101100110010110111000111101001001100011101011');
  assert.deepEqual([code128c('123'), code128c('12a4'), code128c('')], [null, null, null]);
  assert.deepEqual(runs('1101').map((r) => [r.at, r.width]), [[0, 2], [3, 1]]);
});

test('the flags byte is read out of an attestation object, wherever the authenticator data sits', () => {
  const data = Uint8Array.from([...new Array(32).fill(7), 0x45, 0, 0, 0, 1]);
  const head = [0xa3, 0x63, 0x66, 0x6d, 0x74, 0x64, 0x6e, 0x6f, 0x6e, 0x65, 0x68, 0x61, 0x75, 0x74, 0x68, 0x44, 0x61, 0x74, 0x61];
  assert.equal(flagsOf(Uint8Array.from([...head, 0x58, data.length, ...data])), 0x45);
  assert.equal(flagsOf(Uint8Array.from([...head, 0x59, 0, data.length, ...data])), 0x45);
  assert.equal(flagsOf(Uint8Array.from([0xa1, 0x63, 0x66, 0x6d, 0x74])), null);
});

test('a form whose one button names a row is folded into the row; one that names none stays a button', () => {
  const blank = (label: string, method = 'post'): Form => ({ id: '', action: '/x', method, fields: [{ name: 't', type: 'hidden', value: '1', checked: false }], submits: [{ label, primary: false }] });
  const body = [{ type: 'facts' as const, facts: [{ label: 'Kept', value: 'Likes large text' }, { label: 'Kept', value: 'Uses a screen reader' }] }];
  const forms = [blank('Forget: Likes large text', 'delete'), blank('Forget everything'), blank('Uses a screen reader')];
  const { rows, rest } = foldForms(body, forms);
  assert.equal(rows.size, 1);
  assert.equal(rows.get(body[0].facts[0])?.verb, 'Forget');
  assert.equal(rows.get(body[0].facts[0])?.form, forms[0]);
  assert.deepEqual(rest, [forms[1], forms[2]]);
  assert.equal(destructive(forms[0], forms[0].submits[0]), true);
  assert.equal(destructive(forms[1], forms[1].submits[0]), false);
  assert.equal(destructive(forms[1], { label: 'Delete account', destructive: true }), true);
});
