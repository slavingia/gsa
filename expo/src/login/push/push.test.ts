import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, test } from 'node:test';

import { payloads } from '../../../../idp-mock/push.mjs';
import { createApp } from '../../../../idp-mock/server.mjs';
import { nodeTransport } from '../../../scripts/login-http';
import { P, timed } from '../words';
import type { Request, Transport } from '../wire';
import { chosen, DEFAULT, items, KINDS, noticeIn, parse, pathOf } from './contract';
import { registry, type Device, type Held, type Permission } from './registry';

const servers: Server[] = [];
after(() => servers.forEach((server) => server.close()));

async function phone(permission: Permission = 'granted') {
  const server = createServer();
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  servers.push(server);
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  server.on('request', createApp({ issuer: origin, fixtures: true }));
  const carry = nodeTransport();
  const sent: Request[] = [];
  const transport: Transport = (request) => (sent.push(request), carry(request));
  await carry({ url: `${origin}/mock/session`, method: 'GET' });
  const page = JSON.parse((await carry({ url: `${origin}/account`, method: 'GET', headers: { 'X-Login-App': '1' } })).body) as { csrf_token: string };
  const state = { held: null as Held | null, permission, device: { platform: 'ios', token: 'a'.repeat(64), environment: 'production' } as Device | null };
  const made = registry({ origin, transport, held: { get: () => state.held, set: (next) => (state.held = next) }, permission: async () => state.permission, device: async () => state.device });
  const server_ = async () => (JSON.parse((await carry({ url: `${origin}/mock/push`, method: 'GET' })).body) as { devices: { kinds: string[]; previews: boolean }[] }).devices;
  return { made, state, sent, csrf: page.csrf_token, devices: server_ };
}

const NOTICE = { id: 'n1n2n3n4n5n6n7n8', kind: 'sign_in', text: 'Signed in to Benefits Desk' };

test('what the server sends is what the app reads, for Apple and for Google', () => {
  const { apns, fcm } = payloads(NOTICE, { token: 't'.repeat(32), previews: false }, 1);
  assert.deepEqual(parse(apns.body), { kind: 'sign_in', id: NOTICE.id });
  assert.deepEqual(parse(fcm.message.data), { kind: 'sign_in', id: NOTICE.id });
});

test('an alert that is not ours, or not this version, opens nothing', () => {
  for (const payload of [null, 'text', {}, { login: 'not json' }, { login: [] }, { login: { v: 2, kind: 'sign_in', id: NOTICE.id } }, { login: { v: 1, kind: 'sign_in', id: '../../x' } }, { login: { v: 1, kind: 'sign_in' } }, { url: 'https://example.com/' }]) assert.equal(parse(payload), null);
  assert.deepEqual(parse({ login: { v: 1, kind: 'a_later_kind', id: NOTICE.id } }), { kind: 'other', id: NOTICE.id });
});

test('a tap becomes a path only the app’s own router reads', () => {
  const notice = parse({ login: { v: 1, kind: 'account_change', id: NOTICE.id } });
  assert.ok(notice);
  assert.equal(pathOf(notice), `/notice/account_change/${NOTICE.id}`);
  assert.deepEqual(noticeIn(pathOf(notice)), notice);
  assert.deepEqual(noticeIn(`https://secure.login.gov/notice/sign_in/${NOTICE.id}?x=1`), { kind: 'sign_in', id: NOTICE.id });
  for (const path of ['/', '/notice', '/notice/sign_in', '/notice/sign_in/short', `/notice/sign_in/${NOTICE.id}/more`, `/verify/notice/sign_in/${NOTICE.id}`, `/notice/SIGN/${NOTICE.id}`]) assert.equal(noticeIn(path), null, path);
});

test('the list the server returns is read strictly, and a malformed row is dropped', () => {
  assert.equal(items({}), null);
  assert.equal(items({ notices: 'x' }), null);
  const read = items({ unread: 2, notices: [{ id: NOTICE.id, kind: 'sign_in', at: '2026-12-17T10:00:00.000Z', text: 'Signed in' }, { id: 'bad', kind: 'sign_in', at: '', text: 'x' }, { id: NOTICE.id, kind: 'new', at: '2026-12-17T10:00:00.000Z', text: 'Later kind' }, null] });
  assert.deepEqual(read?.items.map((item) => item.kind), ['sign_in', 'other']);
  assert.equal(read?.unread, 2);
});

test('both kinds are on and details are off until the person says otherwise', () => {
  assert.deepEqual(DEFAULT, { kinds: ['sign_in', 'account_change'], previews: false });
  assert.deepEqual(chosen(null), DEFAULT);
  assert.deepEqual(chosen({ kinds: ['account_change', 'made_up'], previews: 'yes' }), { kinds: ['account_change'], previews: false });
  for (const kind of KINDS) assert.equal(P.kinds[kind].length, 2);
});

