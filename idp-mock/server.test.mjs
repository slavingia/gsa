import assert from 'node:assert/strict';
import { createECDH, createHash, createPublicKey, verify } from 'node:crypto';
import { createServer } from 'node:http';
import { test } from 'node:test';

import { ApiError, CLIENTS, createIdp, LIMITS, SEALERS, SEED } from './core.mjs';
import { createApp } from './server.mjs';
import { hotp, totp, verifyTotp, base32Encode } from './totp.mjs';

const FRONT = 'http://localhost:8081/';
const AGENCY = 'urn:example:agency:trail-permits';
const RETURN = CLIENTS[AGENCY].redirectUris[0];

function world() {
  const clock = { at: Date.UTC(2026, 11, 15, 15, 0, 0) };
  const idp = createIdp({ now: () => clock.at, frontend: FRONT });
  const start = (kind, authorization) => idp.createFlow({ kind, authorization });
  const go = (flow, step, input) => idp.submit(flow.id, flow.secret, step, input);
  const code = (to) => idp.inbox.find((m) => m.to === to && m.code)?.code;
  const fails = (fn, expected) => assert.throws(fn, (e) => e instanceof ApiError && e.code === expected, `expected ${expected}`);
  const password = (flow, who = SEED.jordan) => go(flow, 'email_password', { email: who.email, password: who.password });
  return { clock, idp, start, go, code, fails, password };
}

function pkce() {
  const verifier = 'a-verifier-that-is-long-enough-for-the-test-0123456789';
  return { verifier, challenge: createHash('sha256').update(verifier).digest('base64url') };
}

function authorize(idp, extra = {}) {
  const { verifier, challenge } = pkce();
  const result = idp.authorize({ client_id: AGENCY, redirect_uri: RETURN, response_type: 'code', scope: 'openid email', state: 'st-1', nonce: 'n-1', code_challenge: challenge, code_challenge_method: 'S256', ...extra });
  return { verifier, id: new URL(result.redirect).searchParams.get('authorization'), result };
}

test('HOTP and TOTP match the RFC 4226 and RFC 6238 vectors', () => {
  const key = Buffer.from('12345678901234567890');
  assert.deepEqual([0, 1, 2, 9].map((c) => hotp(key, c)), ['755224', '287082', '359152', '520489']);
  assert.equal(totp(base32Encode(key), 59_000, 8), '94287082');
  assert.equal(totp(base32Encode(key), 1111111109_000, 8), '07081804');
  assert.equal(verifyTotp(base32Encode(key), '000000', 59_000), null);
});

test('sign in with password and authentication app, then read the session', () => {
  const { idp, start, go, clock, password } = world();
  const flow = start('sign_in');
  assert.equal(flow.step.kind, 'email_password');
  assert.equal(password(flow).step.kind, 'mfa_totp');
  const done = go(flow, 'mfa_totp', { code: totp(SEED.jordan.totpSecret, clock.at) });
  assert.equal(done.step.kind, 'complete');
  assert.equal(idp.session(done.step.session_token).email, SEED.jordan.email);
  assert.equal(idp.getFlow(flow.id, flow.secret).step.kind, 'complete');
});

test('a flow can be resumed, needs its secret, rejects out-of-order steps and expires', () => {
  const { idp, start, go, clock, fails, password } = world();
  const flow = start('sign_in');
  password(flow);
  assert.equal(idp.getFlow(flow.id, flow.secret).step.kind, 'mfa_totp');
  fails(() => idp.getFlow(flow.id, 'x'.repeat(flow.secret.length)), 'flow_secret_invalid');
  fails(() => go(flow, 'consent', { agree: true }), 'step_out_of_order');
  clock.at += LIMITS.flowTtlMs + 1;
  fails(() => idp.getFlow(flow.id, flow.secret), 'flow_expired');
});

