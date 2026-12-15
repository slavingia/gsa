import assert from 'node:assert/strict';
import { test } from 'node:test';

import { AGENCIES as SERVICE_AGENCIES } from '../../../notify/directory.mjs';
import * as service from '../../../notify/envelope.mjs';
import { AGENCIES, readBody, SCREENS } from './directory';
import { answerTo, EXAMPLES, WRITTEN } from './assistant';
import { allowedLink, makeBoxKey, makeDeviceKey, makeSigningKey, open, replyContext, seal } from './envelope';
import { ANSWERED, ARRIVING, ASKED, defaultAlerts, interrupts, quietNow, seedNotices, when } from './model';

const context = { agency: 'irs', recipient: 'r1', category: 'status', template: 'refund-update', device: 'd1' };
const body = { title: 'Your refund is ready to claim', text: 'Tell us which account it should go to.' };

test('the app and the service list the same agencies, templates and domains', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(AGENCIES)), SERVICE_AGENCIES);
});

test('what an agency seals with the service’s code opens in the app, and the other way round', async () => {
  const device = await makeDeviceKey();
  const sender = await makeSigningKey();
  const fromService = await service.seal({ body, context, deviceJwk: device.jwk, signingJwk: sender.privateJwk });
  assert.deepEqual(await open({ envelope: fromService, context, privateKey: device.privateKey, agencyJwk: sender.jwk }), body);
  const theirs = await service.makeDeviceKey();
  const fromApp = await seal({ body, context, deviceJwk: theirs.jwk, signingJwk: sender.privateJwk });
  assert.deepEqual(await service.open({ envelope: fromApp, context, privateKey: theirs.privateKey, agencyJwk: sender.jwk }), body);
  const other = await makeSigningKey();
  await assert.rejects(open({ envelope: fromService, context, privateKey: device.privateKey, agencyJwk: other.jwk }), /signature/);
  await assert.rejects(open({ envelope: fromService, context: { ...context, template: 'letter-ready' }, privateKey: device.privateKey, agencyJwk: sender.jwk }), /signature/);
});

test('every acted notice names a registered template, keeps its link on the sender’s site and opens a screen', () => {
  for (const notice of [...seedNotices(0), { ...ARRIVING, at: 0 }, { ...ANSWERED, at: 0 }]) {
    const agency = AGENCIES.find((a) => a.id === notice.agency);
    assert.ok(agency);
    assert.equal(agency.templates[notice.template]?.title.en, notice.title);
    assert.equal(agency.templates[notice.template].category, notice.category);
    const read = readBody(notice.acted);
    if (notice.thread) assert.equal(read.action, undefined);
    else assert.ok(read.action && allowedLink(read.action.url, agency.domains) && SCREENS[read.action.url]);
  }
  assert.throws(() => readBody({ title: 'No text' }));
  assert.equal(readBody({ title: 't', text: 'x', action: { label: 5, url: 'https://irs.gov' } }).action, undefined);
});

test('security alerts always interrupt, and the rest follow the switches and quiet hours', () => {
  const alerts = defaultAlerts();
  const noon = new Date(2026, 5, 3, 12).getTime();
  const night = new Date(2026, 5, 3, 23, 30).getTime();
  assert.equal(interrupts(alerts, { agency: 'irs', category: 'status' }, noon), true);
  assert.equal(interrupts({ ...alerts, categories: { ...alerts.categories, status: false } }, { agency: 'irs', category: 'status' }, noon), false);
  assert.equal(interrupts({ ...alerts, agencies: { irs: false } }, { agency: 'irs', category: 'status' }, noon), false);
  const quiet = { ...alerts, quiet: { ...alerts.quiet, on: true } };
  assert.equal(quietNow(quiet.quiet, night), true);
  assert.equal(interrupts(quiet, { agency: 'utah-dws', category: 'action_required' }, night), false);
  assert.equal(interrupts(quiet, { agency: 'utah-dws', category: 'action_required' }, noon), true);
  assert.equal(interrupts({ ...quiet, categories: { ...alerts.categories, security: false } }, { agency: 'login', category: 'security' }, night), true);
  assert.deepEqual([when(0, 30000), when(0, 5 * 60000), when(0, 3 * 3600000), when(0, 26 * 3600000), when(0, 72 * 3600000)], ['Now', '5 min ago', '3 hr ago', 'Yesterday', '3 days ago']);
});

