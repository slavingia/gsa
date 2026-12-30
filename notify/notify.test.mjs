import assert from 'node:assert/strict';
import { createECDH, createPublicKey, randomBytes, verify } from 'node:crypto';
import { mkdtempSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { agencyClient, assertion, checkSigned } from './client.mjs';
import { AGENCIES } from './directory.mjs';
import { allowedLink, b64u, makeDeviceKey, makeDeviceSigner, makeReplyKey, makeSigningKey, open, seal, statementOf } from './envelope.mjs';
import { apnsFromEnv, apnsPayload, fcmRequest, sendApns } from './native.mjs';
import { handler, loadKeys, pusher } from './server.mjs';
import { inQuietHours, Refused, Service } from './service.mjs';
import { decrypt, encrypt, makeVapid, pushHostAllowed, vapidHeader } from './webpush.mjs';

const MARKER = 'Your refund of $1,284 is approved';
const BODY = { title: MARKER, text: 'We send it to the bank account on your return.', action: { label: 'Check your refund', url: 'https://www.irs.gov/refunds' } };

async function world(options = {}) {
  const signing = {};
  for (const a of AGENCIES) signing[a.id] = await makeSigningKey();
  const clock = { at: Date.parse('2026-06-03T18:00:00Z') };
  const pushes = [];
  const hooks = [];
  const audit = [];
  const service = new Service({
    keys: Object.fromEntries(Object.entries(signing).map(([id, k]) => [id, k.jwk])),
    secret: 'test-secret',
    now: () => clock.at,
    push: async (device, lock, notice) => {
      pushes.push({ device: device.id, lock, notice: notice.id });
      return { ok: true };
    },
    webhook: async (url, body, signature) => hooks.push({ url, body, signature }),
    audit: (e) => audit.push(e),
    ...options,
  });
  const key = await makeDeviceKey();
  const phone = service.enrol({ account: 'jordan', key: key.jwk, push: { kind: 'webpush', endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: 'x', auth: 'y' } } });
  const agency = (id) => service.agencies.get(id);
  const sealed = async (id, template, body = BODY, device = phone.device_id, deviceJwk = key.jwk) => {
    const recipient = service.sub(id, 'jordan');
    const category = agency(id).templates[template].category;
    return { recipient, template, envelopes: { [device]: await seal({ body, context: { agency: id, recipient, category, template, device }, deviceJwk, signingJwk: signing[id].privateJwk }) } };
  };
  return { service, clock, pushes, hooks, audit, signing, key, phone, agency, sealed, device: service.devices.get(phone.device_id) };
}

const refused = (code) => (e) => e instanceof Refused && e.code === code;

test('an envelope opens only for its device, its sender and its context', async () => {
  const device = await makeDeviceKey();
  const other = await makeDeviceKey();
  const irs = await makeSigningKey();
  const state = await makeSigningKey();
  const context = { agency: 'irs', recipient: 'r1', category: 'status', template: 'refund-update', device: 'd1' };
  const envelope = await seal({ body: BODY, context, deviceJwk: device.jwk, signingJwk: irs.privateJwk });
  assert.deepEqual(await open({ envelope, context, privateKey: device.privateKey, agencyJwk: irs.jwk }), BODY);
  assert.ok(!JSON.stringify(envelope).includes('refund'));
  await assert.rejects(open({ envelope, context, privateKey: device.privateKey, agencyJwk: state.jwk }), /signature/);
  await assert.rejects(open({ envelope, context: { ...context, agency: 'state' }, privateKey: device.privateKey, agencyJwk: irs.jwk }), /signature/);
  await assert.rejects(open({ envelope, context, privateKey: other.privateKey, agencyJwk: irs.jwk }));
  await assert.rejects(open({ envelope: { ...envelope, ct: envelope.ct.slice(0, -4) + 'AAAA' }, context, privateKey: device.privateKey, agencyJwk: irs.jwk }), /signature/);
});

test('a link is kept only when it goes to the sender’s registered domain over https', () => {
  assert.ok(allowedLink('https://www.irs.gov/refunds', ['irs.gov']));
  assert.ok(allowedLink('https://irs.gov/', ['irs.gov']));
  for (const bad of ['http://www.irs.gov/', 'https://irs.gov.example.com/', 'https://evilirs.gov/', 'https://user@irs.gov/', 'javascript:alert(1)', 'not a url']) assert.equal(allowedLink(bad, ['irs.gov']), false, bad);
});

