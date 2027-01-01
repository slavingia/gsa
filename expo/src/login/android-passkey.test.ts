import assert from 'node:assert/strict';
import { test } from 'node:test';

import { assertionRequest, creationRequest, madeFrom, usedFrom } from './android-passkey';

test('signing in asks Android for any passkey it holds for Login.gov, and for a face, a fingerprint or a screen lock', () => {
  assert.deepEqual(JSON.parse(assertionRequest({ rp: 'secure.login.gov', challenge: 'Y2hhbGxlbmdl', allowed: [], verification: 'required' })), {
    rpId: 'secure.login.gov',
    challenge: 'Y2hhbGxlbmdl',
    allowCredentials: [],
    userVerification: 'required',
    timeout: 120_000,
  });
  assert.deepEqual(JSON.parse(assertionRequest({ rp: 'secure.login.gov', challenge: 'x', allowed: ['a_-1'], verification: 'preferred' })).allowCredentials, [{ type: 'public-key', id: 'a_-1' }]);
});

test('a passkey made on Android can sign in later with no account named, and is not made twice', () => {
  const asked = JSON.parse(creationRequest({ rp: 'secure.login.gov', challenge: 'Y2g', user: 'dXNlcg', name: 'ANA LIMA', excluded: ['b2xk'], verification: 'required' }));
  assert.equal(asked.authenticatorSelection.residentKey, 'required');
  assert.equal(asked.authenticatorSelection.requireResidentKey, true);
  assert.deepEqual(asked.user, { id: 'dXNlcg', name: 'ANA LIMA', displayName: 'ANA LIMA' });
  assert.deepEqual(asked.excludeCredentials, [{ type: 'public-key', id: 'b2xk' }]);
  assert.deepEqual(asked.pubKeyCredParams.map((p: { alg: number }) => p.alg), [-7, -257]);
});

test('Android’s answers are read in the shape the server is sent, and a broken one is refused', () => {
  const response = { clientDataJSON: 'e30=', authenticatorData: 'YXV0aA', signature: 'c2ln', userHandle: 'dXNlcg' };
  assert.deepEqual(usedFrom(JSON.stringify({ id: 'aWQ', rawId: 'aWQ', type: 'public-key', response })), { id: 'aWQ', clientDataJSON: 'e30', authenticatorData: 'YXV0aA', signature: 'c2ln' });
  assert.deepEqual(madeFrom(JSON.stringify({ id: 'aWQ', response: { clientDataJSON: 'e30', attestationObject: 'b2JqZWN0' } })), { id: 'aWQ', clientDataJSON: 'e30', attestationObject: 'b2JqZWN0' });
  for (const broken of ['', 'null', '{}', JSON.stringify({ id: 'aWQ', response: { ...response, signature: undefined } }), JSON.stringify({ id: 'a b', response })]) assert.throws(() => usedFrom(broken), /could not be read/);
});
