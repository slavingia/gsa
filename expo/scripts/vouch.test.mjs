import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { checkSample, license } from '../src/proof/mdl.ts';
import { account, identity, storyDate, vouch } from '../src/proof/vouch.ts';

const read = (name) => JSON.parse(readFileSync(new URL(`../src/proof/${name}.json`, import.meta.url)));
const { sample, testKey } = read('vouch');

test('the test Treasury signature covers every element of the statement', async () => {
  assert(!('d' in testKey));
  assert.deepEqual(Object.keys(sample.fields), [...Object.keys(identity), ...Object.keys(account)]);
  assert.equal(await checkSample(sample, testKey, storyDate, vouch), 'verified');
});

test('the statement names the same person as the Utah example and carries nothing it should not', () => {
  const utah = read('utah').sample.fields;
  for (const key of ['given_name', 'family_name', 'birth_date']) assert.equal(sample.fields[key], utah[key]);
  const all = JSON.stringify(sample.fields).toLowerCase();
  for (const kept of ['ssn', 'social', 'portrait', 'photo_', 'selfie_', 'account_number', 'balance']) assert(!all.includes(kept), kept);
});

test('a changed name, a missing element or another document type fails', async () => {
  for (const key of Object.keys(sample.fields)) {
    const changed = key.endsWith('_date') ? '2020-01-01' : sample.fields[key] + 'X';
    for (const value of [changed, undefined]) {
      assert.equal(await checkSample({ ...sample, fields: { ...sample.fields, [key]: value } }, testKey, storyDate, vouch), 'invalid');
    }
  }
  assert.equal(await checkSample(sample, testKey, storyDate, license), 'invalid');
  assert.equal(await checkSample(sample, testKey, storyDate, { ...vouch, docType: 'org.example.other' }), 'invalid');
});

test('another key, an altered signature and any time outside its few minutes fail', async () => {
  const other = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
  assert.equal(await checkSample(sample, await crypto.subtle.exportKey('jwk', other.publicKey), storyDate, vouch), 'invalid');
  assert.equal(await checkSample({ ...sample, signature: sample.signature.slice(4) }, testKey, storyDate, vouch), 'invalid');
  for (const when of ['bad', '2026-12-13T11:57:59Z', sample.validUntil, '2026-12-14T12:00:00Z']) {
    assert.equal(await checkSample(sample, testKey, when, vouch), 'invalid');
  }
  assert(Date.parse(sample.validUntil) - Date.parse(sample.signed) <= 10 * 60 * 1000);
});