test('send, push, read and receipt', async () => {
  const w = await world();
  const keys = w.service.recipientKeys(w.agency('irs'), w.service.sub('irs', 'jordan'));
  assert.deepEqual(keys.devices, [{ id: w.phone.device_id, key: w.key.jwk }]);
  const sent = w.service.send(w.agency('irs'), 'key-0001', await w.sealed('irs', 'refund-update'));
  assert.equal(sent.state, 'accepted');
  await w.service.tick();
  assert.equal(w.service.status(w.agency('irs'), sent.id).state, 'sent');
  assert.deepEqual(w.pushes, [{ device: w.phone.device_id, notice: sent.id, lock: { id: sent.id, from: 'IRS', text: 'An update about your refund', category: 'status' } }]);
  const [item] = w.service.inbox(w.device).notifications;
  const body = await open({ envelope: item.envelope, context: { agency: item.agency, recipient: item.recipient, category: item.category, template: item.template, device: w.phone.device_id }, privateKey: w.key.privateKey, agencyJwk: w.signing.irs.jwk });
  assert.deepEqual(body, BODY);
  w.service.ack(w.device, sent.id, 'delivered');
  w.service.ack(w.device, sent.id, 'opened');
  const after = w.service.status(w.agency('irs'), sent.id);
  assert.equal(after.state, 'delivered');
  assert.deepEqual(after.events.map((e) => e.state), ['accepted', 'sent', 'delivered']);
  assert.deepEqual(w.service.inbox(w.device).notifications, []);
  assert.throws(() => w.service.status(w.agency('state'), sent.id), refused('not_found'));
});

test('a template that declares a receipt tells the agency when it was opened', async () => {
  const w = await world();
  w.service.setWebhook(w.agency('utah-dws'), 'https://agency.example.gov/hook');
  const sent = w.service.send(w.agency('utah-dws'), 'key-0001', await w.sealed('utah-dws', 'review-due'));
  await w.service.tick();
  w.service.ack(w.device, sent.id, 'opened');
  assert.equal(w.service.status(w.agency('utah-dws'), sent.id).state, 'opened');
  assert.deepEqual(w.hooks.map((h) => JSON.parse(h.body).notification.state), ['sent', 'opened']);
  assert.match(w.hooks[0].signature, /^t=\d+,v1=[0-9a-f]{64}$/);
  assert.throws(() => w.service.setWebhook(w.agency('irs'), 'http://agency.example.gov/hook'), refused('bad_webhook'));
});

test('the words a person reads are never stored, logged or pushed', async () => {
  const w = await world();
  const lines = [];
  handler({ service: w.service, keys: { vapid: makeVapid(), agencies: w.signing }, log: (l) => lines.push(l) });
  const request1 = await w.sealed('irs', 'refund-update');
  assert.throws(() => w.service.send(w.agency('irs'), 'key-0000', { ...request1, body: MARKER }), refused('plaintext_refused'));
  const request2 = await w.sealed('irs', 'refund-update');
  assert.throws(() => w.service.send(w.agency('irs'), 'key-000a', { ...request2, title: MARKER }), refused('plaintext_refused'));
  const sent = w.service.send(w.agency('irs'), 'key-0001', await w.sealed('irs', 'refund-update'));
  await w.service.tick();
  w.service.ack(w.device, sent.id, 'delivered');
  w.service.report(w.device, sent.id, 'not_expected');
  const everything = JSON.stringify([[...w.service.notices.values()], w.service.entries, w.audit, w.pushes, [...w.service.idempotency.values()], w.service.reports, w.service.auditFor(w.agency('irs')), lines]);
  for (const word of [MARKER, 'refund of', '1,284', 'Choose the account', 'irs.gov/refunds']) assert.ok(!everything.includes(word), word);
  assert.ok(everything.includes(sent.id));
  w.service.ack(w.device, sent.id, 'opened');
  assert.deepEqual(w.service.notices.get(sent.id).envelopes, {});
});

test('an idempotency key replays the first answer and refuses a different request', async () => {
  const w = await world();
  const request = await w.sealed('irs', 'refund-update');
  const first = w.service.send(w.agency('irs'), 'key-0001', request);
  const again = w.service.send(w.agency('irs'), 'key-0001', request);
  assert.equal(again.id, first.id);
  assert.equal(again.replayed, true);
  assert.equal(w.service.notices.size, 1);
  assert.throws(() => w.service.send(w.agency('irs'), 'key-0001', { ...request, template: 'letter-ready' }), refused('idempotency_mismatch'));
  assert.throws(() => w.service.send(w.agency('irs'), undefined, request), refused('no_idempotency_key'));
});

