import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { checkSample, dcql, namespace, signatureInput, withheld } from '../src/proof/mdl.ts';

const { sample, testKey } = JSON.parse(readFileSync(new URL('../src/proof/utah.json', import.meta.url)));
const date = '2026-12-13T12:00:00Z';

test('one mdoc request with five named elements', () => {
  const [query] = dcql.credentials;
  assert.equal(query.format, 'mso_mdoc');
  assert.equal(query.meta.doctype_value, 'org.iso.18013.5.1.mDL');
  assert.deepEqual(query.claims.map(({ path }) => path), Object.keys(sample.fields).map((name) => [namespace, name]));
  assert.deepEqual(query.claims.filter((item) => item.intent_to_retain).map((item) => item.path[1]), ['given_name', 'family_name', 'birth_date']);
  for (const key in withheld) assert(!(key in sample.fields));
});

test('test issuer signature covers a COSE Signature1 structure', async () => {
  assert(!('d' in testKey));
  assert.equal(Buffer.from(await signatureInput(sample)).subarray(0, 18).toString('hex'), '846a5369676e61747572653143a101264059');
  assert.equal(await checkSample(sample, testKey, date), 'verified');
});

test('altered, extra or missing elements fail', async () => {
  for (const [key, value] of Object.entries(sample.fields)) {
    for (const changed of [value + 'X', undefined]) {
      assert.equal(await checkSample({ ...sample, fields: { ...sample.fields, [key]: changed } }, testKey, date), 'invalid');
    }
  }
  assert.equal(await checkSample({ ...sample, fields: { ...sample.fields, resident_address: 'Extra' } }, testKey, date), 'invalid');
  assert.equal(await checkSample({ ...sample, fields: { ...sample.fields, portrait: 'AA' } }, testKey, date), 'invalid');
});

test('wrong key, altered signature, dates, device key and salts fail', async () => {
  const other = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
  assert.equal(await checkSample(sample, await crypto.subtle.exportKey('jwk', other.publicKey), date), 'invalid');
  for (const diff of [
    { signature: sample.signature.slice(4) }, { validUntil: '2030-01-01T00:00:00Z' },
    { salts: sample.salts.toReversed() }, { device: { x: sample.device.y, y: sample.device.x } },
  ]) assert.equal(await checkSample({ ...sample, ...diff }, testKey, date), 'invalid');
  for (const when of ['bad', '2026-11-30T23:59:59Z', sample.validUntil]) assert.equal(await checkSample(sample, testKey, when), 'invalid');
});

test('a native build, with no Web Crypto, checks the same signature in JavaScript', async () => {
  const subtle = globalThis.crypto.subtle;
  Object.defineProperty(globalThis.crypto, 'subtle', { value: undefined, configurable: true });
  try {
    assert.equal(await checkSample(sample, testKey, date), 'verified');
    assert.equal(await checkSample({ ...sample, fields: { ...sample.fields, family_name: 'Other' } }, testKey, date), 'invalid');
  } finally {
    Object.defineProperty(globalThis.crypto, 'subtle', { value: subtle, configurable: true });
  }
});
