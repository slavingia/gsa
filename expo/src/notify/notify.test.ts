import assert from 'node:assert/strict';
import { test } from 'node:test';

import { AGENCIES as SERVICE_AGENCIES } from '../../../notify/directory.mjs';
import * as service from '../../../notify/envelope.mjs';
import { checkSigned } from '../../../notify/client.mjs';
import { AGENCIES, readBody, SCREENS } from './directory';
import { signAnswer, submission } from './submit';
import { allowedLink, makeDeviceKey, makeDeviceSigner, makeSigningKey, open, seal } from './envelope';
import { ARRIVING, defaultAlerts, interrupts, quietNow, seedNotices, when } from './model';

const context = { agency: 'irs', recipient: 'r1', category: 'status', template: 'refund-update', device: 'd1' };
const body = { title: 'Your refund is approved', text: 'We send it to the bank account on your return.' };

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

test('a reply the phone seals opens only with the agency’s reply key, checked against the phone’s signing key', async () => {
  const agency = await service.makeReplyKey();
  const phone = await makeDeviceSigner();
  const reply = { agency: 'irs', recipient: 'r1', reply: 'ntf_1', device: 'd1' };
  const words = { text: 'I moved.' };
  const envelope = await seal({ body: words, context: reply, deviceJwk: agency.jwk, signingKey: phone.privateKey });
  assert.deepEqual(await service.open({ envelope, context: reply, privateJwk: agency.privateJwk, agencyJwk: phone.jwk }), words);
  await assert.rejects(service.open({ envelope, context: { ...context, device: 'd1' }, privateJwk: agency.privateJwk, agencyJwk: phone.jwk }));
  await assert.rejects(service.open({ envelope, context: reply, privateJwk: agency.privateJwk, agencyJwk: (await makeDeviceSigner()).jwk }));
});

test('documents and a signature the phone sends pass the agency’s check, and the statement is the same in both copies', async () => {
  const agency = await service.makeReplyKey();
  const phone = await makeDeviceSigner();
  const ask = { documents: [{ id: 'wages', label: 'Wages' }], statement: 'I declare  these are\ntrue copies.' };
  const docs = [{ want: 'wages', name: 'w2.pdf', type: 'application/pdf', bytes: new Uint8Array(50_000).map((_, i) => i % 251), from: 'A file you chose' }];
  const signedAt = '2026-06-03T18:05:00.000Z';
  const where = { agency: 'irs', recipient: 'r1', notice: 'ntf_1' };
  const signature = signAnswer({ ask, docs, ...where, signedAt, privateKey: phone.privateKey });
  const body = submission({ ask, docs, signature, signedAt, signer: 'd1' });
  const reply = { agency: 'irs', recipient: 'r1', reply: 'ntf_1', device: 'd1' };
  const envelope = await seal({ body, context: reply, deviceJwk: agency.jwk, signingKey: phone.privateKey });
  const opened = await service.open({ envelope, context: reply, privateJwk: agency.privateJwk, agencyJwk: phone.jwk });
  const checked = await checkSigned({ body: opened, ...where, signer: phone.jwk });
  assert.equal(checked.documents.length, 1);
  await assert.rejects(checkSigned({ body: opened, ...where, recipient: 'r2', signer: phone.jwk }));
  assert.equal(service.statementOf({ ...where, statement: ask.statement, documents: ['a'], signedAt }), (await import('./envelope')).statementOf({ ...where, statement: ask.statement, documents: ['a'], signedAt }));
});

test('a notice asks for at most five documents, each with a plain id, and a statement', () => {
  const ask = readBody({ title: 't', text: 'x', ask: { documents: [{ id: 'Bad id', label: 'x' }, { id: 'ok', label: 'Fine', from: ['ssa', 3] }], statement: 'I declare.' } }).ask;
  assert.deepEqual(ask?.documents.map((d) => [d.id, d.from]), [['ok', ['ssa']]]);
  assert.equal(readBody({ title: 't', text: 'x', ask: { documents: [{ id: 'ok', label: 'Fine' }] } }).ask, undefined);
});

test('every acted notice names a registered template and keeps its link on the sender’s site, and only a refund’s leaves the app', () => {
  for (const notice of [...seedNotices(0), { ...ARRIVING, at: 0 }]) {
    const agency = AGENCIES.find((a) => a.id === notice.agency);
    assert.ok(agency);
    assert.equal(agency.templates[notice.template]?.title.en, notice.title);
    assert.equal(agency.templates[notice.template].category, notice.category);
    const read = readBody(notice.acted);
    assert.ok(read.action && allowedLink(read.action.url, agency.domains));
    // A refund is the IRS's to pay, so its notice opens the IRS's own page. The other samples open a screen of this app.
    assert.equal(!!SCREENS[read.action.url], notice.template !== 'refund-update', notice.template);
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