test('quotas cap what one agency sends one person in a day', async () => {
  const w = await world();
  w.service.send(w.agency('state'), 'key-0001', await w.sealed('state', 'travel-reminder'));
  const request3 = await w.sealed('state', 'travel-reminder');
  assert.throws(() => w.service.send(w.agency('state'), 'key-0002', { ...request3 }), (e) => refused('quota')(e) && e.status === 429 && e.extra.retry_after > 0);
  w.clock.at += 86400000;
  assert.equal(w.service.send(w.agency('state'), 'key-0003', await w.sealed('state', 'travel-reminder')).state, 'accepted');
});

test('quiet hours hold everything but a security alert, and the agency is not told', async () => {
  const w = await world();
  w.service.setPrefs(w.device, { quiet: { on: true, start: '21:00', end: '07:00', zone: 'America/Denver' } });
  w.clock.at = Date.parse('2026-06-04T05:30:00Z');
  assert.ok(inQuietHours(w.service.prefsOf('jordan').quiet, w.clock.at));
  const held = w.service.send(w.agency('utah-dws'), 'key-0001', await w.sealed('utah-dws', 'review-due'));
  const alert = w.service.send(w.agency('login'), 'key-0002', await w.sealed('login', 'sign-in'));
  await w.service.tick();
  assert.equal(w.service.status(w.agency('utah-dws'), held.id).state, 'accepted');
  assert.equal(w.service.status(w.agency('login'), alert.id).state, 'sent');
  assert.deepEqual(w.pushes.map((p) => p.notice), [alert.id]);
  w.clock.at = Date.parse('2026-06-04T13:01:00Z');
  await w.service.tick();
  assert.equal(w.service.status(w.agency('utah-dws'), held.id).state, 'sent');
  assert.equal(w.pushes.length, 2);
  assert.equal(inQuietHours({ on: true, start: '09:00', end: '17:00', zone: 'UTC' }, Date.parse('2026-06-04T12:00:00Z')), true);
  assert.equal(inQuietHours({ on: true, start: '09:00', end: '17:00', zone: 'UTC' }, Date.parse('2026-06-04T17:00:00Z')), false);
});

test('a kind switched off arrives without an alert, and security alerts cannot be switched off', async () => {
  const w = await world();
  const prefs = w.service.setPrefs(w.device, { categories: { status: false, security: false }, agencies: { login: false } });
  assert.equal(prefs.categories.security, true);
  assert.equal(prefs.agencies.login, undefined);
  const quiet = w.service.send(w.agency('irs'), 'key-0001', await w.sealed('irs', 'refund-update'));
  const alert = w.service.send(w.agency('login'), 'key-0002', await w.sealed('login', 'sign-in'));
  await w.service.tick();
  assert.deepEqual(w.pushes.map((p) => p.notice), [alert.id]);
  assert.deepEqual(w.service.inbox(w.device).notifications.map((n) => n.id).sort(), [quiet.id, alert.id].sort());
});

test('an agency a person stopped gets the same answer as for a person with no phone', async () => {
  const w = await world();
  const request = await w.sealed('state', 'application-update');
  w.service.setPrefs(w.device, { agencies: { state: false } });
  assert.deepEqual(w.service.recipientKeys(w.agency('state'), w.service.sub('state', 'jordan')).devices, []);
  assert.deepEqual(w.service.recipientKeys(w.agency('state'), w.service.sub('state', 'ana')).devices, []);
  const stopped = w.service.send(w.agency('state'), 'key-0001', request);
  const none = w.service.send(w.agency('state'), 'key-0002', { recipient: w.service.sub('state', 'ana'), template: 'application-update', envelopes: {} });
  await w.service.tick();
  const [a, b] = [w.service.status(w.agency('state'), stopped.id), w.service.status(w.agency('state'), none.id)];
  assert.deepEqual([a.state, b.state], ['undelivered', 'undelivered']);
  assert.deepEqual(Object.keys(a), Object.keys(b));
  assert.equal(w.pushes.length, 0);
  assert.throws(() => w.service.recipientKeys(w.agency('state'), 'nobody'), refused('unknown_recipient'));
});

