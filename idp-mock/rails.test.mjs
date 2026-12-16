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