test('a reply sealed in the app opens with the agency’s key in the service’s code, bound to its conversation', async () => {
  const box = await service.makeBoxKey();
  const pen = await makeSigningKey();
  const context = replyContext({ agency: 'state', recipient: 'r1', device: 'd1', thread: 'thr_1' });
  const envelope = await seal({ body: { text: 'The Ogden one', n: 1 }, context, deviceJwk: box.jwk, signingJwk: pen.privateJwk });
  assert.ok(!JSON.stringify(envelope).includes('Ogden'));
  const privateKey = await service.importBoxKey(box.privateJwk);
  assert.deepEqual(await service.open({ envelope, context: service.replyContext({ agency: 'state', recipient: 'r1', device: 'd1', thread: 'thr_1' }), privateKey, agencyJwk: pen.jwk }), { text: 'The Ogden one', n: 1 });
  assert.equal(await service.signedBy({ envelope, context, signerJwk: pen.jwk }), true);
  assert.equal(await service.signedBy({ envelope, context: { ...context, thread: 'thr_2' }, signerJwk: pen.jwk }), false);
  await assert.rejects(service.open({ envelope, context: { ...context, thread: 'thr_2' }, privateKey, agencyJwk: pen.jwk }), /signature/);
  const mine = await makeBoxKey();
  const acted = await seal({ body: { text: 'x', n: 1 }, context, deviceJwk: mine.jwk, signingJwk: pen.privateJwk });
  assert.deepEqual(await open({ envelope: acted, context, privateKey: mine.privateKey, agencyJwk: pen.jwk }), { text: 'x', n: 1 });
});

test('the acted conversation is one thread, a muted sender does not interrupt, and answers on offer are kept short', () => {
  assert.equal(ASKED.thread, ANSWERED.thread);
  assert.ok(seedNotices(0).some((n) => n.id === ASKED.id));
  const alerts = defaultAlerts();
  const noon = new Date(2026, 5, 3, 12).getTime();
  assert.equal(alerts.receipts, false);
  assert.equal(interrupts({ ...alerts, muted: { state: true } }, { agency: 'state', category: 'action_required' }, noon), false);
  assert.equal(interrupts({ ...alerts, muted: { login: true } }, { agency: 'login', category: 'security' }, noon), true);
  assert.deepEqual(readBody(ASKED.acted).choices, ['419 Flintleaf Ln, Provo', '68 Elkstone Dr, Ogden']);
  assert.deepEqual(readBody({ title: 't', text: 'x', choices: ['a', 5, '', 'b', 'c', 'd'.repeat(80)] }).choices, ['a', 'b', 'c']);
  assert.equal(readBody({ title: 't', text: 'x', choices: 'yes' }).choices, undefined);
});

test('every written answer names an official source over https, and an unknown question gets none', () => {
  const official = /^https:\/\/([a-z0-9-]+\.)*(state\.gov|usps\.com|usa\.gov|ssa\.gov|recreation\.gov|nps\.gov)\//;
  for (const written of WRITTEN) {
    assert.ok(written.answer.sources.length > 0, written.question);
    for (const source of written.answer.sources) assert.match(source.url, official);
    assert.equal(answerTo(written.question), written.answer);
    const { step } = written.answer;
    if (step && 'with' in step) assert.ok(AGENCIES.some((a) => a.id === step.with));
  }
  assert.equal(EXAMPLES.length, WRITTEN.length);
  assert.equal(answerTo('What is the weather?'), null);
  assert.equal(answerTo('how do i RENEW my Passport'), WRITTEN[0].answer);
});