test('schedule, cancel and expiry', async () => {
  const w = await world();
  const later = w.service.send(w.agency('irs'), 'key-0001', { ...(await w.sealed('irs', 'letter-ready')), send_at: '2026-06-04T15:00:00Z' });
  assert.equal(later.state, 'scheduled');
  await w.service.tick();
  assert.equal(w.pushes.length, 0);
  assert.equal(w.service.cancel(w.agency('irs'), later.id).state, 'cancelled');
  assert.throws(() => w.service.cancel(w.agency('irs'), later.id), refused('too_late'));
  const soon = w.service.send(w.agency('irs'), 'key-0002', { ...(await w.sealed('irs', 'letter-ready')), send_at: '2026-06-03T19:00:00Z', expires_at: '2026-06-04T19:00:00Z' });
  w.clock.at = Date.parse('2026-06-03T19:00:01Z');
  await w.service.tick();
  assert.equal(w.service.status(w.agency('irs'), soon.id).state, 'sent');
  w.clock.at = Date.parse('2026-06-04T19:00:01Z');
  await w.service.tick();
  assert.equal(w.service.status(w.agency('irs'), soon.id).state, 'undelivered');
  assert.deepEqual(w.service.notices.get(soon.id).envelopes, {});
  const request4 = await w.sealed('irs', 'letter-ready');
  assert.throws(() => w.service.send(w.agency('irs'), 'key-0003', { ...request4, send_at: 'tomorrow' }), refused('bad_send_at'));
  const request5 = await w.sealed('irs', 'letter-ready');
  assert.throws(() => w.service.send(w.agency('irs'), 'key-0004', { ...request5, template: 'made-up' }), refused('unknown_template'));
  const request6 = await w.sealed('irs', 'letter-ready');
  assert.throws(() => w.service.send(w.agency('irs'), 'key-0005', { ...request6, reference: 'Jordan Rivera 555-12-3456' }), refused('bad_reference'));
});

test('an agency signs in with the key registered for its integration', async () => {
  const w = await world();
  const good = await assertion({ agency: 'irs', privateJwk: w.signing.irs.privateJwk, now: w.clock.at });
  assert.equal(w.service.authenticate(`Bearer ${good}`).id, 'irs');
  assert.throws(() => w.service.authenticate(`Bearer ${good}`), refused('replayed'));
  assert.throws(() => w.service.authenticate(undefined), refused('no_assertion'));
  const forged = await assertion({ agency: 'irs', privateJwk: w.signing.state.privateJwk, now: w.clock.at });
  assert.throws(() => w.service.authenticate(`Bearer ${forged}`), refused('bad_signature'));
  const elsewhere = await assertion({ agency: 'irs', privateJwk: w.signing.irs.privateJwk, audience: 'another-service', now: w.clock.at });
  assert.throws(() => w.service.authenticate(`Bearer ${elsewhere}`), refused('bad_audience'));
  const old = await assertion({ agency: 'irs', privateJwk: w.signing.irs.privateJwk, now: w.clock.at - 600000 });
  assert.throws(() => w.service.authenticate(`Bearer ${old}`), refused('bad_expiry'));
  const limited = await world({ perMinute: 2 });
  for (let i = 0; i < 2; i++) limited.service.authenticate(`Bearer ${await assertion({ agency: 'irs', privateJwk: limited.signing.irs.privateJwk, now: limited.clock.at })}`);
  const third = await assertion({ agency: 'irs', privateJwk: limited.signing.irs.privateJwk, now: limited.clock.at });
  assert.throws(() => limited.service.authenticate(`Bearer ${third}`), refused('rate_limited'));
});

test('a report is counted for the agency and the audit log is a chain', async () => {
  const w = await world();
  const sent = w.service.send(w.agency('irs'), 'key-0001', await w.sealed('irs', 'refund-update'));
  await w.service.tick();
  w.service.report(w.device, sent.id, 'not_expected');
  w.service.report(w.device, sent.id, 'not_expected');
  assert.deepEqual(w.service.reportsFor(w.agency('irs')), { reports: [{ template: 'refund-update', count: 1 }] });
  assert.deepEqual(w.service.reportsFor(w.agency('state')), { reports: [] });
  assert.throws(() => w.service.report(w.device, sent.id, 'because'), refused('bad_reason'));
  let prev = '0'.repeat(64);
  for (const entry of w.audit) {
    assert.equal(entry.prev, prev);
    prev = entry.hash;
  }
  assert.deepEqual(w.service.auditFor(w.agency('irs')).map((e) => e.action), ['send', 'sent', 'pushed', 'reported', 'reported']);
  assert.ok(w.service.auditFor(w.agency('irs')).every((e) => !('recipient' in e) && !e.actor.startsWith('device:')));
});

test('a phone keeps at most five devices and only its own token works', async () => {
  const w = await world();
  for (let i = 0; i < 6; i++) w.service.enrol({ account: 'jordan', key: (await makeDeviceKey()).jwk });
  assert.equal([...w.service.devices.values()].filter((d) => d.account === 'jordan').length, 5);
  assert.throws(() => w.service.device(`Bearer ${w.phone.token}`), refused('unknown_device'));
  assert.throws(() => w.service.enrol({ account: 'nobody', key: w.key.jwk }), refused('unknown_account'));
  assert.throws(() => w.service.enrol({ account: 'jordan', key: { kty: 'RSA' } }), /P-256/);
});

