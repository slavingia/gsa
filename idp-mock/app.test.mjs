import assert from 'node:assert/strict';
import { createPublicKey, diffieHellman, generateKeyPairSync, sign } from 'node:crypto';
import { test } from 'node:test';

import { ApiError, APP_MESSAGES, createIdp, LIMITS, offlineSecret, SEED } from './core.mjs';
import { totp } from './totp.mjs';

/** A phone: two keys made on it, and what it signs. */
function phone() {
  const signing = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const agreement = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const signed = (message) => sign('sha256', Buffer.from(message), { key: signing.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  return { signing, agreement, signed, id: null, secret: null };
}

function world(options = {}) {
  const clock = { at: Date.UTC(2026, 11, 17, 15, 0, 0) };
  const idp = createIdp({ now: () => clock.at, ...options });
  const go = (flow, step, input) => idp.submit(flow.id, flow.secret, step, input);
  const fails = (fn, expected) => assert.throws(fn, (e) => e instanceof ApiError && e.code === expected, `expected ${expected}`);
  const password = (who = SEED.jordan) => {
    const flow = idp.createFlow({ kind: 'sign_in' });
    return { flow, step: go(flow, 'email_password', { email: who.email, password: who.password }).step };
  };
  /** Signs in with the authentication app, then adds the Login.gov app on a phone. */
  const enrol = (device = phone(), name = 'Jordan’s iPhone') => {
    const { flow } = password();
    go(flow, 'switch_mfa', { method: 'totp' });
    const session = go(flow, 'mfa_totp', { code: totp(SEED.jordan.totpSecret, clock.at) }).step.session_token;
    clock.at += 31_000;
    const add = idp.addAuthenticator(session);
    const setup = go(add, 'setup_mfa', { method: 'app' }).step;
    const done = go(add, 'setup_app', { name, signing_key: device.signing.publicKey.export({ format: 'jwk' }), agreement_key: device.agreement.publicKey.export({ format: 'jwk' }), signature: device.signed(APP_MESSAGES.enrol(setup.challenge)) }).step;
    device.id = done.device_id;
    device.secret = offlineSecret(diffieHellman({ privateKey: device.agreement.privateKey, publicKey: createPublicKey({ key: setup.server_key, format: 'jwk' }) }), device.id);
    return { device, session };
  };
  let asks = 0;
  const waiting = (device) => {
    const at = clock.at + (asks += 1);
    return idp.pendingApprovals({ device_id: device.id, at, signature: device.signed(APP_MESSAGES.pending(device.id, at)) }).approvals;
  };
  const answer = (device, asked, decision, number) => idp.answerApproval(asked.id, { device_id: device.id, decision, number, signature: device.signed(APP_MESSAGES.answer(asked.id, asked.nonce, decision, number)) });
  const texts = () => idp.inbox.filter((m) => m.kind === 'sms').length;
  return { clock, idp, go, fails, password, enrol, waiting, answer, texts };
}

test('a phone is added with a key it proves it holds; the app is then asked before a text is', () => {
  const w = world();
  const { device, session } = w.enrol();
  assert.ok(device.id);
  assert.deepEqual(w.idp.account(session).authenticators.map((a) => a.method), ['app', 'totp', 'sms', 'backup_code']);
  assert.equal(w.idp.account(session).move_off_text_messages, false);
  const { step } = w.password();
  assert.equal(step.kind, 'mfa_app');
  assert.match(step.number, /^\d\d$/);
  assert.equal(step.device, 'Jordan’s iPhone');
  assert.equal(w.texts(), 0, 'no text message was sent');
  // A key the phone cannot sign with is refused.
  const other = phone();
  const add = w.idp.addAuthenticator(session);
  const setup = w.go(add, 'setup_mfa', { method: 'app' }).step;
  w.fails(() => w.go(add, 'setup_app', { signing_key: other.signing.publicKey.export({ format: 'jwk' }), agreement_key: other.agreement.publicKey.export({ format: 'jwk' }), signature: device.signed(APP_MESSAGES.enrol(setup.challenge)) }), 'device_key_invalid');
});

test('signing in: the website shows a number, the phone picks it out of three, and the sign-in finishes', () => {
  const w = world();
  const { device } = w.enrol();
  const { flow, step } = w.password();
  assert.deepEqual(w.go(flow, 'mfa_app', {}).step, step, 'still waiting: the same step, the same number');
  const [asked] = w.waiting(device);
  assert.equal(asked.choices.length, 3);
  assert.ok(asked.choices.includes(step.number));
  assert.equal(asked.number, undefined, 'the phone is not told which number is right');
  assert.equal(asked.account, 'j***@example.com');
  const push = w.idp.inbox.find((m) => m.kind === 'push');
  assert.equal(push.text, 'Login.gov: Is this you signing in?');
  assert.ok(!push.text.includes(step.number));
  assert.deepEqual(w.answer(device, asked, 'approve', step.number), { state: 'approved' });
  const done = w.go(flow, 'mfa_app', {}).step;
  assert.equal(done.kind, 'complete');
  assert.equal(w.idp.session(done.session_token).email, SEED.jordan.email);
  assert.equal(w.idp.account(done.session_token).history[1].event, 'Sign-in approved in the app');
  assert.deepEqual(w.waiting(device), []);
  assert.equal(w.texts(), 0);
});

test('No, or the wrong number, stops the sign-in; the password alone gets nowhere', () => {
  const w = world();
  const { device } = w.enrol();
  for (const turn of ['deny', 'wrong']) {
    const { flow, step } = w.password();
    const [asked] = w.waiting(device);
    const wrong = asked.choices.find((n) => n !== step.number);
    const said = turn === 'deny' ? w.answer(device, asked, 'deny', '') : w.answer(device, asked, 'approve', wrong);
    assert.equal(said.state, 'denied');
    assert.match(said.next, /change your password/);
    w.fails(() => w.go(flow, 'mfa_app', {}), 'approval_denied');
    w.fails(() => w.idp.getFlow(flow.id, flow.secret), 'flow_not_found');
    w.fails(() => w.answer(device, asked, 'approve', step.number), 'approval_not_found');
  }
});

test('only the enrolled phone can see or answer a question, and a question runs out in two minutes', () => {
  const w = world();
  const { device } = w.enrol();
  const { flow, step } = w.password();
  const stranger = phone();
  stranger.id = device.id;
  w.fails(() => w.waiting(stranger), 'device_unknown');
  const [asked] = w.waiting(device);
  w.fails(() => w.answer(stranger, asked, 'approve', step.number), 'device_unknown');
  // A request that was captured cannot be sent again, and the phone's clock does not have to be right.
  const once = { device_id: device.id, at: 5, signature: device.signed(APP_MESSAGES.pending(device.id, 5)) };
  const fresh = world();
  const theirs = fresh.enrol().device;
  const first = { device_id: theirs.id, at: 5, signature: theirs.signed(APP_MESSAGES.pending(theirs.id, 5)) };
  assert.deepEqual(fresh.idp.pendingApprovals(first).approvals, []);
  fresh.fails(() => fresh.idp.pendingApprovals(first), 'device_unknown');
  w.fails(() => w.idp.pendingApprovals(once), 'device_unknown');
  w.clock.at += LIMITS.approvalTtlMs + 1000;
  assert.deepEqual(w.waiting(device), []);
  w.fails(() => w.answer(device, asked, 'approve', step.number), 'approval_not_found');
  w.fails(() => w.go(flow, 'mfa_app', {}), 'approval_expired');
  const again = w.go(flow, 'resend', {}).step;
  assert.equal(again.kind, 'mfa_app');
  assert.equal(w.waiting(device).length, 1);
});

test('someone with the password cannot flood the phone: one question at a time, five an hour', () => {
  const w = world();
  const { device } = w.enrol();
  for (let i = 0; i < LIMITS.approvalsPerHour; i += 1) {
    w.password();
    assert.equal(w.waiting(device).length, 1, 'a new question replaces the one before it');
  }
  w.fails(() => w.password(), 'rate_limited');
});

test('with no signal the app shows a code; it is derived on both sides and never sent', () => {
  const w = world();
  const { device } = w.enrol();
  const { flow } = w.password();
  w.fails(() => w.go(flow, 'mfa_app', { code: '000000' }), 'code_invalid');
  const done = w.go(flow, 'mfa_app', { code: totp(device.secret, w.clock.at) }).step;
  assert.equal(done.kind, 'complete');
  assert.deepEqual(w.waiting(device), []);
  assert.ok(!JSON.stringify(w.idp.inbox).includes(device.secret));
  assert.equal(w.texts(), 0);
});

test('text messages can be closed to new phones, then turned off; nobody is let in on a password alone', () => {
  const closing = world({ sms: 'existing' });
  const casey = closing.password(SEED.casey);
  assert.equal(casey.step.kind, 'mfa_sms', 'a phone already on an account still works while people move');
  const session = closing.go(casey.flow, 'mfa_sms', { code: closing.idp.inbox.find((m) => m.code).code }).step.session_token;
  assert.equal(closing.idp.account(session).move_off_text_messages, true);
  const add = closing.idp.addAuthenticator(session);
  assert.deepEqual(closing.idp.getFlow(add.id, add.secret).step.methods.map((m) => m.method), ['webauthn', 'totp', 'app', 'backup_codes']);
  closing.fails(() => closing.go(add, 'setup_mfa', { method: 'sms' }), 'method_retired');
  closing.enrol();
  assert.deepEqual(closing.password().step.alternatives.map((m) => m.method), ['totp', 'backup_code'], 'with the app added, a text is no longer offered as the way round it');

  const off = world({ sms: 'off' });
  const { device } = off.enrol();
  assert.equal(off.password().step.kind, 'mfa_app');
  assert.ok(!off.password().step.alternatives.some((m) => m.method === 'sms'));
  // Casey has a phone number and backup codes: the codes still work, the text is never sent.
  const left = off.password(SEED.casey);
  assert.equal(left.step.kind, 'mfa_backup_code');
  assert.equal(off.texts(), 0);
  assert.equal(off.idp.mockInbox().sent.sms, 0);
  assert.ok(device.id);
});
