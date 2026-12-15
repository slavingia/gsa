import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { mkdtempSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { agencyClient } from './client.mjs';
import { AGENCIES, THREADS } from './directory.mjs';
import { importBoxKey, makeBoxKey, makeDeviceKey, makeSigningKey, open, replyContext, seal } from './envelope.mjs';
import { handler, loadKeys } from './server.mjs';
import { Refused, Service } from './service.mjs';

const DAY = 86400000;
const ASKED = 'Which address should we mail your new passport to?';
const SAID = 'The Ogden one, 68 Elkstone Dr';
const QUESTION = { title: 'One question before we mail it', text: ASKED };
const refused = (code) => (e) => e instanceof Refused && e.code === code;

async function world(options = {}) {
  const signing = {};
  const boxes = {};
  for (const a of AGENCIES) {
    signing[a.id] = await makeSigningKey();
    boxes[a.id] = await makeBoxKey();
  }
  const clock = { at: Date.parse('2026-06-03T18:00:00Z') };
  const pushes = [];
  const hooks = [];
  const audit = [];
  const service = new Service({
    keys: Object.fromEntries(Object.entries(signing).map(([id, k]) => [id, k.jwk])),
    boxes: Object.fromEntries(Object.entries(boxes).map(([id, k]) => [id, k.jwk])),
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
  const pen = await makeSigningKey();
  const phone = service.enrol({ account: 'jordan', key: key.jwk, signing_key: pen.jwk, push: { kind: 'webpush', endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: 'x', auth: 'y' } } });
  const device = service.devices.get(phone.device_id);
  const agency = (id) => service.agencies.get(id);
  let n = 0;
  const say = async (id, thread, template = 'question', body = QUESTION) => {
    const recipient = service.sub(id, 'jordan');
    const category = agency(id).templates[template].category;
    const envelope = await seal({ body, context: { agency: id, recipient, category, template, device: device.id, thread: thread.id }, deviceJwk: key.jwk, signingJwk: signing[id].privateJwk });
    const sent = service.send(agency(id), `say-key-${++n}`, { recipient, template, thread: thread.id, envelopes: { [device.id]: envelope } });
    await service.tick();
    return sent;
  };
  const started = async (id = 'state') => {
    const thread = service.openThread(agency(id), `open-key-${++n}`, { recipient: service.sub(id, 'jordan'), reference: 'case-7' });
    const first = await say(id, thread);
    return { thread, first };
  };
  const written = (id, thread, text = SAID, from = device, signer = pen) =>
    seal({ body: { text, n: 1 }, context: replyContext({ agency: id, recipient: service.sub(id, 'jordan'), device: from.id, thread: thread.id }), deviceJwk: boxes[id].jwk, signingJwk: signer.privateJwk });
  return { service, clock, pushes, hooks, audit, signing, boxes, key, pen, phone, device, agency, say, started, written };
}

test('an agency asks, the person answers sealed to the agency, and the agency writes back', async () => {
  const w = await world();
  const state = w.agency('state');
  const { thread, first } = await w.started();
  assert.match(thread.id, /^thr_[0-9a-f]{32}$/);
  assert.equal(thread.state, 'open');
  assert.equal(first.thread, thread.id);
  assert.deepEqual(w.pushes.at(-1).lock, { id: first.id, from: 'State Department', text: 'A question about your application', category: 'action_required' });

  const [item] = w.service.inbox(w.device).notifications;
  assert.equal(item.thread, thread.id);
  const context = { agency: 'state', recipient: item.recipient, category: item.category, template: item.template, device: w.device.id };
  assert.deepEqual(await open({ envelope: item.envelope, context: { ...context, thread: thread.id }, privateKey: w.key.privateKey, agencyJwk: state.key }), QUESTION);
  await assert.rejects(open({ envelope: item.envelope, context, privateKey: w.key.privateKey, agencyJwk: state.key }), /signature/);
  await assert.rejects(open({ envelope: item.envelope, context: { ...context, thread: 'thr_other' }, privateKey: w.key.privateKey, agencyJwk: state.key }), /signature/);

  const mine = w.service.myThreads(w.device).threads;
  assert.deepEqual(mine, [{ id: thread.id, agency: 'state', recipient: item.recipient, state: 'open', replies: [] }]);
  const reply = await w.service.reply(w.device, thread.id, { envelope: await w.written('state', thread) });
  assert.equal(reply.state, 'sent');
  assert.equal(w.service.thread(state, thread.id).awaiting_you, true);

  const { replies } = w.service.waiting(state);
  assert.equal(replies.length, 1);
  assert.deepEqual([replies[0].thread, replies[0].device, replies[0].recipient], [thread.id, w.device.id, item.recipient]);
  const opened = await open({ envelope: replies[0].envelope, context: replyContext({ agency: 'state', ...replies[0] }), privateKey: await importBoxKey(w.boxes.state.privateJwk), agencyJwk: replies[0].signing_key });
  assert.deepEqual(opened, { text: SAID, n: 1 });
  await assert.rejects(open({ envelope: replies[0].envelope, context: replyContext({ agency: 'state', ...replies[0] }), privateKey: await importBoxKey(w.boxes.irs.privateJwk), agencyJwk: replies[0].signing_key }));
  assert.deepEqual(w.service.waiting(w.agency('irs')).replies, []);

  assert.deepEqual(w.service.received(state, reply.id), { id: reply.id, state: 'received' });
  assert.deepEqual(w.service.waiting(state).replies, []);
  assert.equal(w.service.replies.get(reply.id).envelope, null);
  assert.equal(w.service.myThreads(w.device).threads[0].replies[0].state, 'received');
  assert.throws(() => w.service.received(w.agency('irs'), reply.id), refused('not_found'));

  const answer = await w.say('state', thread, 'answer', { title: 'Thanks', text: 'We’ll mail it to Ogden.' });
  assert.equal(answer.thread, thread.id);
  const view = w.service.thread(state, thread.id);
  assert.deepEqual(view.messages.map((m) => [m.from, m.state]), [['agency', 'sent'], ['person', 'received'], ['agency', 'sent']]);
  assert.equal(view.awaiting_you, false);
  assert.equal(view.reference, 'case-7');
  assert.equal(w.service.listThreads(state, { reference: 'case-7' }).length, 1);
  assert.equal(w.service.listThreads(w.agency('irs')).length, 0);

  assert.equal(w.service.closeThread(state, thread.id).state, 'closed');
  assert.equal(w.service.myThreads(w.device).threads[0].state, 'closed');
  await assert.rejects(w.service.reply(w.device, thread.id, { envelope: await w.written('state', thread) }), refused('thread_closed'));
  await assert.rejects(w.say('state', thread), refused('thread_closed'));
});

test('the words of a reply are never stored in the clear, logged or sent to a webhook', async () => {
  const w = await world();
  const state = w.agency('state');
  const hook = w.service.setWebhook(state, 'https://travel.state.gov/hooks/login');
  const { thread } = await w.started();
  const envelope = await w.written('state', thread);
  const reply = await w.service.reply(w.device, thread.id, { envelope });
  const everything = JSON.stringify([w.audit, w.hooks, w.pushes, w.service.entries, [...w.service.replies.values()], [...w.service.threads.values()], [...w.service.notices.values()], w.service.auditFor(state)]);
  for (const word of ['Ogden', 'Elkstone', 'mail your new passport', 'One question']) assert.ok(!everything.includes(word), word);

  const event = w.hooks.map((h) => ({ ...h, event: JSON.parse(h.body) })).find((h) => h.event.type === 'thread.reply');
  assert.deepEqual(event.event.reply, { id: reply.id, thread: thread.id, recipient: thread.recipient, device: w.device.id, signing_key: w.pen.jwk, sent_at: reply.sent_at, envelope });
  const [, t, v1] = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(event.signature);
  assert.equal(v1, createHmac('sha256', hook.secret).update(`${t}.${event.body}`).digest('hex'));

  const logged = w.service.auditFor(state).filter((e) => e.thread === thread.id).map((e) => [e.actor, e.action]);
  assert.deepEqual(logged.filter(([, action]) => ['thread_opened', 'reply'].includes(action)), [['agency:state', 'thread_opened'], ['recipient', 'reply']]);
  assert.ok(!JSON.stringify(w.service.auditFor(state)).includes(w.device.id));
  let prev = '0'.repeat(64);
  for (const e of w.service.entries) {
    assert.equal(e.prev, prev);
    prev = e.hash;
  }
});

test('a reply is refused unless this phone signed it for this open conversation', async () => {
  const w = await world();
  const { thread } = await w.started();
  const { thread: other } = await w.started('utah-dws');
  await assert.rejects(w.service.reply(w.device, thread.id, { envelope: await w.written('state', thread), text: SAID }), refused('plaintext_refused'));
  await assert.rejects(w.service.reply(w.device, thread.id, {}), refused('bad_envelope'));
  await assert.rejects(w.service.reply(w.device, thread.id, { envelope: await w.written('utah-dws', other) }), refused('bad_signature'));
  const forger = await makeSigningKey();
  await assert.rejects(w.service.reply(w.device, thread.id, { envelope: await w.written('state', thread, SAID, w.device, forger) }), refused('bad_signature'));

  const caseyKey = await makeDeviceKey();
  const caseyPen = await makeSigningKey();
  const casey = w.service.devices.get(w.service.enrol({ account: 'casey', key: caseyKey.jwk, signing_key: caseyPen.jwk }).device_id);
  await assert.rejects(w.service.reply(casey, thread.id, { envelope: await w.written('state', thread, SAID, casey, caseyPen) }), refused('not_found'));
  assert.deepEqual(w.service.myThreads(casey).threads, []);

  const old = w.service.devices.get(w.service.enrol({ account: 'jordan', key: (await makeDeviceKey()).jwk }).device_id);
  await assert.rejects(w.service.reply(old, thread.id, { envelope: await w.written('state', thread, SAID, old) }), refused('no_signing_key'));

  for (let i = 0; i < THREADS.waiting; i++) await w.service.reply(w.device, thread.id, { envelope: await w.written('state', thread) });
  await assert.rejects(w.service.reply(w.device, thread.id, { envelope: await w.written('state', thread) }), refused('too_many_waiting'));
});

test('only an agency the person has signed in to can open a conversation, and only with a key for replies', async () => {
  const w = await world();
  const state = w.agency('state');
  assert.throws(() => w.service.openThread(state, 'open-key-a', { recipient: w.service.sub('irs', 'jordan') }), refused('unknown_recipient'));
  assert.throws(() => w.service.openThread(state, 'open-key-b', { recipient: w.service.sub('state', 'jordan'), subject: 'Your passport' }), refused('plaintext_refused'));
  assert.throws(() => w.service.openThread(state, 'open-key-c', { recipient: w.service.sub('state', 'jordan'), reference: 'Jordan Rivera' }), refused('bad_reference'));
  const first = w.service.openThread(state, 'open-key-d', { recipient: w.service.sub('state', 'jordan') });
  assert.deepEqual(w.service.openThread(state, 'open-key-d', { recipient: w.service.sub('state', 'jordan') }), { ...first, replayed: true });
  assert.throws(() => w.service.thread(w.agency('irs'), first.id), refused('not_found'));
  assert.deepEqual(w.service.myThreads(w.device).threads, []);
  await assert.rejects(w.service.reply(w.device, first.id, { envelope: await w.written('state', first) }), refused('not_found'));
  for (let i = 0; i < 4; i++) w.service.openThread(state, `open-key-more-${i}`, { recipient: w.service.sub('state', 'jordan') });
  assert.throws(() => w.service.openThread(state, 'open-key-six', { recipient: w.service.sub('state', 'jordan') }), refused('too_many_threads'));

  const keyless = await world({ boxes: {} });
  assert.throws(() => keyless.service.openThread(keyless.agency('state'), 'open-key-e', { recipient: keyless.service.sub('state', 'jordan') }), refused('no_reply_key'));
  assert.equal(keyless.service.directory().find((a) => a.id === 'state').box, null);
  assert.deepEqual(w.service.directory().find((a) => a.id === 'state').box, w.boxes.state.jwk);
  assert.deepEqual(w.service.recipientKeys(state, w.service.sub('state', 'jordan')).devices, [{ id: w.device.id, key: w.key.jwk, signing_key: w.pen.jwk }]);
});

test('an answer to the person does not count against the daily quota, and unasked messages do', async () => {
  const w = await world();
  const { thread } = await w.started();
  await w.say('state', thread);
  await w.say('state', thread);
  await assert.rejects(w.say('state', thread), refused('quota'));
  await w.service.reply(w.device, thread.id, { envelope: await w.written('state', thread) });
  await w.say('state', thread);
  await assert.rejects(w.say('state', thread), refused('quota'));
});

test('an agency learns a message was read only when the person allows it', async () => {
  const w = await world();
  const { thread, first } = await w.started();
  assert.equal(w.service.inbox(w.device).notifications[0].receipt, false);
  w.service.ack(w.device, first.id, 'opened');
  assert.equal(w.service.status(w.agency('state'), first.id).state, 'delivered');
  assert.equal(w.service.setPrefs(w.device, { receipts: true }).receipts, true);
  const second = await w.say('state', thread);
  assert.equal(w.service.inbox(w.device).notifications[0].receipt, true);
  w.service.ack(w.device, second.id, 'opened');
  assert.equal(w.service.status(w.agency('state'), second.id).state, 'opened');
});

test('a muted sender arrives without an alert, and a stopped one is not delivered', async () => {
  const w = await world();
  const { thread } = await w.started();
  const before = w.pushes.length;
  assert.deepEqual(w.service.setPrefs(w.device, { muted: { state: true, login: true, nobody: true } }).muted, { state: true });
  const quiet = await w.say('state', thread);
  assert.equal(w.pushes.length, before);
  assert.equal(w.service.status(w.agency('state'), quiet.id).state, 'sent');
  assert.equal(w.service.inbox(w.device).notifications.length, 2);
  w.service.setPrefs(w.device, { agencies: { state: false } });
  const stopped = await w.say('state', thread);
  assert.equal(w.service.status(w.agency('state'), stopped.id).state, 'undelivered');
  assert.equal((await w.service.reply(w.device, thread.id, { envelope: await w.written('state', thread) })).state, 'sent');
});

test('a reply nobody collects is deleted after thirty days, and an idle conversation closes', async () => {
  const w = await world();
  const { thread } = await w.started();
  const reply = await w.service.reply(w.device, thread.id, { envelope: await w.written('state', thread) });
  w.clock.at += THREADS.replyDays * DAY;
  await w.service.tick();
  assert.equal(w.service.replies.get(reply.id).envelope, null);
  assert.deepEqual(w.service.waiting(w.agency('state')).replies, []);
  assert.equal(w.service.myThreads(w.device).threads[0].replies[0].state, 'expired');
  assert.equal(w.service.thread(w.agency('state'), thread.id).state, 'open');
  w.clock.at += THREADS.idleDays * DAY;
  await w.service.tick();
  assert.equal(w.service.thread(w.agency('state'), thread.id).state, 'closed');
  assert.equal(w.audit.at(-1).action, 'thread_closed');
  assert.equal(w.audit.at(-1).actor, 'service');
});

test('over HTTP: a conversation with the agency client, and nothing readable in the log', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'notify-threads-'));
  const keys = await loadKeys(dir);
  const lines = [];
  const service = new Service({
    keys: Object.fromEntries(Object.entries(keys.agencies).map(([id, k]) => [id, k.jwk])),
    boxes: Object.fromEntries(Object.entries(keys.agencies).map(([id, k]) => [id, k.box.jwk])),
    secret: keys.secret,
    audit: (e) => lines.push(JSON.stringify(e)),
  });
  const server = createServer(handler({ service, keys, demo: true, log: (l) => lines.push(l) })).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  const json = async (path, init) => {
    const response = await fetch(base + path, init);
    return { status: response.status, body: await response.json() };
  };

  const deviceKey = await makeDeviceKey();
  const pen = await makeSigningKey();
  const enrolled = (await json('/v1/devices', { method: 'POST', body: JSON.stringify({ account: 'jordan', key: deviceKey.jwk, signing_key: pen.jwk }) })).body;
  const phone = { authorization: `Bearer ${enrolled.token}`, 'content-type': 'application/json' };
  const demo = (await json('/demo/agencies')).body.agencies.find((a) => a.id === 'state');
  const recipient = demo.recipients.find((r) => r.account === 'jordan').recipient;
  const state = agencyClient({ base, agency: 'state', privateJwk: demo.privateJwk, boxPrivateJwk: demo.boxPrivateJwk });

  const thread = await state.openThread({ recipient, reference: 'renewal-88' });
  const asked = await state.send({ recipient, template: 'question', category: 'action_required', body: QUESTION, thread: thread.id });
  assert.equal(asked.thread, thread.id);
  await service.tick();

  const [item] = (await json('/v1/device/inbox', { headers: phone })).body.notifications;
  const directory = (await json('/v1/directory')).body.agencies.find((a) => a.id === 'state');
  assert.deepEqual(await open({ envelope: item.envelope, context: { agency: 'state', recipient, category: item.category, template: item.template, device: enrolled.device_id, thread: item.thread }, privateKey: deviceKey.privateKey, agencyJwk: directory.key }), QUESTION);
  const envelope = await seal({ body: { text: SAID, n: 1 }, context: replyContext({ agency: 'state', recipient, device: enrolled.device_id, thread: thread.id }), deviceJwk: directory.box, signingJwk: pen.privateJwk });
  const posted = await json(`/v1/device/threads/${thread.id}/replies`, { method: 'POST', headers: phone, body: JSON.stringify({ envelope }) });
  assert.equal(posted.status, 201);
  assert.equal((await json(`/v1/device/threads/${thread.id}/replies`, { method: 'POST', headers: phone, body: JSON.stringify({ envelope, text: SAID }) })).body.error, 'plaintext_refused');
  assert.equal((await json(`/v1/device/threads/${thread.id}/replies`, { method: 'POST', body: JSON.stringify({ envelope }) })).status, 401);

  const { replies } = await state.waiting(thread.id);
  assert.equal(replies.length, 1);
  assert.deepEqual(await state.read(replies[0]), { text: SAID, n: 1 });
  assert.deepEqual((await state.waiting()).replies, []);
  assert.equal((await json('/v1/device/threads', { headers: phone })).body.threads[0].replies[0].state, 'received');
  await state.send({ recipient, template: 'answer', category: 'status', body: { title: 'Thanks', text: 'We’ll mail it to Ogden.' }, thread: thread.id });
  assert.deepEqual((await state.thread(thread.id)).messages.map((m) => m.from), ['agency', 'person', 'agency']);
  assert.equal((await state.close(thread.id)).state, 'closed');
  assert.equal((await state.threads('?state=closed')).threads.length, 1);
  assert.equal((await json(`/v1/device/threads/${thread.id}/replies`, { method: 'POST', headers: phone, body: JSON.stringify({ envelope }) })).body.error, 'thread_closed');

  const kept = JSON.stringify([lines, readFileSync(join(dir, 'keys.json'), 'utf8')]);
  for (const word of ['Ogden', 'Elkstone', 'passport']) assert.ok(!kept.includes(word), word);
  assert.ok(lines.includes(`POST /v1/device/threads/${thread.id}/replies 201`));
});
