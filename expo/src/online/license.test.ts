import assert from 'node:assert/strict';
import { test } from 'node:test';

import { PERSONAS } from '../data';
import { sampleElements } from '../mdoc/sample';
import { SAMPLE_TRUST } from '../mdoc/trust';
import { MDL_NAMESPACE } from '../mdoc/types';
import { verifyDeviceResponse } from '../mdoc/verify';
import * as annexC from './annexc';
import { sampleWallet } from './index';
import { checkLicense, enough, LICENSE_REQUEST } from './license';

const origin = 'https://example.gov';
async function california() {
  const request = annexC.prepare(LICENSE_REQUEST, origin);
  const { deviceResponse, sessionTranscript } = request.open(await sampleWallet(request, origin, undefined, 'maya'));
  return verifyDeviceResponse(deviceResponse, sessionTranscript, { trust: [SAMPLE_TRUST] });
}

test('a California license verifies from the five fields asked for, and nothing else comes back', async () => {
  const v = await california();
  assert.deepEqual(v.checks.filter((c) => !c.ok), []);
  assert.equal(v.issuer.state, 'US-CA');
  assert.deepEqual(Object.keys(v.elements), [MDL_NAMESPACE]);
  assert.deepEqual({ ...v.elements[MDL_NAMESPACE] }, { given_name: 'Maya', family_name: 'Tran', birth_date: '1994-03-22', document_number: 'Y0000000', expiry_date: '2030-03-22' });
  assert.equal(await checkLicense('maya'), 'verified');
});

test('the license and the card in the wallet say the same', () => {
  const { name, license, born, identity } = PERSONAS.maya;
  const e = sampleElements('maya')![MDL_NAMESPACE];
  assert.equal(`${e.given_name} ${e.family_name}`, name);
  assert.equal(e.document_number, license.number);
  assert.equal(`${e.resident_address}, ${e.resident_city}, ${e.resident_state} ${e.resident_postal_code}`, identity.idAddress);
  assert.equal(license.expires.slice(0, 5), born.slice(0, 5));
});

test('a California license is refused when no list vouches for California', async () => {
  const others = { ...SAMPLE_TRUST, anchors: SAMPLE_TRUST.anchors.filter((a) => a.state !== 'US-CA') };
  assert.equal(await checkLicense('maya', { trust: [others] }), 'invalid');
  assert.equal(await checkLicense('maya', { trust: [] }), 'invalid');
});

test('an answer made for another request is refused, and so is a wallet that says no', async () => {
  const old = annexC.prepare(LICENSE_REQUEST, origin);
  const replay = await sampleWallet(old, origin, undefined, 'maya');
  assert.equal(await checkLicense('maya', { answer: async () => replay }), 'invalid');
  assert.equal(await checkLicense('maya', { answer: async () => { throw new Error('declined'); } }), 'invalid');
  assert.equal(await checkLicense('ana'), 'invalid');
});

test('an expired license, a missing field or an issuer that is not a state is not enough', async () => {
  const v = await california();
  assert.equal(enough(v), true);
  assert.equal(enough(v, new Date('2030-03-22T12:00:00Z')), true);
  assert.equal(enough(v, new Date('2030-03-23T12:00:00Z')), false);
  const { birth_date: _, ...rest } = v.elements[MDL_NAMESPACE];
  assert.equal(enough({ ...v, elements: { [MDL_NAMESPACE]: rest } }), false);
  assert.equal(enough({ ...v, issuer: { ...v.issuer, state: undefined } }), false);
  assert.equal(enough({ ...v, ok: false }), false);
});
