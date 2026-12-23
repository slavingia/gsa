import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { createServer } from 'node:http';
import { after, test } from 'node:test';

import { apnsSigned, classify, createPush, payloads } from './push.mjs';
import { createIdp, SEED } from './core.mjs';
import { createApp } from './server.mjs';

const servers = [];
after(() => servers.forEach((s) => s.close()));

async function start(idp) {
  const server = createServer();
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  servers.push(server);
  const base = `http://127.0.0.1:${server.address().port}`;
  server.on('request', createApp({ issuer: base, fixtures: true, ...(idp ? { idp } : {}) }));
  return base;
}

async function phone(base) {
  const first = await fetch(`${base}/mock/session`, { redirect: 'manual' });
  const cookie = first.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  const page = await (await fetch(`${base}/account`, { headers: { Cookie: cookie, 'X-Login-App': '1' } })).json();
  const call = (method, path, body) =>
    fetch(`${base}${path}`, { method, redirect: 'manual', headers: { Cookie: cookie, 'X-Login-App': '1', 'X-CSRF-Token': page.csrf_token, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { cookie, csrf: page.csrf_token, call };
}

const TOKEN = 'a'.repeat(64);
const mock = async (base) => (await fetch(`${base}/mock/push`)).json();

test('events become one of two kinds, and the rest are not alerts', () => {
  assert.deepEqual(classify('Signed in'), { kind: 'sign_in', text: 'Signed in to Login.gov' });
  assert.equal(classify('Signed in to Benefits Desk').kind, 'sign_in');
  for (const event of ['Password changed', 'Email changed', 'Passkey added', 'Phone removed', 'Backup codes replaced', 'Password reset']) assert.equal(classify(event).kind, 'account_change', event);
  for (const event of ['Signed out', 'Backup code used', 'Account created']) assert.equal(classify(event), null, event);
});

test('without details an alert says nothing about the person, the website or the event', () => {
  const notice = { id: 'n'.repeat(16), kind: 'sign_in', text: 'Signed in to Benefits Desk' };
  for (const platform of ['apns', 'fcm']) {
    const quiet = JSON.stringify(payloads(notice, { token: TOKEN, previews: false }, 1)[platform]);
    assert.doesNotMatch(quiet, /Benefits Desk|example\.com|Jordan|Rivera/);
    assert.match(quiet, /New sign-in to your account\./);
    assert.match(JSON.stringify(payloads(notice, { token: TOKEN, previews: true }, 1)[platform]), /Signed in to Benefits Desk\./);
  }
  const { apns, fcm } = payloads(notice, { token: TOKEN, previews: false }, 3);
  assert.deepEqual(Object.keys(apns.body).sort(), ['aps', 'login']);
  assert.deepEqual(apns.body.login, { v: 1, kind: 'sign_in', id: notice.id });
  assert.equal(apns.body.aps.badge, 3);
  assert.deepEqual(Object.keys(fcm.message.data), ['login']);
  assert.deepEqual(JSON.parse(fcm.message.data.login), { v: 1, kind: 'sign_in', id: notice.id });
  assert.equal(fcm.message.android.notification.channel_id, 'security');
});

test('the request for Apple is signed the way the concept already signs one', () => {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const config = { keyId: 'KEYID12345', teamId: 'TEAMID1234', topic: 'gov.example.login', key: privateKey.export({ type: 'pkcs8', format: 'pem' }) };
  const notice = { id: 'n'.repeat(16), kind: 'account_change', text: 'Password changed' };
  const made = apnsSigned(notice, { token: TOKEN, previews: false, environment: 'development' }, 1, config, 1_700_000_000_000);
  assert.equal(made.origin, 'https://api.sandbox.push.apple.com');
  assert.equal(made.path, `/3/device/${TOKEN}`);
  assert.equal(made.headers['apns-topic'], 'gov.example.login');
  assert.equal(made.headers['apns-push-type'], 'alert');
  assert.match(made.headers.authorization, /^bearer [\w-]+\.[\w-]+\.[\w-]+$/);
  assert.equal(made.body.aps.alert.body, 'Your account was changed.');
});

test('a device is kept for the account, replaced when its token rotates, and dropped on sign-out', async () => {
  const base = await start();
  const app = await phone(base);
  assert.equal((await fetch(`${base}/api/internal/app/notices`, { headers: { 'X-Login-App': '1' } })).status, 401);
  assert.equal((await app.call('PUT', '/api/internal/app/push_device', { platform: 'ios', token: 'short', kinds: [] })).status, 422);
  const made = await app.call('PUT', '/api/internal/app/push_device', { platform: 'ios', token: TOKEN, kinds: ['sign_in', 'account_change', 'made_up'], previews: false });
  assert.deepEqual(await made.json(), { registered: true, kinds: ['sign_in', 'account_change'], previews: false });
  const next = 'b'.repeat(64);
  await app.call('PUT', '/api/internal/app/push_device', { platform: 'ios', token: next, previous: TOKEN, kinds: ['sign_in'], previews: false });
  assert.deepEqual((await mock(base)).devices, [{ platform: 'ios', kinds: ['sign_in'], previews: false, environment: 'production' }]);
  await app.call('DELETE', '/api/internal/app/push_device', { token: next });
  assert.equal((await mock(base)).devices.length, 0);
  await app.call('PUT', '/api/internal/app/push_device', { platform: 'android', token: TOKEN, kinds: ['sign_in'], previews: false });
  const left = await fetch(`${base}/logout`, { method: 'POST', redirect: 'manual', headers: { Cookie: app.cookie, 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ _method: 'delete', authenticity_token: app.csrf }).toString() });
  assert.equal(left.status, 302);
  assert.equal((await mock(base)).devices.length, 0);
});

test('a write without the session’s token is refused', async () => {
  const base = await start();
  const app = await phone(base);
  const forged = await fetch(`${base}/api/internal/app/push_device`, { method: 'PUT', headers: { Cookie: app.cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ platform: 'ios', token: TOKEN, kinds: [] }) });
  assert.equal(forged.status, 403);
});

test('a sign-in somewhere else reaches the phone as a generic alert, and the words are fetched after', async () => {
  const idp = createIdp();
  const base = await start(idp);
  const app = await phone(base);
  await app.call('PUT', '/api/internal/app/push_device', { platform: 'ios', token: TOKEN, kinds: ['sign_in', 'account_change'], previews: false });
  assert.equal((await mock(base)).outbox.length, 0);
  const flow = idp.createFlow({ kind: 'sign_in' });
  idp.submit(flow.id, flow.secret, 'email_password', { email: SEED.jordan.email, password: SEED.jordan.password });
  idp.submit(flow.id, flow.secret, 'switch_mfa', { method: 'backup_code' });
  idp.submit(flow.id, flow.secret, 'mfa_backup_code', { code: SEED.jordan.backupCodes[1] });
  const { outbox } = await mock(base);
  assert.equal(outbox.length, 1);
  assert.equal(outbox[0].body.aps.alert.body, 'New sign-in to your account.');
  assert.doesNotMatch(JSON.stringify(outbox), /example\.com/);
  const listed = await (await app.call('GET', '/api/internal/app/notices')).json();
  assert.equal(listed.unread, 2);
  assert.equal(listed.notices[0].id, outbox[0].body.login.id);
  assert.equal(listed.notices[0].text, 'Signed in to Login.gov');
  assert.deepEqual(await (await app.call('POST', '/api/internal/app/notices/seen', {})).json(), { unread: 0 });
  assert.equal((await (await app.call('GET', '/api/internal/app/notices')).json()).unread, 0);
});

test('a kind that is switched off is listed but not sent, and the phone signing in is not told about itself', () => {
  const push = createPush({ now: () => 1_700_000_000_000 });
  push.register('account', 'session-a', { platform: 'android', token: TOKEN, kinds: ['account_change'], previews: true });
  push.heard('account', 'Signed in', null);
  assert.equal(push.outbox.length, 0);
  push.heard('account', 'Password changed', null);
  assert.equal(push.outbox.length, 1);
  assert.equal(push.outbox[0].message.notification.body, 'Password changed.');
  push.register('account', 'session-a', { platform: 'android', token: TOKEN, kinds: ['sign_in'], previews: false });
  push.heard('account', 'Signed in', 'session-a');
  assert.equal(push.outbox.length, 1);
  push.heard('account', 'Signed in', 'session-b');
  assert.equal(push.outbox.length, 2);
  push.heard('other', 'Signed in', null);
  assert.equal(push.outbox.length, 2);
  assert.equal(push.list('account').notices.length, 4);
  push.dropAccount('account');
  assert.equal(push.devices().length, 0);
});
