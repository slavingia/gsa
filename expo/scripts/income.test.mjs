import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { test } from 'node:test';

import { checkIncome, currentChallenge, demoIssuer, isDemoPublicKey, startIncome, verifyIncome, walletOrigin } from '../src/proof/income.ts';

const now = 1800000000;
const pair = () => generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const { privateKey, publicKey } = pair();
const key = publicKey.export({ format: 'jwk' });
const { challenge, url } = startIncome(key, walletOrigin, now);
const request = JSON.parse(Buffer.from(new URL(url).hash.slice(9), 'base64url'));
const fields = {
  iss: demoIssuer, aud: walletOrigin, nonce: challenge.nonce,
  purpose: 'Marshall White Center scholarship', limit: 46772, year: 2025,
  agi_under: true, filing_status: 'single', iat: now, exp: now + 2592000,
};
const header = { alg: 'ES256', typ: 'income-proof+jwt', kid: 'irs-income-demo-v1' };
const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');

function issue(changes = {}, options = {}) {
  const input = encode({ ...header, ...options }) + '.' + encode({ ...fields, ...changes });
  return input + '.' + sign('sha256', Buffer.from(input), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
}

test('one program, fixed callback, fresh 256-bit nonce, no identifiers or request query', () => {
  assert.deepEqual(request, {
    v: 1, requester: 'Login.gov app concept', purpose: fields.purpose, limit: 46772, year: 2025,
    nonce: challenge.nonce, origin: walletOrigin, returnTo: walletOrigin + '/?start=income', iat: now,
  });
  assert.equal(new URL(url).origin, demoIssuer);
  assert.equal(new URL(url).search, '');
  assert.equal(Buffer.from(request.nonce, 'base64url').length, 32);
  assert.notEqual(request.nonce, startIncome(key, walletOrigin, now).challenge.nonce);
  assert.throws(() => startIncome(key, walletOrigin + '.example', now));
  assert.ok(isDemoPublicKey(key));
  assert.equal(isDemoPublicKey(privateKey.export({ format: 'jwk' })), false);
  assert.throws(() => startIncome({ ...key, x: '' }, walletOrigin));
  assert.equal(isDemoPublicKey({ ...key, y: '!'.repeat(43) }), false);
  assert.equal(currentChallenge({ ...challenge, nonce: 'B'.repeat(43) }, now), false);
});

test('ES256 verifies both answers and joint status and retains the signed original for later', async () => {
  for (const agi_under of [true, false]) for (const filing_status of ['single', 'joint']) {
    const signed = issue({ agi_under, filing_status });
    const received = await checkIncome('#proof=' + signed, challenge, walletOrigin, demoIssuer, now);
    assert.deepEqual(received, { signed, challenge, attribute: { ...fields, agi_under, filing_status } });
    assert.deepEqual(await verifyIncome(signed, challenge, fields.exp - 1), received);
    assert.equal(await verifyIncome(signed, challenge, fields.exp), 'invalid');
  }
});

test('reject changed answer, changed signature, substitute key, duplicate fields and unknown headers', async () => {
  const signed = issue();
  const [head, body, signature] = signed.split('.');
  const modified = (signature[0] === 'A' ? 'B' : 'A') + signature.slice(1);
  const duplicate = head + '.' + Buffer.from('{"year":2025,' + JSON.stringify(fields).slice(1)).toString('base64url');
  const duplicateSig = sign('sha256', Buffer.from(duplicate), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  for (const bad of [
    signed.replace(body, encode({ ...fields, agi_under: false })), signed.replace(signature, modified),
    signed + '=', signed + '.extra', duplicate + '.' + duplicateSig, 'x'.repeat(4096), '', 'abc.def.ghi',
    issue({}, { alg: 'none' }), issue({}, { kid: 'other' }), issue({}, { jwk: key }),
  ]) assert.equal(await verifyIncome(bad, challenge, now), 'invalid');
  const impostor = pair().publicKey.export({ format: 'jwk' });
  assert.equal(await verifyIncome(signed, { ...challenge, key: impostor }, now), 'invalid');
});

test('reject even signed answers outside the allowlist, with extra data or invalid dates', async () => {
  for (const changes of [
    { purpose: 'Other fee waiver' }, { limit: 46773 }, { limit: '46772' }, { year: 2024 },
    { iss: 'irs' }, { aud: walletOrigin + '.example' }, { nonce: null }, { agi_under: 'yes' }, { agi_under: undefined },
    { agi: 48150 }, { name: 'Example' }, { filing_status: 'other' }, { iat: now + 1, exp: fields.exp + 1 },
    { iat: now - 1, exp: fields.exp - 1 }, { exp: fields.exp + 1 }, { exp: null },
  ]) assert.equal(await verifyIncome(issue(changes), challenge, now), 'invalid');
});

test('match both origins, outstanding nonce and five-minute window before accepting a response', async () => {
  const response = '#proof=' + issue();
  const other = startIncome(key, walletOrigin, now).challenge;
  assert.equal(await checkIncome(response, other, walletOrigin, demoIssuer, now), 'mismatch');
  assert.ok(currentChallenge(challenge, now + 299));
  assert.equal(currentChallenge(challenge, now - 1), false);
  assert.equal(await checkIncome(response, challenge, walletOrigin, demoIssuer, now + 300), 'invalid');
  assert.equal(await checkIncome(response, challenge, demoIssuer, demoIssuer, now), 'invalid');
  for (const from of ['', walletOrigin, 'https://example.org', demoIssuer + '@example.org']) {
    assert.equal(await checkIncome(response, challenge, walletOrigin, from, now), 'invalid');
  }
  for (const result of ['declined', 'back', 'unavailable']) {
    const fragment = '#' + result + '=' + challenge.nonce;
    assert.equal(await checkIncome(fragment, challenge, walletOrigin, demoIssuer, now), result);
    assert.equal(await checkIncome(fragment, other, walletOrigin, demoIssuer, now), 'invalid');
    assert.equal(await checkIncome(fragment + '&extra=1', challenge, walletOrigin, demoIssuer, now), 'invalid');
  }
});