test('Web Push encryption round trip, VAPID and the push host list', () => {
  const ua = createECDH('prime256v1');
  const subscription = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: ua.generateKeys().toString('base64url'), auth: randomBytes(16).toString('base64url') } };
  const body = encrypt(subscription, JSON.stringify({ id: 'ntf_1', from: 'IRS' }));
  assert.equal(body.readUInt32BE(16), 4096);
  assert.equal(body[20], 65);
  assert.deepEqual(JSON.parse(decrypt(body, ua.getPrivateKey(), Buffer.from(subscription.keys.auth, 'base64url'))), { id: 'ntf_1', from: 'IRS' });
  const vapid = makeVapid();
  const header = vapidHeader(vapid, subscription.endpoint, 'https://example.gov/contact');
  const [, jwt, k] = /^vapid t=(\S+), k=(\S+)$/.exec(header);
  assert.equal(k, vapid.publicKey);
  const [head, claims, signature] = jwt.split('.');
  const raw = Buffer.from(k, 'base64url');
  const key = createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: raw.subarray(1, 33).toString('base64url'), y: raw.subarray(33).toString('base64url') }, format: 'jwk' });
  assert.ok(verify('sha256', Buffer.from(`${head}.${claims}`), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url')));
  assert.equal(JSON.parse(Buffer.from(claims, 'base64url')).aud, 'https://fcm.googleapis.com');
  assert.ok(pushHostAllowed('https://web.push.apple.com/abc'));
  assert.ok(pushHostAllowed('https://updates.push.services.mozilla.com/wpush/v2/abc'));
  for (const bad of ['http://fcm.googleapis.com/x', 'https://169.254.169.254/latest', 'https://fcm.googleapis.com.example.com/x', 'file:///etc/passwd']) assert.equal(pushHostAllowed(bad), false, bad);
});

test('what would go to Apple and Google is the lock-screen line and nothing else', () => {
  const lock = { id: 'ntf_1', from: 'IRS', text: 'An update about your refund', category: 'status' };
  assert.deepEqual(apnsPayload(lock), { aps: { alert: { title: 'IRS', body: 'An update about your refund' }, sound: 'default', 'thread-id': 'status', 'interruption-level': 'active' }, id: 'ntf_1', category: 'status' });
  const fcm = fcmRequest({ token: 't', lock, expiresAt: 2000, config: { project: 'p' }, now: 1000 });
  assert.deepEqual(fcm.body.message.notification, { title: 'IRS', body: 'An update about your refund' });
  assert.deepEqual(fcm.body.message.data, { id: 'ntf_1', category: 'status' });
});

test('a reply goes back sealed to the agency, signed by the phone, and nobody between can read it', async () => {
  const reply = {};
  for (const a of AGENCIES) reply[a.id] = await makeReplyKey();
  const w = await world({ replyKeys: Object.fromEntries(Object.entries(reply).map(([id, k]) => [id, k.jwk])) });
  const signer = await makeDeviceSigner();
  const key = await makeDeviceKey();
  const phone = w.service.enrol({ account: 'jordan', key: key.jwk, sign_key: signer.jwk });
  const device = w.service.devices.get(phone.device_id);
  const irs = w.agency('irs');
  const recipient = w.service.sub('irs', 'jordan');
  const sent = w.service.send(irs, 'reply-test-1', await w.sealed('irs', 'letter-ready', BODY, phone.device_id, key.jwk));
  await w.service.tick();
  const words = { text: 'Please mail me a paper copy' };
  const context = { agency: 'irs', recipient, reply: sent.id, device: phone.device_id };
  const envelope = await seal({ body: words, context, deviceJwk: w.service.directory().find((a) => a.id === 'irs').reply_key, signingKey: signer.privateKey });
  const { id } = w.service.reply(device, sent.id, envelope);
  assert.match(id, /^rpl_/);
  assert.ok(!JSON.stringify(w.service.replies).includes('paper'));
  assert.ok(!JSON.stringify(w.audit).includes('paper'));
  const [stored] = w.service.repliesFor(irs, sent.id).replies;
  const listed = w.service.recipientKeys(irs, recipient).devices.find((d) => d.id === phone.device_id);
  assert.deepEqual(await open({ envelope: stored.envelope, context, privateJwk: reply.irs.privateJwk, agencyJwk: listed.sign_key }), words);
  // As a notice it does not open, from another phone's key it does not verify, and only the agency's key opens it.
  await assert.rejects(open({ envelope: stored.envelope, context: { agency: 'irs', recipient, category: 'status', template: 'letter-ready', device: phone.device_id }, privateJwk: reply.irs.privateJwk, agencyJwk: listed.sign_key }));
  await assert.rejects(open({ envelope: stored.envelope, context, privateJwk: reply.irs.privateJwk, agencyJwk: (await makeDeviceSigner()).jwk }));
  await assert.rejects(open({ envelope: stored.envelope, context, privateJwk: reply.state.privateJwk, agencyJwk: listed.sign_key }));
  assert.throws(() => w.service.repliesFor(w.agency('state'), sent.id), refused('not_found'));
  // A template that takes no replies, a phone with no signing key, and a fourth reply are refused.
  const other = w.service.send(irs, 'reply-test-2', await w.sealed('irs', 'refund-update', BODY, phone.device_id, key.jwk));
  await w.service.tick();
  assert.throws(() => w.service.reply(device, other.id, envelope), refused('no_replies'));
  const unsigned = w.service.send(irs, 'reply-test-3', await w.sealed('irs', 'letter-ready'));
  await w.service.tick();
  assert.throws(() => w.service.reply(w.device, unsigned.id, envelope), refused('no_sign_key'));
  w.service.reply(device, sent.id, envelope);
  w.service.reply(device, sent.id, envelope);
  assert.throws(() => w.service.reply(device, sent.id, envelope), refused('reply_quota'));
});

