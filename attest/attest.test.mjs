import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';

import { keyDescription, verifyKeyAttestation, verifySignature } from './android.mjs';
import { verifyAssertion, verifyAttestation } from './apple.mjs';
import { Refused } from './chain.mjs';
import { testAndroid, testApple } from './fixtures.mjs';
import { createAttestation } from './header.mjs';

const sha256 = (b) => createHash('sha256').update(b).digest();
const refused = (run, code) => assert.throws(run, (error) => error instanceof Refused && error.code === code, code);

test('an App Attest attestation is checked against its root, its nonce, its key and its app', () => {
  const phone = testApple();
  const clientData = Buffer.from('{"challenge":"one"}');
  const base = { attestation: phone.attest(clientData), keyId: Buffer.from(phone.keyId, 'base64'), clientDataHash: sha256(clientData), appId: phone.appId, roots: phone.roots };
  const made = verifyAttestation(base);
  assert.equal(made.environment, 'production');
  assert.match(made.publicKey, /BEGIN PUBLIC KEY/);

  refused(() => verifyAttestation({ ...base, roots: testApple().roots }), 'chain_untrusted');
  refused(() => verifyAttestation({ ...base, clientDataHash: sha256(Buffer.from('another request')) }), 'nonce_mismatch');
  refused(() => verifyAttestation({ ...base, appId: 'OTHERTEAM0.example.copy' }), 'app_mismatch');
  refused(() => verifyAttestation({ ...base, keyId: sha256(Buffer.from('another key')) }), 'key_mismatch');
  refused(() => verifyAttestation({ ...base, roots: [] }), 'roots_missing');
  refused(() => verifyAttestation({ ...base, now: new Date(Date.now() + 90 * 86_400_000) }), 'chain_expired');
});

test('a development App Attest key is refused unless the server allows it', () => {
  const phone = testApple({ development: true });
  const clientData = Buffer.from('x');
  const base = { attestation: phone.attest(clientData), keyId: Buffer.from(phone.keyId, 'base64'), clientDataHash: sha256(clientData), appId: phone.appId, roots: phone.roots };
  refused(() => verifyAttestation(base), 'environment');
  assert.equal(verifyAttestation({ ...base, allowDevelopment: true }).environment, 'development');
});

test('an App Attest assertion must be signed by the enrolled key, for this app, and be new', () => {
  const phone = testApple();
  const enrol = Buffer.from('enrol');
  const { publicKey } = verifyAttestation({ attestation: phone.attest(enrol), keyId: Buffer.from(phone.keyId, 'base64'), clientDataHash: sha256(enrol), appId: phone.appId, roots: phone.roots });
  const clientData = Buffer.from('{"path":"/"}');
  const assertion = phone.assert(clientData);
  assert.deepEqual(verifyAssertion({ assertion, clientData, publicKey, appId: phone.appId, counter: 0 }), { counter: 1 });
  refused(() => verifyAssertion({ assertion, clientData, publicKey, appId: phone.appId, counter: 1 }), 'counter_replayed');
  refused(() => verifyAssertion({ assertion, clientData: Buffer.from('{"path":"/account"}'), publicKey, appId: phone.appId, counter: 0 }), 'signature_invalid');
  refused(() => verifyAssertion({ assertion, clientData, publicKey, appId: 'OTHERTEAM0.example.copy', counter: 0 }), 'app_mismatch');
  const other = testApple();
  const stranger = verifyAttestation({ attestation: other.attest(enrol), keyId: Buffer.from(other.keyId, 'base64'), clientDataHash: sha256(enrol), appId: other.appId, roots: other.roots }).publicKey;
  refused(() => verifyAssertion({ assertion, clientData, publicKey: stranger, appId: phone.appId, counter: 0 }), 'signature_invalid');
});

test('an Android key attestation is read and checked', () => {
  const maker = testAndroid();
  const challenge = sha256(Buffer.from('enrol'));
  const key = maker.create(challenge);
  const description = keyDescription(key.certificates[0]);
  assert.equal(description.level, 'trusted_environment');
  assert.deepEqual(description.packages, ['example.login']);
  assert.deepEqual(description.boot, { locked: true, state: 'verified' });
  const base = { certificates: key.certificates, challenge, roots: maker.roots, packageName: maker.packageName, signingDigests: maker.signingDigests };
  const made = verifyKeyAttestation(base);
  assert.equal(made.keyId, key.keyId);
  assert.ok(verifySignature({ publicKey: made.publicKey, data: Buffer.from('hello'), signature: key.sign(Buffer.from('hello')) }));
  refused(() => verifySignature({ publicKey: made.publicKey, data: Buffer.from('other'), signature: key.sign(Buffer.from('hello')) }), 'signature_invalid');

  refused(() => verifyKeyAttestation({ ...base, challenge: sha256(Buffer.from('other')) }), 'challenge_mismatch');
  refused(() => verifyKeyAttestation({ ...base, packageName: 'example.copy' }), 'app_mismatch');
  refused(() => verifyKeyAttestation({ ...base, signingDigests: ['cd'.repeat(32)] }), 'signer_mismatch');
  refused(() => verifyKeyAttestation({ ...base, roots: testAndroid().roots }), 'chain_untrusted');
  refused(() => verifyKeyAttestation({ ...base, requireStrongBox: true }), 'not_strongbox');
  const soft = testAndroid({ level: 0 });
  refused(() => verifyKeyAttestation({ ...base, certificates: soft.create(challenge).certificates, roots: soft.roots }), 'software_key');
  const unlocked = testAndroid({ locked: false, boot: 2 });
  refused(() => verifyKeyAttestation({ ...base, certificates: unlocked.create(challenge).certificates, roots: unlocked.roots }), 'boot_unverified');
});

