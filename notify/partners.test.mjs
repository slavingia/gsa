import assert from 'node:assert/strict';
import { createPublicKey, generateKeyPairSync, verify } from 'node:crypto';
import { mkdtempSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { connect, createServer as createHttp2 } from 'node:http2';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { agencyClient, assertion, certificateAssertion } from './client.mjs';
import { AGENCIES, INTEGRATIONS, TRIAL } from './directory.mjs';
import { makeDeviceKey, makeSigningKey, open, seal } from './envelope.mjs';
import { fcmAccess, sendApns, sendFcm } from './native.mjs';
import { callWebhook, handler, loadKeys, persistence, pusher, serviceKeys } from './server.mjs';
import { lintTitle, Refused, Service, thumbprint } from './service.mjs';

const BODY = { title: 'Your application moved to the hiring manager', text: 'Nothing is needed from you now.' };
const LINE = { en: 'An update on your application', es: 'Una novedad sobre su solicitud' };
const USAJOBS = INTEGRATIONS.find((a) => a.id === 'usajobs');
const refused = (code) => (e) => e instanceof Refused && e.code === code;
const rsa = () => generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });

async function world(options = {}) {
  const signing = {};
  for (const a of AGENCIES) signing[a.id] = await makeSigningKey();
  const certs = Object.fromEntries(INTEGRATIONS.map((a) => [a.id, rsa()]));
  const clock = { at: Date.parse('2026-06-03T18:00:00Z') };
  const pushes = [];
  const service = new Service({
    keys: Object.fromEntries(Object.entries(signing).map(([id, k]) => [id, k.jwk])),
    certs: Object.fromEntries(Object.entries(certs).map(([id, k]) => [id, [k.publicKey]])),
    secret: 'test-secret',
    now: () => clock.at,
    push: async (device, lock) => {
      pushes.push(lock);
      return { ok: true };
    },
    ...options,
  });
  const key = await makeDeviceKey();
  const phone = service.enrol({ account: 'jordan', key: key.jwk, push: { kind: 'webpush', endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: 'x', auth: 'y' } } });
  const sealed = async (id, template, category, signer, account = 'jordan') => {
    const recipient = service.sub(id, account);
    return { recipient, template, envelopes: account === 'jordan' ? { [phone.device_id]: await seal({ body: BODY, context: { agency: id, recipient, category, template, device: phone.device_id }, deviceJwk: key.jwk, signingJwk: signer }) } : {} };
  };
  return { service, clock, pushes, signing, certs, key, phone, sealed, device: service.devices.get(phone.device_id) };
}

/** Bring USAJOBS from nothing to a service in trial mode with one template in review and Jordan as a test recipient. */
async function onboarded(w) {
  const usajobs = w.service.agencies.get('usajobs');
  const message = await makeSigningKey();
  w.service.enable(usajobs, { key: message.jwk });
  const proposal = w.service.proposeTemplate(usajobs, { name: 'application-update', category: 'status', title: LINE });
  w.service.setTesters(usajobs, [w.service.sub('usajobs', 'jordan')]);
  return { usajobs, message, proposal };
}

test('a lock-screen line is refused by a machine before a person is asked to read it', () => {
  assert.deepEqual(lintTitle(LINE), []);
  const problems = (en, es = LINE.es) => lintTitle({ en, es }).map((f) => `${f.language}: ${f.problem}`).join('\n');
  assert.match(problems('Your refund of $1,284 is ready'), /No numbers/);
  assert.match(problems('Your refund of $1,284 is ready'), /No amounts/);
  assert.match(problems('Go to irs.gov to see your letter'), /No links/);
  assert.match(problems('Hello ((first name)), a letter is ready'), /No placeholders/);
  assert.match(problems('Confirm your password to continue'), /never asks for a secret/);
  assert.match(problems('Act now or lose your benefits!'), /No exclamation/);
  assert.match(problems('A LETTER IS READY TO READ'), /Not in capitals/);
  assert.match(problems('Short'), /between 8 and 60/);
  assert.match(problems('A letter is ready', ''), /es: A line is needed/);
  assert.match(problems('A letter is ready', 'Su contraseña vence pronto'), /es: Leave out/);
});