test('documents and a signature go back in one sealed answer, and a changed document or statement fails the check', async () => {
  const reply = {};
  for (const a of AGENCIES) reply[a.id] = await makeReplyKey();
  const w = await world({ replyKeys: Object.fromEntries(Object.entries(reply).map(([id, k]) => [id, k.jwk])) });
  const signer = await makeDeviceSigner();
  const key = await makeDeviceKey();
  const phone = w.service.enrol({ account: 'jordan', key: key.jwk, sign_key: signer.jwk });
  const device = w.service.devices.get(phone.device_id);
  const irs = w.agency('irs');
  const recipient = w.service.sub('irs', 'jordan');
  const sent = w.service.send(irs, 'documents-test-1', await w.sealed('irs', 'documents-needed', BODY, phone.device_id, key.jwk));
  await w.service.tick();
  const doc = randomBytes(200_000);
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', doc)), (b) => b.toString(16).padStart(2, '0')).join('');
  const statement = 'I declare that the documents I am sending are true copies.';
  const signedAt = '2026-06-03T18:05:00.000Z';
  const about = statementOf({ agency: 'irs', recipient, notice: sent.id, statement, documents: [hash], signedAt });
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, signer.privateKey, new TextEncoder().encode(about)));
  const body = { text: 'Sent 1 document and signed', documents: [{ for: 'wages', name: 'w2.pdf', type: 'application/pdf', sha256: hash, data: b64u(doc) }], signature: { statement, signed_at: signedAt, key: phone.device_id, sig: b64u(sig) } };
  const context = { agency: 'irs', recipient, reply: sent.id, device: phone.device_id };
  const envelope = await seal({ body, context, deviceJwk: w.service.directory().find((a) => a.id === 'irs').reply_key, signingKey: signer.privateKey });
  assert.ok(envelope.ct.length > 6000);
  w.service.reply(device, sent.id, envelope);
  const [stored] = w.service.repliesFor(irs, sent.id).replies;
  const opened = await open({ envelope: stored.envelope, context, privateJwk: reply.irs.privateJwk, agencyJwk: signer.jwk });
  const ok = await checkSigned({ body: opened, agency: 'irs', recipient, notice: sent.id, signer: signer.jwk });
  assert.deepEqual(ok.documents, [hash]);
  // A changed byte, a reworded statement or a signature for another notice is refused.
  const bent = structuredClone(opened);
  bent.documents[0].data = b64u(randomBytes(10));
  await assert.rejects(checkSigned({ body: bent, agency: 'irs', recipient, notice: sent.id, signer: signer.jwk }), /does not match its hash/);
  const reworded = structuredClone(opened);
  reworded.signature.statement = 'I declare nothing.';
  await assert.rejects(checkSigned({ body: reworded, agency: 'irs', recipient, notice: sent.id, signer: signer.jwk }), /signature does not match/);
  await assert.rejects(checkSigned({ body: opened, agency: 'irs', recipient, notice: 'ntf_other', signer: signer.jwk }), /signature does not match/);
  // A big answer is taken only for a template that asks for documents.
  const letter = w.service.send(irs, 'documents-test-2', await w.sealed('irs', 'letter-ready', BODY, phone.device_id, key.jwk));
  await w.service.tick();
  assert.throws(() => w.service.reply(device, letter.id, { ...envelope }), refused('bad_envelope'));
  assert.ok(!JSON.stringify(w.audit).includes(hash));
});