test('wrong passwords lock the account, and the lock lifts', () => {
  const { start, go, clock, fails } = world();
  const flow = start('sign_in');
  const wrong = () => go(flow, 'email_password', { email: SEED.jordan.email, password: 'not the password' });
  for (let i = 1; i < LIMITS.passwordAttempts; i += 1) fails(wrong, 'credentials_invalid');
  fails(wrong, 'account_locked');
  fails(() => go(flow, 'email_password', { email: SEED.jordan.email, password: SEED.jordan.password }), 'account_locked');
  clock.at += LIMITS.passwordLockMs + 1;
  assert.equal(go(flow, 'email_password', { email: SEED.jordan.email, password: SEED.jordan.password }).step.kind, 'mfa_totp');
});

test('an unknown email gets the same answer as a wrong password', () => {
  const { start, go, fails } = world();
  fails(() => go(start('sign_in'), 'email_password', { email: 'nobody@example.com', password: 'whatever it is' }), 'credentials_invalid');
});

test('wrong codes lock second-factor entry, and a code cannot be replayed', () => {
  const { start, go, clock, fails, password } = world();
  const flow = start('sign_in');
  password(flow);
  fails(() => go(flow, 'mfa_totp', { code: '000000' }), 'code_invalid');
  fails(() => go(flow, 'mfa_totp', { code: '000001' }), 'code_invalid');
  fails(() => go(flow, 'mfa_totp', { code: '000002' }), 'mfa_locked');
  const again = start('sign_in');
  fails(() => password(again), 'mfa_locked');
  clock.at += LIMITS.otpLockMs + 1;
  const code = totp(SEED.jordan.totpSecret, clock.at);
  password(again);
  assert.equal(go(again, 'mfa_totp', { code }).step.kind, 'complete');
  const third = start('sign_in');
  password(third);
  fails(() => go(third, 'mfa_totp', { code }), 'code_invalid');
});

test('switch to a backup code, which works once', () => {
  const { start, go, fails, password } = world();
  const flow = start('sign_in');
  password(flow);
  const switched = go(flow, 'switch_mfa', { method: 'backup_code' });
  assert.equal(switched.step.kind, 'mfa_backup_code');
  assert.equal(go(flow, 'mfa_backup_code', { code: SEED.jordan.backupCodes[0] }).step.kind, 'complete');
  const again = start('sign_in');
  password(again);
  go(again, 'switch_mfa', { method: 'backup_code' });
  fails(() => go(again, 'mfa_backup_code', { code: SEED.jordan.backupCodes[0] }), 'code_invalid');
});

test('text message codes arrive in the mock inbox, expire, and are rate limited', () => {
  const { idp, start, go, clock, code, fails, password } = world();
  const flow = start('sign_in');
  assert.equal(password(flow, SEED.casey).step.kind, 'mfa_sms');
  const first = code(SEED.casey.phone);
  clock.at += LIMITS.codeTtlMs + 1;
  fails(() => go(flow, 'mfa_sms', { code: first }), 'code_expired');
  go(flow, 'resend', {});
  assert.equal(go(flow, 'mfa_sms', { code: code(SEED.casey.phone) }).step.kind, 'complete');
  const many = start('sign_in');
  password(many, SEED.casey);
  fails(() => { for (let i = 0; i < 6; i += 1) go(many, 'resend', {}); }, 'rate_limited');
  assert.ok(idp.mockInbox().notice.startsWith('Mock only'));
});

test('a remembered browser skips the second factor until it is forgotten', () => {
  const { idp, start, go, clock, password } = world();
  const flow = start('sign_in');
  password(flow);
  const done = go(flow, 'mfa_totp', { code: totp(SEED.jordan.totpSecret, clock.at), remember_device: true });
  const device = done.step.device_token;
  assert.ok(device);
  const next = start('sign_in');
  assert.equal(go(next, 'email_password', { email: SEED.jordan.email, password: SEED.jordan.password, device_token: device }).step.kind, 'complete');
  idp.forgetDevices(done.step.session_token);
  const after = start('sign_in');
  assert.equal(go(after, 'email_password', { email: SEED.jordan.email, password: SEED.jordan.password, device_token: device }).step.kind, 'mfa_totp');
});