test('any integration Login.gov already has turns notifications on with the certificate on file', async () => {
  const w = await world();
  const { service } = w;
  const auth = async (claims = {}) => `Bearer ${await certificateAssertion({ issuer: USAJOBS.issuer, privateKeyPem: w.certs.usajobs.privateKey, now: w.clock.at, ...claims })}`;
  const usajobs = service.authenticate(await auth());
  assert.equal(usajobs.id, 'usajobs');
  assert.throws(() => service.enabled(usajobs), refused('not_enabled'));
  assert.ok(!service.directory().some((a) => a.id === 'usajobs'));
  const stranger = rsa();
  assert.throws(() => service.authenticate(`Bearer x`), refused('no_assertion'));
  await assert.rejects(async () => service.authenticate(`Bearer ${await certificateAssertion({ issuer: USAJOBS.issuer, privateKeyPem: stranger.privateKey, now: w.clock.at })}`), refused('bad_signature'));
  await assert.rejects(async () => service.authenticate(`Bearer ${await certificateAssertion({ issuer: 'urn:gov:gsa:openidconnect.profiles:sp:sso:nobody:nothing', privateKeyPem: stranger.privateKey, now: w.clock.at })}`), refused('unknown_issuer'));

  const message = await makeSigningKey();
  assert.throws(() => service.enable(usajobs, { key: message.privateJwk }), refused('private_key'));
  const on = service.enable(usajobs, { key: message.jwk });
  assert.deepEqual([on.enabled, on.mode, on.templates.length, on.keys[0].kid], [true, 'trial', 0, thumbprint(message.jwk)]);
  // From here the message key signs in too, so the certificate's private key can stay where sign-in keeps it.
  assert.equal(service.authenticate(`Bearer ${await assertion({ agency: 'usajobs', privateJwk: message.privateJwk, now: w.clock.at })}`).id, 'usajobs');
  assert.deepEqual(service.directory().find((a) => a.id === 'usajobs').templates, {});
});

test('trial mode reaches only test recipients, and a person at Login.gov lets a service send to everyone', async () => {
  const w = await world();
  const { service } = w;
  const { usajobs, message, proposal } = await onboarded(w);
  assert.equal(proposal.state, 'in_review');
  assert.throws(() => service.proposeTemplate(usajobs, { name: 'pay-now', category: 'status', title: { en: 'Pay now to keep your account', es: LINE.es } }), (e) => refused('template_refused')(e) && e.extra.findings.length > 0);
  assert.throws(() => service.proposeTemplate(usajobs, { name: 'alert', category: 'security', title: LINE }), refused('bad_template'));
  assert.throws(() => service.setTesters(usajobs, ['not-a-person']), refused('unknown_recipient'));
  assert.throws(() => service.setTesters(usajobs, Array(TRIAL.recipients + 1).fill(service.sub('usajobs', 'jordan'))), refused('bad_test_recipients'));

  // A template in review can be tried on a test recipient, and the line it proposes is what the lock screen shows.
  const test1 = service.send(usajobs, 'trial-key-1', await w.sealed('usajobs', 'application-update', 'status', message.privateJwk));
  assert.deepEqual([test1.state, test1.test, test1.template_version], ['accepted', true, `review:${proposal.id}`]);
  await service.tick();
  assert.deepEqual(w.pushes[0], { id: test1.id, from: 'USAJOBS', text: LINE.en, category: 'status' });
  const [item] = service.inbox(w.device).notifications;
  const context = { agency: 'usajobs', recipient: item.recipient, category: 'status', template: 'application-update', device: w.phone.device_id };
  assert.deepEqual(await open({ envelope: item.envelope, context, privateKey: w.key.privateKey, agencyJwk: service.directory().find((a) => a.id === 'usajobs').key }), BODY);
  assert.throws(() => service.send(usajobs, 'trial-key-2', { recipient: service.sub('usajobs', 'casey'), template: 'application-update', envelopes: {} }), refused('trial_mode'));

  assert.throws(() => service.requestLive(usajobs, { fallback: 'We also send an email to the address on the application.' }), refused('not_ready'));
  assert.throws(() => service.decideTemplate('sam-okafor', 'usajobs', proposal.id, { approve: false }), refused('no_note'));
  assert.equal(service.queue().templates.length, 1);
  assert.equal(service.decideTemplate('sam-okafor', 'usajobs', proposal.id, { approve: true }).state, 'approved');
  assert.deepEqual(service.directory().find((a) => a.id === 'usajobs').templates, { 'application-update': { category: 'status', title: LINE } });
  assert.throws(() => service.send(usajobs, 'trial-key-3', { recipient: service.sub('usajobs', 'casey'), template: 'application-update', envelopes: {} }), refused('trial_mode'));

  assert.throws(() => service.requestLive(usajobs, {}), refused('no_fallback'));
  assert.equal(service.requestLive(usajobs, { fallback: 'We also send an email to the address on the application.' }).go_live.state, 'in_review');
  assert.equal(service.queue().go_live[0].integration, 'usajobs');
  assert.equal(service.decideLive('sam-okafor', 'usajobs', { approve: true }).mode, 'live');
  const live = service.send(usajobs, 'live-key-1', { recipient: service.sub('usajobs', 'casey'), template: 'application-update', envelopes: {} });
  assert.deepEqual([live.state, live.test, live.template_version], ['accepted', undefined, 1]);
  assert.deepEqual(service.auditFor(usajobs).map((e) => e.action).filter((a) => /template|live|enabled/.test(a)), ['enabled', 'template_proposed', 'template_approved', 'go_live_requested', 'went_live']);
  assert.ok(service.auditFor(usajobs).some((e) => e.actor === 'login.gov'));
});