test('turning on registers this phone, and a changed choice is sent again', async () => {
  const { made, state, csrf, devices } = await phone();
  assert.equal(made.wanted(), false);
  assert.equal(await made.turnOn(csrf), 'on');
  assert.deepEqual(state.held, { token: 'a'.repeat(64), kinds: ['sign_in', 'account_change'], previews: false });
  assert.deepEqual(await devices(), [{ platform: 'ios', kinds: ['sign_in', 'account_change'], previews: false, environment: 'production' }]);
  assert.equal(await made.choose({ kinds: ['sign_in'], previews: true }, csrf), true);
  assert.deepEqual(await devices(), [{ platform: 'ios', kinds: ['sign_in'], previews: true, environment: 'production' }]);
  assert.deepEqual(made.choice(), { kinds: ['sign_in'], previews: true });
});

test('declined or not yet asked: nothing is sent and nothing is kept', async () => {
  for (const permission of ['denied', 'unasked'] as const) {
    const { made, state, sent, csrf, devices } = await phone(permission);
    assert.equal(await made.turnOn(csrf), permission);
    assert.equal(sent.length, 0);
    assert.equal(state.held, null);
    assert.equal(await made.choose(DEFAULT, csrf), false);
    await made.sync(csrf);
    assert.equal(sent.length, 0);
    assert.equal((await devices()).length, 0);
  }
});

test('a rotated token replaces the old one, once', async () => {
  const { made, state, sent, csrf, devices } = await phone();
  await made.turnOn(csrf);
  const before = sent.length;
  await made.rotate({ platform: 'ios', token: 'a'.repeat(64), environment: 'production' }, csrf);
  assert.equal(sent.length, before);
  await made.rotate({ platform: 'ios', token: 'b'.repeat(64), environment: 'production' }, csrf);
  assert.equal((sent.at(-1)?.json as { previous?: string }).previous, 'a'.repeat(64));
  assert.equal(state.held?.token, 'b'.repeat(64));
  assert.equal((await devices()).length, 1);
  state.device = { platform: 'ios', token: 'c'.repeat(64), environment: 'production' };
  await made.sync(csrf);
  assert.equal(state.held?.token, 'c'.repeat(64));
  assert.equal((await devices()).length, 1);
  const settled = sent.length;
  await made.sync(csrf);
  assert.equal(sent.length, settled);
});

test('a rotation the server did not take is tried again at the next sign-in', async () => {
  const { made, state, csrf, devices } = await phone();
  await made.turnOn(csrf);
  await made.rotate({ platform: 'ios', token: 'b'.repeat(64), environment: 'production' }, 'stale');
  assert.equal(state.held?.token, 'a'.repeat(64));
  state.device = { platform: 'ios', token: 'b'.repeat(64), environment: 'production' };
  await made.sync(csrf);
  assert.equal(state.held?.token, 'b'.repeat(64));
  assert.equal((await devices()).length, 1);
});

test('notifications switched off in Settings later: the server is told, and told again when they come back', async () => {
  const { made, state, csrf, devices } = await phone();
  await made.turnOn(csrf);
  state.permission = 'denied';
  await made.sync(csrf);
  assert.equal((await devices()).length, 0);
  assert.deepEqual(state.held, { token: null, kinds: ['sign_in', 'account_change'], previews: false });
  state.permission = 'granted';
  await made.sync(csrf);
  assert.equal((await devices()).length, 1);
});

test('signing out removes the phone from the account and forgets the choice', async () => {
  const { made, state, csrf, devices } = await phone();
  await made.turnOn(csrf, { kinds: ['sign_in'], previews: true });
  await made.turnOff(csrf);
  assert.equal((await devices()).length, 0);
  assert.equal(state.held, null);
  assert.equal(made.wanted(), false);
});

test('no token from the phone, or no network, is a failure the screen can show', async () => {
  const { made, state, csrf } = await phone();
  state.device = null;
  assert.equal(await made.turnOn(csrf), 'failed');
  assert.equal(state.held, null);
  const offline = registry({ origin: 'http://127.0.0.1:9', transport: async () => Promise.reject(new Error('offline')), held: { get: () => state.held, set: (next) => (state.held = next) }, permission: async () => 'granted', device: async () => ({ platform: 'android', token: 'd'.repeat(64), environment: 'production' }) });
  assert.equal(await offline.turnOn(csrf), 'failed');
  assert.equal(state.held, null);
});

test('times are short and plain', () => {
  const now = Date.parse('2026-12-17T12:00:00Z');
  assert.equal(timed('2026-12-17T11:59:50Z', now), 'Just now');
  assert.equal(timed('2026-12-17T11:48:00Z', now), '12 min ago');
  assert.equal(timed('2026-12-17T09:00:00Z', now), '3 hr ago');
  assert.equal(timed('not a date', now), '');
});
