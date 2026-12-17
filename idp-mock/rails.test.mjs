import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, test } from 'node:test';

import { createApp } from './server.mjs';

const servers = [];
after(() => servers.forEach((s) => s.close()));

async function start(options = {}) {
  const server = createServer();
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  servers.push(server);
  const base = `http://127.0.0.1:${server.address().port}`;
  server.on('request', createApp({ issuer: base, ...options }));
  return base;
}

const cookieOf = (response) => response.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
const tokenOf = (html) => /name="authenticity_token" value="([^"]+)"/.exec(html)?.[1];
const post = (url, cookie, fields, headers = {}) =>
  fetch(url, { method: 'POST', redirect: 'manual', headers: { Cookie: cookie, 'Content-Type': 'application/x-www-form-urlencoded', ...headers }, body: new URLSearchParams(fields).toString() });

test('the sign-in page is a form with a token, behind a session cookie', async () => {
  const base = await start();
  const page = await fetch(`${base}/`);
  const html = await page.text();
  assert.match(page.headers.get('content-type'), /text\/html/);
  assert.match(page.headers.getSetCookie()[0], /^_identity_idp_session=[^;]+; path=\/; httponly; samesite=lax$/i);
  assert.match(html, /name="user\[email\]"/);
  assert.match(html, /name="user\[password\]"/);
  assert.match(html, /<meta name="csrf-token" content="[^"]+"/);
  assert.ok(tokenOf(html));
});

test('a post needs the token from its own session', async () => {
  const base = await start();
  const page = await fetch(`${base}/`);
  const cookie = cookieOf(page);
  const token = tokenOf(await page.text());
  const fields = { 'user[email]': 'jordan.rivera@example.com', 'user[password]': 'correct horse battery staple' };

  const forged = await post(`${base}/`, cookie, { ...fields, authenticity_token: 'x' });
  assert.equal(forged.status, 302);
  assert.equal(forged.headers.get('location'), '/');

  const other = cookieOf(await fetch(`${base}/`));
  const borrowed = await post(`${base}/`, other, { ...fields, authenticity_token: token });
  assert.equal(borrowed.headers.get('location'), '/');

  const good = await post(`${base}/`, cookie, { ...fields, authenticity_token: token });
  assert.equal(good.status, 302);
  assert.equal(good.headers.get('location'), '/login/two_factor/authenticator');
});

test('the same page answers JSON to the app header, with the same fields', async () => {
  const base = await start();
  const page = await fetch(`${base}/`, { headers: { 'X-Login-App': '1' } });
  assert.match(page.headers.get('content-type'), /application\/json/);
  const body = await page.json();
  assert.equal(body.v, 2);
  assert.equal(body.screen, 'sign_in');
  assert.deepEqual(body.forms[0].fields.map((f) => f.name).sort(), ['authenticity_token', 'platform_authenticator_available', 'user[email]', 'user[password]']);
  assert.equal(body.csrf_token, body.forms[0].fields.find((f) => f.name === 'authenticity_token').value);
});

test('with the reCAPTCHA stand-in on, account creation without a token goes to the security check page', async () => {
  const base = await start({ recaptcha: true });
  const page = await fetch(`${base}/sign_up/enter_email`);
  const html = await page.text();
  assert.match(html, /name="user\[recaptcha_token\]"/);
  const sent = await post(`${base}/sign_up/enter_email`, cookieOf(page), { 'user[email]': 'new.person@example.com', 'user[terms_accepted]': '1', authenticity_token: tokenOf(html) });
  assert.equal(sent.status, 302);
  assert.equal(sent.headers.get('location'), '/sign_in_security_check_failed');
});

test('without a session there is no account page, no chip endpoint and no attestation challenge', async () => {
  const base = await start();
  const account = await fetch(`${base}/account`, { redirect: 'manual' });
  assert.equal(account.headers.get('location'), '/');
  assert.equal((await fetch(`${base}/api/internal/app_attestation/challenge`)).status, 404);
  assert.notEqual((await fetch(`${base}/api/verify/passport_chip`)).status, 200);
  assert.equal((await (await fetch(`${base}/api/internal/sessions`)).json()).live, false);
  assert.equal((await fetch(`${base}/mock/session?to=/account`, { redirect: 'manual' })).status, 404);
});

test('the fixture session can be asked for until the codes run out, and then says so', async () => {
  const base = await start({ fixtures: true });
  const statuses = [];
  for (let i = 0; i < 4; i++) statuses.push((await fetch(`${base}/mock/session?to=/app/chat`, { redirect: 'manual' })).status);
  assert.deepEqual(statuses.slice(0, 3).map((status) => status >= 300 && status < 400), [true, true, true]);
  assert.equal(statuses[3], 409);
});