test('trial mode sends at most fifty a day', async () => {
  const w = await world({ quotas: { security: 20, action_required: 3, status: 1000, general: 1 } });
  const { usajobs } = await onboarded(w);
  const recipient = w.service.sub('usajobs', 'jordan');
  for (let i = 0; i < TRIAL.perDay; i++) w.service.send(usajobs, `trial-day-${i}`, { recipient, template: 'application-update', envelopes: {} });
  assert.throws(() => w.service.send(usajobs, 'trial-day-over', { recipient, template: 'application-update', envelopes: {} }), (e) => refused('trial_limit')(e) && e.extra.retry_after > 0);
});

test('two integrations of one agency reach a person by the same identifier, and others do not', async () => {
  const { service } = await world();
  assert.equal(service.sub('irs', 'jordan'), service.sub('irs-direct-pay', 'jordan'));
  assert.notEqual(service.sub('irs', 'jordan'), service.sub('usajobs', 'jordan'));
  assert.throws(() => service.accountFor(service.agencies.get('usajobs'), service.sub('irs', 'jordan')), refused('unknown_recipient'));
});

test('a new version of a template waits for review while the live one keeps sending', async () => {
  const w = await world();
  const { service } = w;
  const irs = service.agencies.get('irs');
  const before = service.send(irs, 'version-key-1', await w.sealed('irs', 'refund-update', 'status', w.signing.irs.privateJwk));
  const proposal = service.proposeTemplate(irs, { name: 'refund-update', category: 'status', title: { en: 'News about your refund', es: 'Noticias sobre su reembolso' } });
  assert.equal(proposal.replaces_version, 1);
  const during = service.send(irs, 'version-key-2', { recipient: service.sub('irs', 'casey'), template: 'refund-update', envelopes: {} });
  assert.equal(during.template_version, 1);
  service.decideTemplate('sam-okafor', 'irs', proposal.id, { approve: true });
  await service.tick();
  assert.equal(w.pushes[0].text, 'An update about your refund');
  assert.equal(before.template_version, 1);
  w.clock.at += 1000;
  const after = service.send(irs, 'version-key-3', await w.sealed('irs', 'refund-update', 'status', w.signing.irs.privateJwk));
  assert.equal(after.template_version, 2);
  await service.tick();
  assert.equal(w.pushes[1].text, 'News about your refund');
});