function header(payload) {
  return `v1.${Buffer.from(JSON.stringify(payload)).toString('base64url')}`;
}

function signed(challenge, request, at = Date.now()) {
  return Buffer.from(JSON.stringify({ challenge, method: request.method, path: request.path, body_sha256: sha256(Buffer.from(request.body ?? '')).toString('hex'), iat: Math.floor(at / 1000) }));
}

test('the header enrols an iPhone once, then takes assertions for exactly the request sent', () => {
  const phone = testApple();
  const server = createAttestation({ apple: { appId: phone.appId, roots: phone.roots } });
  const request = { method: 'POST', path: '/sign_up/enter_email', body: 'user%5Bemail%5D=a%40example.com' };
  assert.deepEqual(server.verify(undefined, request), { result: 'unverified', reason: 'no_header' });

  const { challenge } = server.challenge();
  const first = signed(challenge, request);
  const enrol = header({ platform: 'ios', key_id: phone.keyId, client_data: first.toString('base64url'), attestation: Buffer.from(phone.attest(first)).toString('base64'), assertion: Buffer.from(phone.assert(first)).toString('base64') });
  assert.equal(server.verify(enrol, request).result, 'verified');
  assert.deepEqual(server.verify(enrol, request), { result: 'rejected', reason: 'challenge_unknown' });

  const next = { method: 'POST', path: '/', body: 'x=1' };
  const again = signed(server.challenge().challenge, next);
  const later = header({ platform: 'ios', key_id: phone.keyId, client_data: again.toString('base64url'), assertion: Buffer.from(phone.assert(again)).toString('base64') });
  assert.deepEqual(server.verify(later, { ...next, body: 'x=2' }), { result: 'rejected', reason: 'body_mismatch' });
  assert.deepEqual(server.verify(later, { ...next, path: '/account' }), { result: 'rejected', reason: 'request_mismatch' });
  assert.equal(server.verify(later, next).result, 'verified');

  const invented = signed('not-a-challenge', next);
  assert.deepEqual(server.verify(header({ platform: 'ios', key_id: phone.keyId, client_data: invented.toString('base64url'), assertion: Buffer.from(phone.assert(invented)).toString('base64') }), next), { result: 'rejected', reason: 'challenge_unknown' });

  const stranger = testApple();
  const theirs = signed(server.challenge().challenge, next);
  assert.deepEqual(server.verify(header({ platform: 'ios', key_id: stranger.keyId, client_data: theirs.toString('base64url'), attestation: Buffer.from(stranger.attest(theirs)).toString('base64'), assertion: Buffer.from(stranger.assert(theirs)).toString('base64') }), next), { result: 'rejected', reason: 'chain_untrusted' });
});

test('the header enrols an Android key by its certificates and refuses a replay', () => {
  const maker = testAndroid();
  const server = createAttestation({ android: { packageName: maker.packageName, signingDigests: maker.signingDigests, roots: maker.roots } });
  const request = { method: 'POST', path: '/', body: 'a=b' };
  const { challenge } = server.challenge();
  const clientData = signed(challenge, request);
  const key = maker.create(sha256(clientData));
  const sent = header({ platform: 'android', key_id: key.keyId, client_data: clientData.toString('base64url'), attestation: key.certificates.map((c) => c.toString('base64')), assertion: key.sign(clientData).toString('base64') });
  assert.equal(server.verify(sent, request).result, 'verified');
  assert.deepEqual(server.verify(sent, request), { result: 'rejected', reason: 'challenge_unknown' });
  const other = signed(server.challenge().challenge, request);
  assert.deepEqual(server.verify(header({ platform: 'ios', key_id: 'x', client_data: other.toString('base64url'), assertion: '' }), request), { result: 'rejected', reason: 'platform_unconfigured' });
});

test('an old attestation and an expired challenge are refused', () => {
  const phone = testApple();
  let clock = Date.now();
  const server = createAttestation({ apple: { appId: phone.appId, roots: phone.roots }, now: () => clock });
  const request = { method: 'POST', path: '/', body: '' };
  const { challenge } = server.challenge();
  const stale = signed(challenge, request, clock - 3_600_000);
  assert.deepEqual(server.verify(header({ platform: 'ios', key_id: phone.keyId, client_data: stale.toString('base64url'), attestation: Buffer.from(phone.attest(stale)).toString('base64'), assertion: Buffer.from(phone.assert(stale)).toString('base64') }), request), { result: 'rejected', reason: 'stale' });
  clock += 600_000;
  const late = signed(challenge, request, clock);
  assert.deepEqual(server.verify(header({ platform: 'ios', key_id: phone.keyId, client_data: late.toString('base64url'), attestation: Buffer.from(phone.attest(late)).toString('base64'), assertion: Buffer.from(phone.assert(late)).toString('base64') }), request), { result: 'rejected', reason: 'challenge_unknown' });
});