test('create an account: confirm email, set a password, add an authentication app', () => {
  const { idp, start, go, clock, code, fails } = world();
  const flow = start('create_account');
  fails(() => go(flow, 'enter_email', { email: 'not-an-email' }), 'email_invalid');
  assert.equal(go(flow, 'enter_email', { email: 'Sam.Okafor@example.com' }).step.kind, 'confirm_email');
  fails(() => go(flow, 'confirm_email', { code: '999999x' }), 'code_invalid');
  assert.equal(go(flow, 'confirm_email', { code: code('sam.okafor@example.com') }).step.kind, 'create_password');
  fails(() => go(flow, 'create_password', { password: 'short' }), 'password_too_short');
  const setup = go(flow, 'create_password', { password: 'a long enough passphrase' });
  assert.equal(setup.step.kind, 'setup_mfa');
  const app = go(flow, 'setup_mfa', { method: 'totp' });
  assert.match(app.step.otpauth_uri, /^otpauth:\/\/totp\//);
  fails(() => go(flow, 'setup_totp', { code: '000000' }), 'code_invalid');
  const done = go(flow, 'setup_totp', { code: totp(app.step.secret, clock.at) });
  assert.equal(done.step.kind, 'complete');
  assert.deepEqual(idp.account(done.step.session_token).authenticators.map((a) => a.method), ['totp']);
});

test('creating an account for an address that has one does not reveal it', () => {
  const { idp, start, go, fails } = world();
  const flow = start('create_account');
  assert.equal(go(flow, 'enter_email', { email: SEED.jordan.email }).step.kind, 'confirm_email');
  assert.equal(idp.inbox[0].code, null);
  fails(() => go(flow, 'confirm_email', { code: '123456' }), 'code_invalid');
});

test('backup codes and a phone can be set up during account creation', () => {
  const { idp, start, go, code, fails } = world();
  const flow = start('create_account');
  go(flow, 'enter_email', { email: 'lee.tran@example.com' });
  go(flow, 'confirm_email', { code: code('lee.tran@example.com') });
  go(flow, 'create_password', { password: 'another long passphrase' });
  const codes = go(flow, 'setup_mfa', { method: 'backup_codes' });
  assert.equal(codes.step.codes.length, 10);
  fails(() => go(flow, 'setup_backup_codes', {}), 'not_acknowledged');
  const done = go(flow, 'setup_backup_codes', { saved: true });
  assert.equal(idp.account(done.step.session_token).authenticators[0].method, 'backup_code');
  const other = idp.createFlow({ kind: 'create_account' });
  idp.submit(other.id, other.secret, 'enter_email', { email: 'ada.park@example.com' });
  idp.submit(other.id, other.secret, 'confirm_email', { code: code('ada.park@example.com') });
  idp.submit(other.id, other.secret, 'create_password', { password: 'yet another long passphrase' });
  idp.submit(other.id, other.secret, 'setup_mfa', { method: 'sms' });
  assert.equal(idp.submit(other.id, other.secret, 'setup_phone', { phone: '385-555-0199' }).step.kind, 'setup_phone_confirm');
  assert.equal(idp.submit(other.id, other.secret, 'setup_phone_confirm', { code: code('385-555-0199') }).step.kind, 'complete');
});

test('a passkey is accepted in test mode only from Login.gov’s own origin', () => {
  const { idp, start, go, code, fails } = world();
  const flow = start('create_account');
  go(flow, 'enter_email', { email: 'kai.ito@example.com' });
  go(flow, 'confirm_email', { code: code('kai.ito@example.com') });
  go(flow, 'create_password', { password: 'one more long passphrase' });
  const setup = go(flow, 'setup_mfa', { method: 'webauthn' });
  const client = (type, challenge, origin) => Buffer.from(JSON.stringify({ type, challenge, origin })).toString('base64url');
  fails(() => go(flow, 'setup_webauthn', { credential_id: 'cred-1', client_data_json: client('webauthn.create', setup.step.public_key.challenge, 'http://127.0.0.1:4190') }), 'origin_not_allowed');
  fails(() => go(flow, 'setup_webauthn', { credential_id: 'cred-1', client_data_json: client('webauthn.create', 'another-challenge', 'http://localhost:8081') }), 'webauthn_invalid');
  go(flow, 'setup_webauthn', { credential_id: 'cred-1', client_data_json: client('webauthn.create', setup.step.public_key.challenge, 'http://localhost:8081') });
  const signIn = start('sign_in');
  const ask = go(signIn, 'email_password', { email: 'kai.ito@example.com', password: 'one more long passphrase' });
  assert.equal(ask.step.kind, 'mfa_webauthn');
  assert.equal(ask.step.public_key.rp_id, 'localhost');
  fails(() => go(signIn, 'mfa_webauthn', { credential_id: 'cred-1', client_data_json: client('webauthn.get', ask.step.public_key.challenge, 'https://login.example-phish.test') }), 'origin_not_allowed');
  assert.equal(go(signIn, 'mfa_webauthn', { credential_id: 'cred-1', client_data_json: client('webauthn.get', ask.step.public_key.challenge, 'http://localhost:8081') }).step.kind, 'complete');
  assert.equal(idp.account(idp.getFlow(signIn.id, signIn.secret).step.session_token).authenticators[0].phishing_resistant, true);
});

test('reset a password: old sessions end and the old password stops working', () => {
  const { idp, start, go, clock, code, fails, password } = world();
  const first = start('sign_in');
  password(first);
  const session = go(first, 'mfa_totp', { code: totp(SEED.jordan.totpSecret, clock.at) }).step.session_token;
  const flow = start('reset_password');
  go(flow, 'reset_request', { email: SEED.jordan.email });
  fails(() => go(flow, 'new_password', { password: 'skipping the code entirely' }), 'step_out_of_order');
  go(flow, 'reset_confirm', { code: code(SEED.jordan.email) });
  const done = go(flow, 'new_password', { password: 'a brand new passphrase' });
  assert.deepEqual([done.step.kind, done.step.next], ['complete', 'sign_in']);
  fails(() => idp.session(session), 'session_invalid');
  fails(() => password(start('sign_in')), 'credentials_invalid');
  const unknown = start('reset_password');
  assert.equal(go(unknown, 'reset_request', { email: 'nobody@example.com' }).step.kind, 'reset_confirm');
  fails(() => go(unknown, 'reset_confirm', { code: '123456' }), 'code_invalid');
});

test('an agency request leads to consent, a code, and tokens the agency can check', () => {
  const { idp, start, go, clock, fails, password } = world();
  const { id, verifier } = authorize(idp);
  assert.equal(idp.authorization(id).service_provider.name, 'Office of Trail Permits');
  const flow = start('sign_in', id);
  password(flow);
  const consent = go(flow, 'mfa_totp', { code: totp(SEED.jordan.totpSecret, clock.at) });
  assert.equal(consent.step.kind, 'consent');
  assert.deepEqual(consent.step.attributes.map((a) => a.name), ['email']);
  const done = go(flow, 'consent', { agree: true });
  const back = new URL(done.step.redirect_to);
  assert.equal(back.origin + back.pathname, RETURN);
  assert.equal(back.searchParams.get('state'), 'st-1');
  const code = back.searchParams.get('code');
  fails(() => idp.exchange({ grant_type: 'authorization_code', code, code_verifier: 'wrong', client_id: AGENCY, redirect_uri: RETURN }), 'invalid_grant');
  fails(() => idp.exchange({ grant_type: 'authorization_code', code, code_verifier: verifier, client_id: AGENCY, redirect_uri: RETURN }), 'invalid_grant');
  const second = authorize(idp);
  const again = start('sign_in', second.id);
  password(again);
  clock.at += 31_000;
  const direct = go(again, 'mfa_totp', { code: totp(SEED.jordan.totpSecret, clock.at) });
  assert.equal(direct.step.kind, 'complete', 'consent is remembered for the same attributes');
  const tokens = idp.exchange({ grant_type: 'authorization_code', code: new URL(direct.step.redirect_to).searchParams.get('code'), code_verifier: second.verifier, client_id: AGENCY, redirect_uri: RETURN });
  const [header, payload, signature] = tokens.id_token.split('.');
  const key = createPublicKey({ key: idp.jwks().keys[0], format: 'jwk' });
  assert.ok(verify('sha256', Buffer.from(`${header}.${payload}`), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url')));
  const claims = JSON.parse(Buffer.from(payload, 'base64url'));
  assert.deepEqual([claims.aud, claims.nonce, claims.email], [AGENCY, 'n-1', SEED.jordan.email]);
  assert.equal(idp.userinfo(tokens.access_token).email, SEED.jordan.email);
  fails(() => idp.exchange({ grant_type: 'password', username: SEED.jordan.email, password: SEED.jordan.password }), 'unsupported_grant_type');
});

test('declining consent returns to the agency with nothing shared', () => {
  const { idp, start, go, clock, password } = world();
  const { id } = authorize(idp);
  const flow = start('sign_in', id);
  password(flow);
  go(flow, 'mfa_totp', { code: totp(SEED.jordan.totpSecret, clock.at) });
  const done = go(flow, 'consent', { agree: false });
  assert.equal(new URL(done.step.redirect_to).searchParams.get('error'), 'access_denied');
  assert.equal(done.step.session_token, undefined);
});

test('authorize refuses an unregistered return address and requires PKCE', () => {
  const { idp, fails } = world();
  fails(() => authorize(idp, { redirect_uri: 'https://elsewhere.example/cb' }), 'redirect_uri_mismatch');
  fails(() => authorize(idp, { client_id: 'urn:nobody' }), 'client_unknown');
  assert.equal(new URL(authorize(idp, { code_challenge_method: 'plain' }).result.redirect).searchParams.get('error'), 'invalid_request');
});

test('a service that needs a verified identity sends an unverified person through verification', () => {
  const { idp, start, go, code, password } = world();
  const { id } = authorize(idp, { scope: 'openid email profile', acr_values: 'verified' });
  const flow = start('sign_in', id);
  password(flow, SEED.casey);
  const verifyStep = go(flow, 'mfa_sms', { code: code(SEED.casey.phone) });
  assert.equal(verifyStep.step.kind, 'verify_start');
  go(flow, 'verify_start', { evidence: 'passport_chip' });
  const review = go(flow, 'verify_evidence', { checks_passed: true, claims: { given_name: 'Casey', family_name: 'Morgan', birthdate: '1991-09-03' } });
  assert.equal(review.step.test_mode, true);
  const consent = go(flow, 'verify_review', { confirmed: true });
  assert.equal(consent.step.kind, 'consent');
  assert.deepEqual(consent.step.attributes.map((a) => a.value), [SEED.casey.email, 'Casey', 'Morgan', '1991-09-03']);
  const done = go(flow, 'consent', { agree: true });
  assert.equal(idp.account(done.step.session_token).identity_verified, true);
});

test('account management: email, password, methods, services, history and sign-out', () => {
  const { idp, start, go, clock, code, fails, password } = world();
  const flow = start('sign_in');
  password(flow);
  const session = go(flow, 'mfa_totp', { code: totp(SEED.jordan.totpSecret, clock.at) }).step.session_token;
  const account = idp.account(session);
  assert.equal(account.connected_services[0].name, 'Benefits Desk');
  assert.equal(account.authenticators.length, 3);
  idp.changeEmail(session, { email: 'j.rivera@example.org' });
  fails(() => idp.confirmEmail(session, { code: '000000x' }), 'code_invalid');
  assert.equal(idp.confirmEmail(session, { code: code('j.rivera@example.org') }).email, 'j.rivera@example.org');
  fails(() => idp.changePassword(session, { current_password: 'wrong', new_password: 'a newer long passphrase' }), 'credentials_invalid');
  idp.changePassword(session, { current_password: SEED.jordan.password, new_password: 'a newer long passphrase' });
  assert.equal(idp.regenerateBackupCodes(session).codes.length, 10);
  const totpId = idp.account(session).authenticators.find((a) => a.method === 'totp').id;
  idp.removeAuthenticator(session, totpId);
  idp.removeAuthenticator(session, 'backup_codes');
  fails(() => idp.removeAuthenticator(session, idp.account(session).authenticators[0].id), 'last_authenticator');
  assert.equal(idp.revokeService(session, 'urn:example:agency:benefits-desk').connected_services.length, 0);
  assert.ok(idp.account(session).history.some((h) => h.event === 'Email changed'));
  clock.at += LIMITS.recentAuthMs + 1;
  fails(() => idp.changeEmail(session, { email: 'late@example.org' }), 'reauthentication_required');
  idp.signOut(session);
  fails(() => idp.account(session), 'session_invalid');
});

test('a signed-in person adds a sign-in method through the same steps, and can go back', () => {
  const { idp, start, go, clock, code, fails } = world();
  const flow = start('sign_in');
  go(flow, 'email_password', { email: SEED.casey.email, password: SEED.casey.password });
  const session = go(flow, 'mfa_sms', { code: code(SEED.casey.phone) }).step.session_token;
  const add = idp.addAuthenticator(session);
  assert.equal(add.step.kind, 'setup_mfa');
  assert.deepEqual(add.step.configured, ['sms', 'backup_code']);
  go(add, 'setup_mfa', { method: 'backup_codes' });
  assert.equal(go(add, 'back', {}).step.kind, 'setup_mfa');
  const app = go(add, 'setup_mfa', { method: 'totp' });
  assert.equal(idp.mockInbox().authenticator_codes.find((c) => c.email === SEED.casey.email).code, totp(app.step.secret, clock.at));
  const done = go(add, 'setup_totp', { code: totp(app.step.secret, clock.at) });
  assert.deepEqual([done.step.kind, done.step.next, done.step.session_token], ['complete', 'account', undefined]);
  assert.ok(idp.account(session).authenticators.some((a) => a.method === 'totp'));
  fails(() => go(start('sign_in'), 'back', {}), 'step_out_of_order');
  clock.at += LIMITS.recentAuthMs + 1;
  fails(() => idp.addAuthenticator(session), 'reauthentication_required');
});

test('over HTTP: CORS admits only Login.gov’s origin to the flow API, and errors have one shape', async () => {
  const server = createServer(createApp({ frontend: FRONT })).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const front = { Origin: 'http://localhost:8081', 'Content-Type': 'application/json' };
    const created = await fetch(`${base}/api/v1/flows`, { method: 'POST', headers: front, body: JSON.stringify({ kind: 'sign_in' }) });
    assert.equal(created.status, 201);
    assert.equal(created.headers.get('access-control-allow-origin'), 'http://localhost:8081');
    const flow = await created.json();
    const wrong = await fetch(`${base}/api/v1/flows/${flow.id}/steps/email_password`, { method: 'POST', headers: { ...front, Authorization: `Bearer ${flow.secret}` }, body: JSON.stringify({ email: SEED.jordan.email, password: 'nope nope nope' }) });
    assert.equal(wrong.status, 422);
    assert.deepEqual(Object.keys((await wrong.json()).error).sort(), ['code', 'field', 'message']);
    const agency = await fetch(`${base}/api/v1/flows`, { method: 'POST', headers: { Origin: 'http://127.0.0.1:4190', 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'sign_in' }) });
    assert.equal(agency.status, 403);
    assert.equal((await agency.json()).error.code, 'origin_not_allowed');
    assert.equal(agency.headers.get('access-control-allow-origin'), null);
    const keys = await fetch(`${base}/api/openid_connect/certs`, { headers: { Origin: 'http://127.0.0.1:4190' } });
    assert.equal(keys.headers.get('access-control-allow-origin'), 'http://127.0.0.1:4190');
    const config = await (await fetch(`${base}/.well-known/openid-configuration`)).json();
    assert.deepEqual(config.grant_types_supported, ['authorization_code']);
    const redirect = await fetch(`${base}/openid_connect/authorize?client_id=${encodeURIComponent(AGENCY)}&redirect_uri=${encodeURIComponent(RETURN)}&response_type=code&scope=openid&code_challenge=${pkce().challenge}&code_challenge_method=S256`, { redirect: 'manual' });
    assert.equal(redirect.status, 302);
    assert.ok(redirect.headers.get('location').startsWith(`${FRONT}?authorization=`));
    const missing = await fetch(`${base}/api/v1/nothing`);
    assert.equal((await missing.json()).error.code, 'not_found');
    const token = await fetch(`${base}/api/openid_connect/token`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=password&username=a&password=b' });
    assert.equal((await token.json()).error, 'unsupported_grant_type');
  } finally {
    server.close();
  }
});

// A seal as an agency's app would make one: some point on P-256. What is sealed in it is the app's business.
const aSeal = () => {
  const pair = createECDH('prime256v1');
  pair.generateKeys();
  return pair.getPublicKey('base64url', 'compressed');
};

test('seals are signed for a verified person, dated by the day, with a key of their own, and nothing sealed is seen', () => {
  const { idp, clock, fails } = world();
  const { access_token } = idp.mockSealingToken();
  const seals = [aSeal(), aSeal(), aSeal()];
  const { tokens, expires_at } = idp.seal(access_token, { fact: 'agi', year: 2025, status: 'joint', seals });
  const { issuer, keys } = idp.sealKeys();
  assert.equal(keys.length, 1);
  assert.notDeepEqual(keys[0].x, idp.jwks().keys[0].x);
  assert.equal(issuer, idp.issuer);
  const day = Math.floor(clock.at / 86_400_000) * 86_400;
  assert.equal(expires_at, day + LIMITS.sealLifetimeDays * 86_400);
  tokens.forEach((token, i) => {
    const [head, body, signature] = token.split('.');
    assert.deepEqual(JSON.parse(Buffer.from(head, 'base64url')), { alg: 'ES256', typ: 'sealed-fact+jwt', kid: keys[0].kid });
    assert.equal(Buffer.from(body, 'base64url').toString(), JSON.stringify({ iss: issuer, fact: 'agi', year: 2025, status: 'joint', seal: seals[i], iat: day, exp: expires_at }));
    const key = createPublicKey({ key: keys[0], format: 'jwk' });
    assert.ok(verify('sha256', Buffer.from(`${head}.${body}`), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url')));
    assert.equal(verify('sha256', Buffer.from(`${head}.${body}`), { key: createPublicKey({ key: idp.jwks().keys[0], format: 'jwk' }), dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url')), false);
  });
  const logged = idp.events.filter((e) => e.name === 'seals_signed');
  assert.deepEqual(logged.map(({ name, at, ...rest }) => rest), [{ client_id: Object.keys(SEALERS)[0], fact: 'agi', year: 2025, count: 3 }]);
  assert.equal(JSON.stringify(idp.events).includes(seals[0]), false);

  const ask = (changes) => () => idp.seal(access_token, { fact: 'agi', year: 2025, status: 'single', seals: [aSeal()], ...changes });
  for (const changes of [
    { seals: [] }, { seals: 'x' }, { seals: [seals[0], seals[0]] }, { seals: Array.from({ length: LIMITS.sealsPerRequest + 1 }, aSeal) },
    { seals: ['A'.repeat(44)] }, { seals: [seals[0] + '='] }, { seals: [Buffer.alloc(33, 2).fill(255, 1).toString('base64url')] },
    { seals: [Buffer.concat([Buffer.from([4]), Buffer.alloc(32)]).toString('base64url')] }, { seals: [45050] },
    { status: 'other' }, { year: 2030 }, { year: 2000 }, { year: '2025' }, { amount: 45050 }, { r: 'anything' },
  ]) fails(ask(changes), 'seal_invalid');
  assert.equal(JSON.stringify(idp.events).includes('45050'), false);
  fails(ask({ fact: 'wages' }), 'fact_not_allowed');
  fails(() => idp.seal('not-a-token', { fact: 'agi', year: 2025, status: 'single', seals: [aSeal()] }), 'invalid_token');
  fails(() => idp.seal(null, {}), 'invalid_token');
  clock.at += 16 * 60_000;
  fails(ask({}), 'invalid_token');
});

test('an app that is not on the list gets no seal signed, whoever signed in', () => {
  const { idp, go, start, clock, password, fails } = world();
  const { verifier, id } = authorize(idp);
  const flow = start('sign_in', id);
  password(flow);
  go(flow, 'mfa_totp', { code: totp(SEED.jordan.totpSecret, clock.at) });
  const done = go(flow, 'consent', { agree: true });
  const code = new URL(done.step.redirect_to).searchParams.get('code');
  const { access_token } = idp.exchange({ grant_type: 'authorization_code', code, code_verifier: verifier, client_id: AGENCY, redirect_uri: RETURN });
  assert.ok(idp.userinfo(access_token).sub);
  // A real token for a real sign-in, but the trail permits office is not an app that seals anything.
  fails(() => idp.seal(access_token, { fact: 'agi', year: 2025, status: 'single', seals: [aSeal()] }), 'fact_not_allowed');
});

test('one person gets a day’s worth of seals and no more', () => {
  const { idp, clock, fails } = world();
  const { access_token } = idp.mockSealingToken();
  const batch = () => idp.seal(access_token, { fact: 'agi', year: 2025, status: 'single', seals: Array.from({ length: 16 }, aSeal) });
  for (let i = 0; i < LIMITS.sealsPerDay / 16; i++) assert.equal(batch().tokens.length, 16);
  fails(batch, 'rate_limited');
  fails(() => idp.seal(access_token, { fact: 'agi', year: 2025, status: 'single', seals: [aSeal()] }), 'rate_limited');
  clock.at += 14 * 60_000;
  const later = idp.mockSealingToken().access_token;
  fails(() => idp.seal(later, { fact: 'agi', year: 2025, status: 'single', seals: [aSeal()] }), 'rate_limited');
  clock.at += 24 * 60 * 60_000;
  assert.equal(idp.seal(idp.mockSealingToken().access_token, { fact: 'agi', year: 2025, status: 'single', seals: [aSeal()] }).tokens.length, 1);
});

test('over HTTP: anyone may read the seal keys, and only Login.gov’s own pages and apps may ask for a seal', async () => {
  const server = createServer(createApp({ frontend: FRONT })).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const keys = await fetch(`${base}/api/sealed_facts/keys`, { headers: { Origin: 'https://pool.example' } });
    assert.equal(keys.status, 200);
    assert.equal(keys.headers.get('access-control-allow-origin'), '*');
    assert.equal((await keys.json()).keys[0].crv, 'P-256');
    const json = { 'Content-Type': 'application/json' };
    const { access_token } = await (await fetch(`${base}/mock/sealing_token`, { method: 'POST', headers: json, body: '{}' })).json();
    const body = JSON.stringify({ fact: 'agi', year: 2025, status: 'single', seals: [aSeal()] });
    const stranger = await fetch(`${base}/api/sealed_facts/seals`, { method: 'POST', headers: { ...json, Origin: 'https://pool.example', Authorization: `Bearer ${access_token}` }, body });
    assert.equal(stranger.status, 403);
    assert.equal((await stranger.json()).error.code, 'origin_not_allowed');
    const app = await fetch(`${base}/api/sealed_facts/seals`, { method: 'POST', headers: { ...json, Authorization: `Bearer ${access_token}` }, body });
    assert.equal(app.status, 200);
    assert.equal((await app.json()).tokens.length, 1);
    const none = await fetch(`${base}/api/sealed_facts/seals`, { method: 'POST', headers: json, body });
    assert.equal(none.status, 401);
    assert.equal((await none.json()).error.code, 'invalid_token');
  } finally {
    server.close();
  }
});

test('each agency’s app seals its own fact and no other', () => {
  const { idp, fails } = world();
  const facts = { agi: 'joint', ssa_earnings: 'current', va_rating: 'current', medicare_b: 'current', medicaid_ut: 'current' };
  for (const [fact, status] of Object.entries(facts)) {
    const { access_token } = idp.mockSealingToken(fact);
    const year = fact === 'agi' || fact === 'ssa_earnings' ? 2025 : 2026;
    const { tokens } = idp.seal(access_token, { fact, year, status, seals: [aSeal()] });
    const claims = JSON.parse(Buffer.from(tokens[0].split('.')[1], 'base64url'));
    assert.deepEqual([claims.fact, claims.year, claims.status], [fact, year, status]);
    for (const other of Object.keys(facts)) {
      if (other !== fact) fails(() => idp.seal(access_token, { fact: other, year: 2025, status: facts[other], seals: [aSeal()] }), 'fact_not_allowed');
    }
    // A status that belongs to another kind of fact is refused.
    fails(() => idp.seal(access_token, { fact, year, status: status === 'current' ? 'joint' : 'current', seals: [aSeal()] }), 'seal_invalid');
  }
});