test('a key is rotated with both in use, and a retired key still opens what it signed', async () => {
  const w = await world();
  const { service } = w;
  const irs = service.agencies.get('irs');
  const old = w.signing.irs;
  const next = await makeSigningKey();
  const bearer = async (key, kid) => {
    const token = await assertion({ agency: 'irs', privateJwk: key.privateJwk, now: w.clock.at });
    if (!kid) return `Bearer ${token}`;
    return `Bearer ${token}`;
  };
  assert.throws(() => service.retireKey(irs, thumbprint(old.jwk)), refused('last_key'));
  await assert.rejects(async () => service.authenticate(await bearer(next)), refused('bad_signature'));
  const added = service.addKey(irs, next.jwk);
  assert.equal(added.kid, thumbprint(next.jwk));
  assert.throws(() => service.addKey(irs, next.jwk), refused('key_exists'));
  assert.equal(service.authenticate(await bearer(old)).id, 'irs');
  assert.equal(service.authenticate(await bearer(next)).id, 'irs');

  const sent = service.send(irs, 'rotate-key-1', await w.sealed('irs', 'refund-update', 'status', old.privateJwk));
  await service.tick();
  service.retireKey(irs, thumbprint(old.jwk));
  await assert.rejects(async () => service.authenticate(await bearer(old)), refused('bad_signature'));
  const listed = service.directory().find((a) => a.id === 'irs');
  assert.deepEqual(listed.key, next.jwk);
  assert.deepEqual(listed.keys.map((k) => [k.kid, !!k.retired_at]), [[thumbprint(old.jwk), true], [thumbprint(next.jwk), false]]);
  const [item] = service.inbox(w.device).notifications;
  assert.equal(item.id, sent.id);
  const context = { agency: 'irs', recipient: item.recipient, category: 'status', template: 'refund-update', device: w.phone.device_id };
  await assert.rejects(open({ envelope: item.envelope, context, privateKey: w.key.privateKey, agencyJwk: listed.key }), /signature/);
  assert.deepEqual(await open({ envelope: item.envelope, context, privateKey: w.key.privateKey, agencyJwk: listed.keys[0].key }), BODY);
  w.clock.at += 31 * 86400000;
  assert.deepEqual(service.directory().find((a) => a.id === 'irs').keys.map((k) => k.kid), [thumbprint(next.jwk)]);
});

test('Login.gov can pause a template or an integration, and what was waiting is not sent', async () => {
  const w = await world();
  const { service } = w;
  const irs = service.agencies.get('irs');
  const later = service.send(irs, 'pause-key-1', { ...(await w.sealed('irs', 'refund-update', 'status', w.signing.irs.privateJwk)), send_at: new Date(w.clock.at + 3600000).toISOString() });
  service.suspend('sam-okafor', 'irs', { template: 'refund-update' });
  assert.equal(service.status(irs, later.id).state, 'cancelled');
  assert.throws(() => service.send(irs, 'pause-key-2', { recipient: service.sub('irs', 'jordan'), template: 'refund-update', envelopes: {} }), refused('unknown_template'));
  assert.ok(!('refund-update' in service.directory().find((a) => a.id === 'irs').templates));
  assert.equal(service.send(irs, 'pause-key-3', { recipient: service.sub('irs', 'jordan'), template: 'letter-ready', envelopes: {} }).state, 'accepted');
  service.suspend('sam-okafor', 'irs', {});
  await assert.rejects(async () => service.authenticate(`Bearer ${await assertion({ agency: 'irs', privateJwk: w.signing.irs.privateJwk, now: w.clock.at })}`), refused('suspended'));
  assert.ok(!service.directory().some((a) => a.id === 'irs'));
  await service.tick();
  assert.equal(w.pushes.length, 0);
  service.suspend('sam-okafor', 'irs', { suspended: false });
  assert.ok(service.directory().some((a) => a.id === 'irs'));
  assert.throws(() => service.suspend('sam-okafor', 'login', {}), refused('security'));
});

