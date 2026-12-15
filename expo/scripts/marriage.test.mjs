import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { kept, marriage, shared, storyDate } from '../src/proof/marriage.ts';
import { checkSample, license } from '../src/proof/mdl.ts';

const { sample, testKey } = JSON.parse(readFileSync(new URL('../src/proof/marriage.json', import.meta.url)));

test('the test clerk signature covers every element of the record', async () => {
  assert(!('d' in testKey));
  assert.deepEqual(Object.keys(sample.fields), [...Object.keys(shared), ...Object.keys(kept)]);
  assert.equal(await checkSample(sample, testKey, storyDate, marriage), 'verified');
});

test('a changed spouse, a missing element or another document type fails', async () => {
  for (const key of Object.keys(sample.fields)) {
    for (const changed of [sample.fields[key] + 'X', undefined]) {
      assert.equal(await checkSample({ ...sample, fields: { ...sample.fields, [key]: changed } }, testKey, storyDate, marriage), 'invalid');
    }
  }
  assert.equal(await checkSample(sample, testKey, storyDate, license), 'invalid');
  assert.equal(await checkSample(sample, testKey, storyDate, { ...marriage, docType: 'org.example.other' }), 'invalid');
});

test('another key, an altered signature and dates outside the window fail', async () => {
  const other = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
  assert.equal(await checkSample(sample, await crypto.subtle.exportKey('jwk', other.publicKey), storyDate, marriage), 'invalid');
  assert.equal(await checkSample({ ...sample, signature: sample.signature.slice(4) }, testKey, storyDate, marriage), 'invalid');
  for (const when of ['bad', '2026-11-30T23:59:59Z', sample.validUntil]) assert.equal(await checkSample(sample, testKey, when, marriage), 'invalid');
});
