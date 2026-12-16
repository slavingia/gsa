import assert from 'node:assert/strict';
import { test } from 'node:test';

import { AGENCIES as SERVICE_AGENCIES } from '../../../notify/directory.mjs';
import * as service from '../../../notify/envelope.mjs';
import { AGENCIES, readBody, SCREENS } from './directory';
import { allowedLink, makeDeviceKey, makeSigningKey, open, seal } from './envelope';
import { ACTED_STARTS, arriving, defaultAlerts, interrupts, quietNow, seedNotices, when } from './model';
import { SCENARIOS } from '../scenarios';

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

test('every acted notice names a registered template, and a link stays on the sender’s site and opens a screen', () => {
  assert.deepEqual(ACTED_STARTS, ['notices', 'casey-notices', 'ana-notices']);
  for (const start of ACTED_STARTS) {
    assert.ok(SCENARIOS.some((s) => s.id === start && s.lands === '/notifications'), start);
    for (const notice of [...seedNotices(0, start), { ...arriving(start)!, at: 0 }]) {
      const agency = AGENCIES.find((a) => a.id === notice.agency);
      assert.ok(agency);
      assert.equal(agency.templates[notice.template]?.title.en, notice.title);
      assert.equal(agency.templates[notice.template].category, notice.category);
      assert.equal(agency.templates[notice.template].receipt === true, notice.receipt);
      const read = readBody(notice.acted);
      if (read.action) assert.ok(allowedLink(read.action.url, agency.domains) && SCREENS[read.action.url], notice.id);
    }
  }
  assert.equal(arriving('verified'), undefined);
  assert.deepEqual(seedNotices(0, 'verified'), []);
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