test('the log an agency reads does not say a notice was opened unless its template has a receipt', async () => {
  const w = await world();
  const { service } = w;
  for (const [id, template, category] of [['irs', 'refund-update', 'status'], ['va', 'appointment-soon', 'action_required']]) {
    const agency = service.agencies.get(id);
    const sent = service.send(agency, `open-key-${id}`, await w.sealed(id, template, category, w.signing[id].privateJwk));
    await service.tick();
    service.ack(w.device, sent.id, 'delivered');
    service.ack(w.device, sent.id, 'opened');
  }
  const actions = (id) => service.auditFor(service.agencies.get(id)).map((e) => e.action);
  assert.deepEqual(actions('irs'), ['send', 'sent', 'pushed', 'delivered']);
  assert.deepEqual(actions('va'), ['send', 'sent', 'pushed', 'delivered', 'opened']);
  assert.ok(!JSON.stringify(service.auditFor(service.agencies.get('irs'))).includes('opened'));
});

test('usage is counted by month and nothing is charged', async () => {
  const w = await world();
  const { service } = w;
  const irs = service.agencies.get('irs');
  service.send(irs, 'usage-key-1', await w.sealed('irs', 'refund-update', 'status', w.signing.irs.privateJwk));
  service.send(irs, 'usage-key-2', { recipient: service.sub('irs', 'casey'), template: 'payment-date', envelopes: {} });
  await service.tick();
  service.ack(w.device, service.inbox(w.device).notifications[0].id, 'delivered');
  const usage = service.usageFor(irs);
  assert.deepEqual(usage.months, [{ month: '2026-06', sent: 2, reached_a_phone: 1, undelivered: 1, cancelled: 0, by_category: { status: 1, action_required: 1 } }]);
  assert.deepEqual([usage.charge.amount, usage.charge.currency], ['0.00', 'USD']);
  assert.deepEqual(service.usageFor(service.agencies.get('state')).months, []);
});

test('a restart loses nothing: phones, switches, sealed notices, templates, keys and the chain of the log', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'notify-state-'));
  const keys = await loadKeys(dir);
  assert.ok(keys.integrations.usajobs.publicKey.includes('BEGIN PUBLIC KEY'));
  const clock = { at: Date.parse('2026-06-03T18:00:00Z') };
  const make = () => {
    let store = null;
    const service = new Service({ ...serviceKeys(keys), now: () => clock.at, audit: (e) => store.audit(e) });
    store = persistence(dir, service);
    return { service, store };
  };
  const first = make();
  assert.equal(first.store.restored, false);
  const key = await makeDeviceKey();
  const phone = first.service.enrol({ account: 'jordan', key: key.jwk });
  const device = first.service.devices.get(phone.device_id);
  first.service.setPrefs(device, { agencies: { state: false }, quiet: { on: true } });
  const irs = first.service.agencies.get('irs');
  const recipient = first.service.sub('irs', 'jordan');
  const envelope = await seal({ body: BODY, context: { agency: 'irs', recipient, category: 'status', template: 'refund-update', device: phone.device_id }, deviceJwk: key.jwk, signingJwk: keys.agencies.irs.privateJwk });
  const sent = first.service.send(irs, 'restart-key-1', { recipient, template: 'refund-update', envelopes: { [phone.device_id]: envelope } });
  const extra = await makeSigningKey();
  first.service.addKey(irs, extra.jwk);
  const usajobs = first.service.agencies.get('usajobs');
  first.service.enable(usajobs, { key: (await makeSigningKey()).jwk });
  const proposal = first.service.proposeTemplate(usajobs, { name: 'application-update', category: 'status', title: LINE });
  first.store.save();
  const saved = readFileSync(join(dir, 'state.json'), 'utf8');
  assert.ok(!saved.includes(BODY.title) && !saved.includes(phone.token));

  const second = make();
  assert.equal(second.store.restored, true);
  const { service } = second;
  const again = service.device(`Bearer ${phone.token}`);
  assert.equal(again.id, phone.device_id);
  assert.deepEqual([service.prefsOf('jordan').agencies.state, service.prefsOf('jordan').quiet.on], [false, true]);
  assert.equal(service.status(service.agencies.get('irs'), sent.id).state, 'accepted');
  assert.equal(service.send(service.agencies.get('irs'), 'restart-key-1', { recipient, template: 'refund-update', envelopes: { [phone.device_id]: envelope } }).replayed, true);
  assert.equal(service.agencies.get('irs').keys.length, 2);
  assert.deepEqual([service.agencies.get('usajobs').enabled, service.queue().templates[0].id], [true, proposal.id]);
  clock.at = Date.parse('2026-06-04T15:00:00Z');
  await service.tick();
  assert.equal(service.inbox(again).notifications[0].id, sent.id);
  const trail = readFileSync(join(dir, 'audit.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.ok(trail.length > first.service.entries.length);
  trail.forEach((entry, i) => {
    assert.equal(entry.seq, i + 1);
    assert.equal(entry.prev, i ? trail[i - 1].hash : '0'.repeat(64));
  });
  assert.ok(service.auditFor(service.agencies.get('irs')).some((e) => e.action === 'send'));
});

