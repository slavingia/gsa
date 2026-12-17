import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { test } from 'node:test';

import { createAgencyApp, createDelegation, TOKEN_SECONDS, unseal } from './delegated.mjs';

function world() {
  let clock = Date.UTC(2026, 11, 17, 15);
  const now = () => clock;
  const agency = createAgencyApp({ now });
  const login = createDelegation({ issuer: 'https://idp.example', applications: [agency.registration], now });
  const who = { signedIn: true, verified: true, identity: { given_name: 'Jordan', family_name: 'Rivera', birthdate: '1988-04-12' } };
  return { agency, login, who, app: agency.registration.id, tick: (ms) => (clock += ms) };
}

test('nothing is issued until the person agrees, and then only for what they agreed to', () => {
  const { agency, login, who, app } = world();
  assert.throws(() => login.token('jordan@example.com', app, 'status.read', who), /not_authorized/);
  login.allow('jordan@example.com', app, ['status.read']);
  assert.equal(agency.request('status.read', login.token('jordan@example.com', app, 'status.read', who), login.trust).status, 200);
  assert.throws(() => login.token('jordan@example.com', app, 'application.submit', who), /not_authorized/);
  assert.throws(() => login.token('casey@example.com', app, 'status.read', who), /not_authorized/);
  assert.throws(() => login.allow('jordan@example.com', app, ['records.delete']), /unknown_action/);
});

test('the assistant carries a token it cannot read; the agency application can', () => {
  const { agency, login, who, app } = world();
  login.allow('jordan@example.com', app, ['application.submit']);
  const token = login.token('jordan@example.com', app, 'application.submit', who);
  assert.equal(token.split('.').length, 5);
  assert.ok(!Buffer.from(token.split('.')[3], 'base64url').toString('latin1').includes('Jordan'));
  assert.throws(() => unseal(token, generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey));
  const answer = agency.request('application.submit', token, login.trust);
  assert.equal(answer.status, 201);
  assert.equal(answer.case.by, login.assistant.id);
  assert.deepEqual(agency.served.map((s) => [s.action, s.actor]), [['application.submit', login.assistant.id]]);
  assert.ok(!agency.served[0].sub.includes('jordan'), 'the application sees its own identifier for the person, not the email');
});

test('a token works once, for two minutes, at one application, for the action it names', () => {
  const { agency, login, who, app, tick } = world();
  login.allow('jordan@example.com', app, ['status.read', 'application.submit']);
  const once = login.token('jordan@example.com', app, 'status.read', who);
  assert.equal(agency.request('status.read', once, login.trust).status, 200);
  assert.deepEqual(agency.request('status.read', once, login.trust), { status: 401, error: 'replayed' });
  assert.deepEqual(agency.request('application.submit', login.token('jordan@example.com', app, 'status.read', who), login.trust), { status: 401, error: 'action_not_authorized' });
  const late = login.token('jordan@example.com', app, 'status.read', who);
  tick((TOKEN_SECONDS + 1) * 1000);
  assert.deepEqual(agency.request('status.read', late, login.trust), { status: 401, error: 'expired' });
  const other = createAgencyApp({ id: 'urn:example:other' });
  assert.equal(other.request('status.read', login.token('jordan@example.com', app, 'status.read', who), login.trust).error, 'unreadable');
  const forged = createDelegation({ issuer: 'https://idp.example', applications: [agency.registration] });
  forged.allow('jordan@example.com', app, ['status.read']);
  assert.equal(agency.request('status.read', forged.token('jordan@example.com', app, 'status.read', who), login.trust).error, 'bad_signature');
});

test('only while signed in, and only verified when the application needs it', () => {
  const { login, who, app } = world();
  login.allow('jordan@example.com', app, ['status.read']);
  assert.throws(() => login.token('jordan@example.com', app, 'status.read', { ...who, signedIn: false }), /not_signed_in/);
  assert.throws(() => login.token('jordan@example.com', app, 'status.read', { ...who, verified: false }), /identity_not_verified/);
});

test('agreeing sends an email that says what and how to undo it; withdrawing stops new tokens', () => {
  const { login, who, app } = world();
  const grant = login.allow('jordan@example.com', app, ['status.read']);
  assert.equal(login.outbox.length, 1);
  assert.equal(login.outbox[0].to, 'jordan@example.com');
  assert.match(login.outbox[0].lines.join(' '), /Check the status of your application/);
  assert.match(login.outbox[0].lines.join(' '), /Connections/);
  assert.equal(login.allow('jordan@example.com', app, ['application.submit']).id, grant.id);
  assert.deepEqual(login.grantsFor('jordan@example.com')[0].actions, ['status.read', 'application.submit']);
  assert.equal(login.withdraw('casey@example.com', grant.id), false);
  assert.equal(login.withdraw('jordan@example.com', grant.id), true);
  assert.deepEqual(login.grantsFor('jordan@example.com'), []);
  assert.throws(() => login.token('jordan@example.com', app, 'status.read', who), /not_authorized/);
  assert.deepEqual(login.audit.map((e) => e.event), ['authorized', 'authorized', 'withdrawn']);
});