test('an APNs push goes over HTTP/2, signed, with the lock-screen line, and a dead token is gone', async (t) => {
  const { generateKeyPairSync, verify } = await import('node:crypto');
  const http2 = await import('node:http2');
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const seen = [];
  const server = http2.createServer((req, res) => {
    let body = '';
    req.on('data', (d) => (body += d));
    req.on('end', () => {
      seen.push({ path: req.headers[':path'], headers: req.headers, body: JSON.parse(body) });
      const dead = req.headers[':path'].endsWith('/dead');
      res.writeHead(dead ? 410 : 200, { 'content-type': 'application/json' });
      res.end(dead ? JSON.stringify({ reason: 'Unregistered' }) : '');
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const connect = () => http2.connect(`http://127.0.0.1:${server.address().port}`);
  const config = { key: privateKey.export({ type: 'pkcs8', format: 'pem' }), keyId: 'KEY1234567', teamId: 'TEAM123456', topic: 'gov.example.app', sandbox: true };
  const lock = { id: 'ntf_1', from: 'IRS', text: 'An update about your refund', category: 'status' };
  const sent = await sendApns({ token: 'abc', lock, expiresAt: Date.now() + 60000, config, connect });
  assert.equal(sent.ok, true);
  const [first] = seen;
  assert.equal(first.path, '/3/device/abc');
  assert.equal(first.headers['apns-topic'], 'gov.example.app');
  assert.deepEqual(first.body, apnsPayload(lock));
  const [head, claims, signature] = first.headers.authorization.replace('bearer ', '').split('.');
  assert.deepEqual(JSON.parse(Buffer.from(claims, 'base64url')), { iss: 'TEAM123456', iat: JSON.parse(Buffer.from(claims, 'base64url')).iat });
  assert.equal(verify('sha256', Buffer.from(`${head}.${claims}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url')), true);
  assert.deepEqual(await sendApns({ token: 'dead', lock, expiresAt: Date.now() + 60000, config, connect }).then((r) => [r.ok, r.gone]), [false, true]);
  assert.equal(apnsFromEnv({}, () => ''), null);
  assert.equal(apnsFromEnv({ APNS_KEY_FILE: 'f', APNS_KEY_ID: 'k', APNS_TEAM_ID: 't', APNS_TOPIC: 'p', APNS_SANDBOX: '1' }, () => 'PEM').sandbox, true);
  const off = pusher({ vapid: makeVapid(), subject: 's' });
  assert.deepEqual(await off({ push: { kind: 'apns', token: 'abc' } }, lock, { expiresAt: Date.now() + 1000 }), { ok: false });
});

test('over HTTP: an agency sends, a real push request leaves, the phone reads', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'notify-'));
  const keys = await loadKeys(dir);
  assert.deepEqual(await loadKeys(dir), keys);
  const received = [];
  const pushService = createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      received.push({ headers: req.headers, body: Buffer.concat(chunks) });
      res.writeHead(201).end();
    });
  }).listen(0, '127.0.0.1');
  await new Promise((r) => pushService.once('listening', r));
  const pushOrigin = `http://127.0.0.1:${pushService.address().port}`;
  const lines = [];
  const service = new Service({ keys: Object.fromEntries(Object.entries(keys.agencies).map(([id, k]) => [id, k.jwk])), secret: keys.secret, push: pusher({ vapid: keys.vapid, subject: 'https://example.gov/contact', origins: [pushOrigin] }) });
  const server = createServer(handler({ service, keys, demo: true, log: (l) => lines.push(l) })).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  t.after(() => {
    server.close();
    pushService.close();
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const json = async (path, init) => {
    const response = await fetch(base + path, init);
    return { status: response.status, body: await response.json(), headers: response.headers };
  };

  const ua = createECDH('prime256v1');
  const auth = randomBytes(16);
  const deviceKey = await makeDeviceKey();
  const enrolled = await json('/v1/devices', { method: 'POST', body: JSON.stringify({ account: 'jordan', key: deviceKey.jwk, push: { kind: 'webpush', endpoint: `${pushOrigin}/push/abc`, keys: { p256dh: ua.generateKeys().toString('base64url'), auth: auth.toString('base64url') } } }) });
  assert.equal(enrolled.status, 201);
  assert.equal(enrolled.body.vapid_key, keys.vapid.publicKey);
  const phone = { authorization: `Bearer ${enrolled.body.token}`, 'content-type': 'application/json' };

  const demo = (await json('/demo/agencies')).body.agencies.find((a) => a.id === 'irs');
  const recipient = demo.recipients.find((r) => r.account === 'jordan').recipient;
  const irs = agencyClient({ base, agency: 'irs', privateJwk: demo.privateJwk });
  const sent = await irs.send({ recipient, template: 'refund-update', category: 'status', body: BODY, reference: 'case-42', idempotencyKey: 'http-key-1' });
  assert.equal(sent.state, 'accepted');
  for (let i = 0; i < 50 && !received.length; i++) await new Promise((r) => setTimeout(r, 20));
  assert.equal(received.length, 1);
  assert.equal(received[0].headers['content-encoding'], 'aes128gcm');
  assert.match(received[0].headers.authorization, /^vapid t=/);
  assert.deepEqual(JSON.parse(decrypt(received[0].body, ua.getPrivateKey(), auth)), { id: sent.id, from: 'IRS', text: 'An update about your refund', category: 'status' });

  const inbox = await json('/v1/device/inbox', { headers: phone });
  const [item] = inbox.body.notifications;
  const directory = (await json('/v1/directory')).body;
  const body = await open({ envelope: item.envelope, context: { agency: item.agency, recipient: item.recipient, category: item.category, template: item.template, device: enrolled.body.device_id }, privateKey: deviceKey.privateKey, agencyJwk: directory.agencies.find((a) => a.id === 'irs').key });
  assert.deepEqual(body, BODY);
  assert.equal((await json(`/v1/device/notifications/${sent.id}/ack`, { method: 'POST', headers: phone, body: JSON.stringify({ state: 'opened' }) })).status, 200);
  assert.equal((await irs.status(sent.id)).state, 'delivered');
  assert.equal((await irs.list('?reference=case-42')).notifications.length, 1);

  assert.equal((await json('/v1/notifications', { method: 'POST', headers: { 'idempotency-key': 'http-key-2' }, body: '{}' })).status, 401);
  assert.equal((await json('/v1/device/inbox')).status, 401);
  const plain = await json('/v1/notifications', { method: 'POST', headers: { authorization: `Bearer ${await assertion({ agency: 'irs', privateJwk: demo.privateJwk })}`, 'idempotency-key': 'http-key-3' }, body: JSON.stringify({ recipient, template: 'refund-update', envelopes: {}, text: MARKER }) });
  assert.deepEqual([plain.status, plain.body.error], [400, 'plaintext_refused']);
  assert.equal((await json('/v1/device/preferences', { method: 'PUT', headers: phone, body: JSON.stringify({ categories: { general: false } }) })).body.categories.general, false);
  const cors = await fetch(`${base}/v1/directory`, { headers: { origin: 'http://localhost:8081' } });
  assert.equal(cors.headers.get('access-control-allow-origin'), 'http://localhost:8081');
  assert.equal((await fetch(`${base}/v1/directory`, { headers: { origin: 'https://example.com' } })).headers.get('access-control-allow-origin'), null);
  assert.equal((await fetch(`${base}/notify/envelope.mjs`)).status, 200);
  for (const hidden of ['/notify/.data/keys.json', '/notify/server.mjs', '/app/../notify/.data/keys.json', '/notify/%2e%2e/README.md']) assert.equal((await fetch(base + hidden)).status, 404, hidden);
  assert.ok(!JSON.stringify([lines, readFileSync(join(dir, 'keys.json'), 'utf8')]).includes('1,284'));

  const closed = createServer(handler({ service, keys, demo: false })).listen(0, '127.0.0.1');
  await new Promise((r) => closed.once('listening', r));
  t.after(() => closed.close());
  assert.equal((await fetch(`http://127.0.0.1:${closed.address().port}/demo/agencies`)).status, 404);
});

test('with simulator mode on, a real phone token still goes to APNs and only the stand-in token goes to the simulator', async () => {
  const sent = [];
  const push = pusher({ vapid: null, apns: { topic: 'com.gsa.america' }, apnsSend: async (a) => (sent.push(a.token), { ok: true }), simulator: { simulator: 'none', topic: 'com.gsa.america', run: () => {} } });
  await push({ push: { kind: 'apns', token: 'a'.repeat(64) } }, { id: 'ntf_1', from: 'IRS', text: 'x', category: 'status' }, { expiresAt: Date.now() + 60000 });
  assert.deepEqual(sent, ['a'.repeat(64)]);
});