test('a notification goes to Apple over HTTP/2 with a signed provider token, and a dead token is dropped', async (t) => {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256', privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
  const seen = [];
  const apple = createHttp2();
  apple.on('stream', (stream, headers) => {
    const chunks = [];
    stream.on('data', (c) => chunks.push(c));
    stream.on('end', () => {
      seen.push({ headers, body: JSON.parse(Buffer.concat(chunks)) });
      const gone = headers[':path'].endsWith('/dead');
      stream.respond({ ':status': gone ? 410 : 200, 'content-type': 'application/json' });
      stream.end(gone ? JSON.stringify({ reason: 'Unregistered' }) : '');
    });
  });
  await new Promise((r) => apple.listen(0, '127.0.0.1', r));
  t.after(() => apple.close());
  const config = { key: privateKey, keyId: 'ABC123DEFG', teamId: 'TEAM123456', topic: 'gov.login.app', origin: `http://127.0.0.1:${apple.address().port}` };
  const lock = { id: 'ntf_1', from: 'IRS', text: 'An update about your refund', category: 'status' };
  const push = pusher({ vapid: null, subject: 'x', apns: config, connect });
  assert.deepEqual(await push({ push: { kind: 'apns', token: 'a1b2' } }, lock, { expiresAt: 2000000 }), { status: 200, ok: true, gone: false });
  const [{ headers, body }] = seen;
  assert.deepEqual([headers[':method'], headers[':path'], headers['apns-topic'], headers['apns-push-type'], headers['apns-expiration'], headers['apns-collapse-id']], ['POST', '/3/device/a1b2', 'gov.login.app', 'alert', '2000', 'ntf_1']);
  const [head, claims, signature] = headers.authorization.replace('bearer ', '').split('.');
  assert.deepEqual(JSON.parse(Buffer.from(head, 'base64url')), { alg: 'ES256', kid: 'ABC123DEFG' });
  assert.equal(JSON.parse(Buffer.from(claims, 'base64url')).iss, 'TEAM123456');
  assert.ok(verify('sha256', Buffer.from(`${head}.${claims}`), { key: createPublicKey(publicKey), dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url')));
  assert.deepEqual(body, { aps: { alert: { title: 'IRS', body: 'An update about your refund' }, sound: 'default', 'thread-id': 'status', 'interruption-level': 'active' }, id: 'ntf_1', category: 'status' });
  assert.deepEqual(await sendApns({ token: 'dead', lock, expiresAt: 2000000, config, connect }), { status: 410, ok: false, gone: true });
  assert.deepEqual(await pusher({ vapid: null, subject: 'x' })({ push: { kind: 'apns', token: 'a1b2' } }, lock, { expiresAt: 1 }), { ok: false });
});

test('a notification goes to Google with a token traded for a service account’s signature', async () => {
  const pair = rsa();
  const account = { client_email: 'notify@login-app.iam.gserviceaccount.com', private_key: pair.privateKey, token_uri: 'https://oauth2.example/token', project_id: 'login-app' };
  const calls = [];
  const fetcher = async (url, init) => {
    calls.push({ url: String(url), init });
    if (String(url) === account.token_uri) return new Response(JSON.stringify({ access_token: 'ya29.sample', expires_in: 3600 }), { status: 200 });
    if (JSON.parse(init.body).message.token === 'dead') return new Response(JSON.stringify({ error: { status: 'NOT_FOUND', details: [{ errorCode: 'UNREGISTERED' }] } }), { status: 404 });
    return new Response(JSON.stringify({ name: 'projects/login-app/messages/1' }), { status: 200 });
  };
  const lock = { id: 'ntf_1', from: 'Login.gov', text: 'You have a new message', category: 'status' };
  const access = fcmAccess({ account, fetcher });
  const config = { project: 'login-app' };
  assert.deepEqual(await sendFcm({ token: 't1', lock, expiresAt: Date.now() + 60000, config, access, fetcher }), { status: 200, ok: true, gone: false });
  assert.deepEqual(await sendFcm({ token: 'dead', lock, expiresAt: Date.now() + 60000, config, access, fetcher }), { status: 404, ok: false, gone: true });
  assert.equal(calls.filter((c) => c.url === account.token_uri).length, 1);
  const grant = new URLSearchParams(calls[0].init.body);
  const [head, claims, signature] = grant.get('assertion').split('.');
  assert.ok(verify('sha256', Buffer.from(`${head}.${claims}`), createPublicKey(pair.publicKey), Buffer.from(signature, 'base64url')));
  assert.equal(JSON.parse(Buffer.from(claims, 'base64url')).scope, 'https://www.googleapis.com/auth/firebase.messaging');
  assert.equal(calls[1].url, 'https://fcm.googleapis.com/v1/projects/login-app/messages:send');
  assert.equal(calls[1].init.headers.authorization, 'Bearer ya29.sample');
  assert.deepEqual(JSON.parse(calls[1].init.body).message.notification, { title: 'Login.gov', body: 'You have a new message' });
});

test('a webhook is tried again when the agency’s server is down or busy, and not when it refuses', async () => {
  const answers = [503, 429, 200];
  let calls = 0;
  const fetcher = async () => new Response('', { status: answers[calls++] });
  assert.equal(await callWebhook('https://agency.example/hook', '{}', 't=1,v1=x', { fetcher, waits: [1, 1, 1] }), 200);
  assert.equal(calls, 3);
  calls = 0;
  answers.splice(0, 3, 400);
  assert.equal(await callWebhook('https://agency.example/hook', '{}', 't=1,v1=x', { fetcher, waits: [1, 1, 1] }), 400);
  assert.equal(calls, 1);
});

test('over HTTP: USAJOBS onboards with its certificate, staff use the console, and only a reviewer decides', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'notify-console-'));
  const keys = await loadKeys(dir);
  const service = new Service({ ...serviceKeys(keys) });
  const server = createServer(handler({ service, keys, demo: true, adminToken: 'a-long-reviewer-token' })).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  const json = async (path, { token, ...init } = {}) => {
    const response = await fetch(base + path, { ...init, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), 'content-type': 'application/json' }, body: init.body ? JSON.stringify(init.body) : undefined });
    return { status: response.status, body: await response.json() };
  };

  const demo = (await json('/demo/integrations')).body.integrations.find((a) => a.id === 'usajobs');
  const byCertificate = agencyClient({ base, agency: 'usajobs', issuer: demo.issuer, privateKeyPem: demo.privateKeyPem });
  assert.equal((await byCertificate.service()).enabled, false);
  await assert.rejects(byCertificate.usage(), (e) => e.status === 403 && e.code === 'not_enabled');
  const message = await makeSigningKey();
  assert.equal((await byCertificate.enable(message.jwk)).mode, 'trial');
  const usajobs = agencyClient({ base, agency: 'usajobs', privateJwk: message.privateJwk });
  const proposal = await usajobs.proposeTemplate({ name: 'application-update', category: 'status', title: LINE });
  await assert.rejects(usajobs.proposeTemplate({ name: 'x1', category: 'status', title: LINE }), (e) => e.code === 'bad_template');
  const jordan = demo.recipients.find((r) => r.account === 'jordan').recipient;
  await usajobs.testRecipients([jordan]);
  const deviceKey = await makeDeviceKey();
  const enrolled = await json('/v1/devices', { method: 'POST', body: { account: 'jordan', key: deviceKey.jwk } });
  const sent = await usajobs.send({ recipient: jordan, template: 'application-update', category: 'status', body: BODY });
  assert.equal(sent.test, true);
  const inbox = await json('/v1/device/inbox', { token: enrolled.body.token });
  assert.equal(inbox.body.notifications[0].title, LINE.en);

  assert.equal((await json('/console/api/staff')).body.staff.length, 7);
  const priya = (await json('/console/api/session', { method: 'POST', body: { staff: 'priya-nair' } })).body;
  assert.deepEqual(priya.integrations, [{ id: 'usajobs', name: 'USAJOBS', enabled: true, mode: 'trial' }]);
  const page = await json('/console/api/integrations/usajobs', { token: priya.token });
  assert.deepEqual([page.status, page.body.proposals[0].id, page.body.usage.charge.amount, page.body.notifications[0].id], [200, proposal.id, '0.00', sent.id]);
  assert.equal((await json('/console/api/integrations/irs', { token: priya.token })).status, 403);
  assert.equal((await json('/console/api/integrations/usajobs')).status, 401);
  assert.equal((await json('/admin/v1/queue', { token: priya.token })).status, 403);
  assert.equal((await json(`/admin/v1/integrations/usajobs/templates/${proposal.id}`, { method: 'POST', token: priya.token, body: { approve: true } })).status, 403);

  const sam = (await json('/console/api/session', { method: 'POST', body: { staff: 'sam-okafor' } })).body;
  assert.equal((await json('/admin/v1/queue', { token: sam.token })).body.templates[0].id, proposal.id);
  assert.equal((await json(`/admin/v1/integrations/usajobs/templates/${proposal.id}`, { method: 'POST', token: sam.token, body: { approve: true } })).body.state, 'approved');
  assert.equal((await json('/console/api/integrations/usajobs/go-live', { method: 'POST', token: priya.token, body: { fallback: 'We also email the address on the application.' } })).body.go_live.state, 'in_review');
  assert.equal((await json('/admin/v1/integrations/usajobs/go-live', { method: 'POST', token: 'a-long-reviewer-token', body: { approve: true } })).body.mode, 'live');
  assert.equal((await json('/admin/v1/queue', { token: 'a-wrong-reviewer-token' })).status, 401);
  const casey = demo.recipients.find((r) => r.account === 'casey').recipient;
  assert.equal((await usajobs.send({ recipient: casey, template: 'application-update', category: 'status', body: BODY })).state, 'accepted');
  assert.ok((await json('/v1/directory')).body.agencies.some((a) => a.id === 'usajobs' && a.keys.length === 1));
  assert.equal((await fetch(`${base}/console/`)).status, 200);

  const closed = createServer(handler({ service, keys, demo: false })).listen(0, '127.0.0.1');
  await new Promise((r) => closed.once('listening', r));
  t.after(() => closed.close());
  const shut = `http://127.0.0.1:${closed.address().port}`;
  for (const path of ['/demo/integrations', '/console/api/integrations/usajobs']) assert.equal((await fetch(shut + path)).status, 404, path);
  assert.equal((await fetch(`${shut}/console/api/session`, { method: 'POST', body: '{"staff":"sam-okafor"}' })).status, 404);
  assert.equal((await fetch(`${shut}/admin/v1/queue`)).status, 401);
  assert.deepEqual((await (await fetch(`${shut}/console/api/staff`)).json()).staff, []);
});
