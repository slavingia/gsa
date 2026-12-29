import assert from 'node:assert/strict';
import { generateKeyPairSync, randomBytes, sign, verify } from 'node:crypto';
import { createRequire } from 'node:module';
import { test } from 'node:test';

import { readProof, readSignIn, requestProof, signInReply } from '../src/proof/app-link.ts';
import { program, verifyIncome } from '../src/proof/income.ts';

const now = 1800000000;
const pair = () => generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const issuer = pair();
const holder = pair();
const nonce = () => randomBytes(32).toString('base64url');
const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const signature = (input, key) => sign('sha256', Buffer.from(input), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
const check = (input, sig, key) => verify('sha256', Buffer.from(input), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(sig, 'base64url'));
const used = new Set();
const keys = {
  nonce,
  issuer: () => issuer.publicKey.export({ format: 'jwk' }),
  sign: (input) => signature(input, holder.privateKey),
  verify: (input, sig) => check(input, sig, issuer.publicKey),
  take: (value) => !used.has(value) && !!used.add(value),
};

function signed(type, data, key = issuer.privateKey) {
  const input = encode({ alg: 'ES256', typ: type + '+jwt', kid: 'irs-simulator-demo-v1' }) + '.' + encode(data);
  return input + '.' + signature(input, key);
}

function fromWallet(url, prefix, type) {
  assert(url.startsWith(prefix));
  const [head, body, sig] = url.slice(prefix.length).split('.');
  assert(check(head + '.' + body, sig, holder.publicKey));
  assert.equal(head, encode({ alg: 'ES256', typ: type + '+jwt', kid: 'wallet-simulator-demo-v1' }));
  return JSON.parse(Buffer.from(body, 'base64url'));
}

const request = {
  v: 1, requester: 'IRS app', origin: 'irs://', aud: 'walletconcept://',
  returnTo: 'irs://sign-in', iat: now, nonce: nonce(),
};
const signIn = (change = {}, key) => 'walletconcept://sign-in#request=' + signed('sign-in-request', { ...request, ...change }, key);

test('sign-in is single use, and only confirmation includes identity', () => {
  const path = signIn();
  const ask = readSignIn(keys, path, now);
  assert.deepEqual(ask, { nonce: request.nonce, iat: now });
  assert.equal(readSignIn(keys, path, now), undefined);
  const common = { iss: 'walletconcept://', aud: 'irs://', nonce: ask.nonce, iat: now };
  for (const name of [undefined, 'Jordan Rivera']) {
    const reply = fromWallet(signInReply(keys, ask, name, now), 'irs://sign-in#reply=', 'sign-in-reply');
    assert.deepEqual(reply, name ? { ...common, status: 'approved', name, accountId: '80524917' } : { ...common, status: 'cancelled' });
  }
  assert.throws(() => signInReply(keys, ask, 'Jordan Rivera', now + 300));
});

test('refuse stale, unknown or substituted sign-in callers and callbacks', () => {
  for (const wrong of [
    { v: 2 }, { iat: now + 1 }, { iat: now - 300 }, { requester: 'Other' }, { origin: 'irs://other' },
    { aud: 'other://' }, { returnTo: 'irs://sign-in/other' }, { nonce: 'x' }, { extra: true },
  ]) assert.equal(readSignIn(keys, signIn({ nonce: nonce(), ...wrong }), now), undefined);
  const path = signIn({ nonce: nonce() });
  assert.equal(readSignIn(keys, path.replace('walletconcept:', 'other:'), now), undefined);
  assert.equal(readSignIn(keys, signIn({ nonce: nonce() }, pair().privateKey), now), undefined);
  assert.equal(readSignIn(keys, path + '.extra', now), undefined);
});

const { challenge, url } = requestProof(keys, now);
const common = { iss: 'irs://', aud: 'walletconcept://', nonce: challenge.nonce, iat: now };
const fields = { ...common, ...program, agi_under: true, filing_status: 'single', exp: now + 2592000 };
const proof = (changes = {}, key) => 'walletconcept://income#proof=' + signed('income-proof', { ...fields, ...changes }, key);

test('one program, signed request and recheck at presentation', async () => {
  assert.deepEqual(fromWallet(url, 'irs://income#request=', 'income-request'), {
    v: 1, requester: 'Login.gov app concept', purpose: 'Marshall White Center scholarship', year: 2025, limit: 46772,
    nonce: challenge.nonce, origin: 'walletconcept://', aud: 'irs://', returnTo: 'walletconcept://income', iat: now,
  });
  for (const change of [{}, { agi_under: false }, { filing_status: 'joint' }]) {
    const card = await readProof(keys, proof(change), challenge, now);
    assert.deepEqual(card.attribute, { ...fields, ...change });
    assert.deepEqual(await verifyIncome(card.signed, challenge, now + 301, keys), card);
    assert.equal(await verifyIncome(card.signed, challenge, fields.exp, keys), 'invalid');
    assert.equal(await verifyIncome(card.signed, challenge, now), 'invalid');
  }
});

test('reject an unpaired key, different request, modified answer, amount or origin', async () => {
  for (const change of [
    { limit: 46773 }, { purpose: 'Other' }, { year: 2024 }, { iss: 'fake://' }, { aud: 'other://' },
    { agi: 1 }, { agi_under: 1 }, { filing_status: 'other' }, { exp: fields.exp + 1 },
  ]) assert.equal(await readProof(keys, proof(change), challenge, now), 'invalid');
  assert.equal(await readProof(keys, proof({ nonce: nonce() }), challenge, now), 'mismatch');
  assert.equal(await readProof(keys, proof({}, pair().privateKey), challenge, now), 'invalid');
  assert.equal(await readProof(keys, proof().replace(encode(fields), encode({ ...fields, agi_under: false })), challenge, now), 'invalid');
  assert.equal(await readProof(keys, proof(), challenge, now + 300), 'invalid');
  assert.equal(await readProof(keys, proof().replace('walletconcept:', 'other:'), challenge, now), 'invalid');
  assert.throws(() => requestProof({ ...keys, issuer: () => null }));
});

test('signed refusal needs the original nonce and carries no reason or answer', async () => {
  const reply = (change) => 'walletconcept://income#reply=' + signed('income-reply', { ...common, status: 'declined', ...change });
  for (const status of ['back', 'unavailable', 'declined']) assert.equal(await readProof(keys, reply({ status }), challenge, now), status);
  for (const change of [{ agi_under: false }, { status: 'missing' }, { aud: 'other://' }, { nonce: nonce() }]) {
    assert.equal(await readProof(keys, reply(change), challenge, now), 'invalid');
  }
});

const require = createRequire(import.meta.url);
require('tsx/cjs');
const sent = [];
const stub = (id, exports) => { require.cache[require.resolve(id)] = { loaded: true, exports }; };
stub('expo', { requireOptionalNativeModule: () => keys });
stub('react-native', { Platform: { OS: 'ios' }, Linking: { openURL: async (url) => { sent.push(url); } } });
const { incomingLink, returnSignIn, switchForProof } = require('../src/proof/simulator');

function beginProof(t) {
  const controller = new AbortController();
  t.after(() => controller.abort());
  const result = switchForProof(keys, controller.signal);
  const issued = fromWallet(sent.shift(), 'irs://income#request=', 'income-request');
  return { controller, result, issued };
}

function receiveSignIn() {
  let ask;
  incomingLink(signIn({ iat: Math.floor(Date.now() / 1000), nonce: nonce() }), false, (request) => { ask = request; });
  assert.ok(ask);
  return ask;
}

test('cancel during sign-in releases the waiting income request without a decision', async (t) => {
  const { result } = beginProof(t);
  const ask = receiveSignIn();
  await returnSignIn(ask);
  const reply = fromWallet(sent.shift(), 'irs://sign-in#reply=', 'sign-in-reply');
  assert.equal(reply.status, 'cancelled');
  assert.equal(reply.nonce, ask.nonce);
  assert.equal(await Promise.race([result, new Promise((resolve) => setImmediate(resolve, 'waiting'))]), 'back');
  assert.equal(sent.length, 0);
});

test('neither a stale cancellation nor successful sign-in closes a new proof request', async (t) => {
  const old = beginProof(t);
  const previous = receiveSignIn();
  old.controller.abort();
  assert.equal(await old.result, 'back');

  const { result, issued } = beginProof(t);
  await returnSignIn(previous);
  assert.equal(fromWallet(sent.shift(), 'irs://sign-in#reply=', 'sign-in-reply').status, 'cancelled');
  await returnSignIn(receiveSignIn(), 'Jordan Rivera');
  assert.equal(fromWallet(sent.shift(), 'irs://sign-in#reply=', 'sign-in-reply').status, 'approved');
  const answer = proof({ nonce: issued.nonce, iat: issued.iat, exp: issued.iat + 2592000 });
  assert.equal(incomingLink(answer, false, assert.fail), null);
  assert.deepEqual((await result).attribute, { ...fields, nonce: issued.nonce, iat: issued.iat, exp: issued.iat + 2592000 });
});