test('the chat page gives turns, a composer and the menu; a question adds two turns; messages are offered only when a service is named', async () => {
  const base = await start({ fixtures: true, notify: 'http://127.0.0.1:8793' });
  const cookie = cookieOf(await fetch(`${base}/mock/session?to=/app/chat`, { redirect: 'manual' }));
  const app = { Cookie: cookie, 'X-Login-App': '1' };
  const page = await (await fetch(`${base}/app/chat`, { headers: app })).json();
  assert.equal(page.screen, 'chat');
  assert.deepEqual(page.data.turns.map((turn) => turn.from), ['assistant']);
  assert.match(page.data.turns[0].text, /mock/);
  assert.deepEqual(page.data.messages, { service: 'http://127.0.0.1:8793', account: 'jordan' });
  assert.deepEqual(page.links.map((link) => link.text), ['Profile', 'Memory']);
  const [ask, leave] = page.forms;
  assert.deepEqual(ask.fields.filter((field) => field.type !== 'hidden').map((field) => field.label), ['Message']);
  assert.deepEqual([leave.id, leave.method], ['sign_out', 'delete']);
  const sent = await post(`${base}/app/chat`, cookie, { authenticity_token: page.csrf_token, 'chat[text]': 'How do I delete my account?' }, { 'X-Login-App': '1' });
  assert.equal(sent.status, 302);
  const after = await (await fetch(`${base}/app/chat`, { headers: app })).json();
  assert.deepEqual(after.data.turns.map((turn) => turn.from), ['assistant', 'person', 'assistant']);
  assert.deepEqual(after.data.turns[2].actions.map((link) => link.href), ['/account/delete']);
  const account = await (await fetch(`${base}/account`, { headers: app })).json();
  assert.equal(account.data.chat.path, '/app/chat');
  const quiet = await start({ fixtures: true });
  const other = cookieOf(await fetch(`${quiet}/mock/session?to=/app/chat`, { redirect: 'manual' }));
  assert.equal((await (await fetch(`${quiet}/app/chat`, { headers: { Cookie: other, 'X-Login-App': '1' } })).json()).data.messages, undefined);
  assert.equal((await fetch(`${quiet}/app/chat`, { headers: { 'X-Login-App': '1' }, redirect: 'manual' })).status, 302);
});

test('memory is a page of rows with a forget button each, a destructive clear, and a switch; nothing with digits is kept', async () => {
  const base = await start({ fixtures: true });
  const cookie = cookieOf(await fetch(`${base}/mock/session?to=/app/chat`, { redirect: 'manual' }));
  const app = { Cookie: cookie, 'X-Login-App': '1' };
  const chat = await (await fetch(`${base}/app/chat`, { headers: app })).json();
  await post(`${base}/app/chat`, cookie, { authenticity_token: chat.csrf_token, 'chat[text]': 'Remember that I use a screen reader' });
  await post(`${base}/app/chat`, cookie, { authenticity_token: chat.csrf_token, 'chat[text]': 'Remember that my number is 900123456' });
  const read = async () => (await fetch(`${base}/app/chat/memory`, { headers: app })).json();
  let memory = await read();
  const kept = () => memory.body.find((block) => block.type === 'facts')?.facts.map((fact) => fact.value) ?? [];
  assert.deepEqual(kept(), ['Prefers messages in English', 'I use a screen reader']);
  assert.deepEqual(memory.forms.map((form) => [form.method, form.submits[0].label, !!form.submits[0].destructive]).slice(0, 4), [['delete', 'Forget: Prefers messages in English', false], ['delete', 'Forget: I use a screen reader', false], ['post', 'Forget everything', true], ['post', 'Turn memory off', false]]);
  const fields = (form) => Object.fromEntries(form.fields.map((field) => [field.name, field.value]));
  await post(`${base}/app/chat/memory`, cookie, { ...fields(memory.forms[0]), _method: 'delete' });
  memory = await read();
  assert.deepEqual(kept(), ['I use a screen reader']);
  await post(`${base}/app/chat/memory`, cookie, fields(memory.forms.find((form) => form.submits[0].label === 'Turn memory off')));
  await post(`${base}/app/chat`, cookie, { authenticity_token: chat.csrf_token, 'chat[text]': 'Remember that I like large text' });
  memory = await read();
  assert.match(memory.body[0].text, /Memory is off/);
  assert.deepEqual(kept(), ['I use a screen reader']);
  await post(`${base}/app/chat/memory`, cookie, fields(memory.forms.find((form) => form.submits[0].label === 'Forget everything')));
  memory = await read();
  assert.deepEqual(kept(), []);
});
