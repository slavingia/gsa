// Checks a sample mobile ID end to end, then checks that each way of cheating is caught.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { p256 } from '@noble/curves/nist.js';

import { unhex } from '../chip/bytes';
import { ANNEX_D } from './annex-d';
import { decode, encode, Tagged } from './cbor';
import { macDevice } from './cose';
import { respond, sampleHolder, sampleTranscript } from './sample';
import { SAMPLE_DEVICE_KEYS } from './sample-keys';
import { SAMPLE_TRUST } from './trust';
import { AAMVA_NAMESPACE, MDL_DOCTYPE, MDL_NAMESPACE, type ItemsRequest } from './types';
import { CHECKS, deviceAuthenticationBytes, verifyDeviceResponse } from './verify';

const request: ItemsRequest = {
  docType: MDL_DOCTYPE,
  nameSpaces: {
    [MDL_NAMESPACE]: { family_name: false, given_name: false, birth_date: false, age_over_21: false, driving_privileges: false, issuing_jurisdiction: false },
    [AAMVA_NAMESPACE]: { DHS_compliance: false },
  },
};
const transcript = sampleTranscript();
const trust = [SAMPLE_TRUST];
const failed = (r: { checks: { name: string; ok: boolean }[] }) => r.checks.filter((c) => !c.ok).map((c) => c.name);

/** Decodes a response, lets `change` alter the first document, and encodes it again. */
function altered(bytes: Uint8Array, change: (doc: Map<string, unknown>) => void) {
  const response = decode(bytes) as Map<string, unknown>;
  change((response.get('documents') as Map<string, unknown>[])[0]);
  return encode(response);
}
const issuerSigned = (doc: Map<string, unknown>) => doc.get('issuerSigned') as Map<string, unknown>;

test('a sample license verifies, with only the elements asked for', async () => {
  const bytes = await sampleHolder({ request, sessionTranscript: transcript, person: 'jordan' });
  const r = await verifyDeviceResponse(bytes, transcript, { trust });
  assert.deepEqual(failed(r), []);
  assert.equal(r.ok, true);
  assert.equal(r.docType, MDL_DOCTYPE);
  assert.deepEqual(r.issuer, { name: 'Sample Ohio DMV', country: 'US', state: 'US-OH', trusted: true, trustSource: 'sample' });
  assert.deepEqual(r.elements[MDL_NAMESPACE], {
    family_name: 'Rivera',
    given_name: 'Jordan',
    birth_date: '1988-04-12',
    age_over_21: true,
    issuing_jurisdiction: 'US-OH',
    driving_privileges: [{ vehicle_category_code: 'D', issue_date: '2022-06-30', expiry_date: '2030-06-30' }],
  });
  assert.deepEqual(r.elements[AAMVA_NAMESPACE], { DHS_compliance: 'F' });
  assert.ok(r.validity.validUntil > r.validity.validFrom);
  assert.deepEqual(r.checks.map((c) => c.name), Object.values(CHECKS));
});

test('Casey’s license comes from the Texas sample issuer, in the name printed on it', async () => {
  const r = await verifyDeviceResponse(await sampleHolder({ request, sessionTranscript: transcript, person: 'casey' }), transcript, { trust });
  assert.equal(r.ok, true);
  assert.equal(r.issuer.state, 'US-TX');
  assert.equal(r.elements[MDL_NAMESPACE].family_name, 'Whitfield');
});

test('someone with no license gets no document, and the check says so', async () => {
  const r = await verifyDeviceResponse(await sampleHolder({ request, sessionTranscript: transcript, person: 'ana' }), transcript, { trust });
  assert.equal(r.ok, false);
  assert.deepEqual(failed(r), [CHECKS.read]);
});

test('a changed element value is caught by its digest', async () => {
  const bytes = altered(await sampleHolder({ request, sessionTranscript: transcript }), (doc) => {
    const items = (issuerSigned(doc).get('nameSpaces') as Map<string, Tagged[]>).get(MDL_NAMESPACE)!;
    const item = decode(items[0].value as Uint8Array) as Map<string, unknown>;
    item.set('elementValue', 'Riviera');
    items[0] = new Tagged(24, encode(item));
  });
  const r = await verifyDeviceResponse(bytes, transcript, { trust });
  assert.equal(r.ok, false);
  assert.deepEqual(failed(r), [CHECKS.digests]);
  assert.equal(r.elements[MDL_NAMESPACE].family_name, undefined);
});

test('a changed issuer signature is caught', async () => {
  const bytes = altered(await sampleHolder({ request, sessionTranscript: transcript }), (doc) => {
    const auth = issuerSigned(doc).get('issuerAuth') as Uint8Array[];
    auth[3] = auth[3].slice();
    auth[3][10] ^= 1;
  });
  const r = await verifyDeviceResponse(bytes, transcript, { trust });
  assert.deepEqual(failed(r), [CHECKS.issuerSignature]);
});

test('an issuer no trust list vouches for is not trusted', async () => {
  const bytes = await sampleHolder({ request, sessionTranscript: transcript });
  for (const options of [{}, { trust: [{ source: 'vical' as const, anchors: [] }] }]) {
    const r = await verifyDeviceResponse(bytes, transcript, options);
    assert.equal(r.ok, false);
    assert.equal(r.issuer.trusted, false);
    assert.equal(r.issuer.trustSource, 'none');
    assert.deepEqual(failed(r), [CHECKS.trust]);
  }
});

test('an expired or not yet valid ID fails', async () => {
  const bytes = respond(request, transcript, 'jordan', new Date('2026-12-14T12:00:00Z'));
  assert.equal((await verifyDeviceResponse(bytes, transcript, { trust, now: new Date('2026-12-20T00:00:00Z') })).ok, true);
  const late = await verifyDeviceResponse(bytes, transcript, { trust, now: new Date('2028-01-01T00:00:00Z') });
  assert.deepEqual(failed(late), [CHECKS.validity]);
  const early = await verifyDeviceResponse(bytes, transcript, { trust, now: new Date('2026-12-01T00:00:00Z') });
  assert.deepEqual(failed(early), [CHECKS.validity]);
});

test('a response made for another session fails the phone’s signature', async () => {
  const bytes = await sampleHolder({ request, sessionTranscript: sampleTranscript('another session') });
  const r = await verifyDeviceResponse(bytes, transcript, { trust });
  assert.deepEqual(failed(r), [CHECKS.device]);
});

test('another person’s phone cannot present a license', async () => {
  const jordan = decode(await sampleHolder({ request, sessionTranscript: transcript, person: 'jordan' })) as Map<string, unknown>;
  const bytes = altered(await sampleHolder({ request, sessionTranscript: transcript, person: 'casey' }), (doc) => {
    doc.set('issuerSigned', (jordan.get('documents') as Map<string, unknown>[])[0].get('issuerSigned'));
  });
  const r = await verifyDeviceResponse(bytes, transcript, { trust });
  assert.deepEqual(failed(r), [CHECKS.device]);
});

test('a MAC from the phone fails without the reader’s session key', async () => {
  const bytes = altered(await sampleHolder({ request, sessionTranscript: transcript }), (doc) => {
    (doc.get('deviceSigned') as Map<string, unknown>).set('deviceAuth', new Map([['deviceMac', [new Uint8Array(0), new Map(), null, new Uint8Array(32)]]]));
  });
  const r = await verifyDeviceResponse(bytes, transcript, { trust });
  assert.deepEqual(failed(r), [CHECKS.device]);
});

test('bytes that are not a response never throw', async () => {
  for (const junk of [new Uint8Array(0), Uint8Array.of(0xff), encode('hello'), encode(new Map([['documents', [1]]])), Uint8Array.of(0x9f, 0x01)]) {
    const r = await verifyDeviceResponse(junk, transcript, { trust });
    assert.equal(r.ok, false);
    assert.deepEqual(failed(r), [CHECKS.read]);
  }
});

test('the worked example in ISO 18013-5 Annex D passes the issuer’s checks', async () => {
  const r = await verifyDeviceResponse(unhex(ANNEX_D.response), unhex(ANNEX_D.transcript), { now: new Date('2021-01-01T00:00:00Z') });
  // Its IACA root is not published with it, and its phone answers with a MAC, so those two cannot pass here.
  assert.deepEqual(failed(r), [CHECKS.trust, CHECKS.device]);
  assert.equal(r.issuer.name, 'utopia ds');
  assert.equal(r.elements[MDL_NAMESPACE].family_name, 'Doe');
  assert.equal(r.elements[MDL_NAMESPACE].issue_date, '2019-10-20');
  assert.ok(r.elements[MDL_NAMESPACE].portrait instanceof Uint8Array);
  assert.equal(r.validity.validUntil, '2021-10-01T13:30:02.000Z');
});

test('with the reader’s session key, the Annex D example passes the phone’s MAC too', async () => {
  const at = { now: new Date('2021-01-01T00:00:00Z') };
  const r = await verifyDeviceResponse(unhex(ANNEX_D.response), unhex(ANNEX_D.transcript), { ...at, readerKey: unhex(ANNEX_D.readerKey) });
  assert.deepEqual(failed(r), [CHECKS.trust]);
  const other = await verifyDeviceResponse(unhex(ANNEX_D.response), unhex(ANNEX_D.transcript), { ...at, readerKey: unhex('11'.repeat(32)) });
  assert.deepEqual(failed(other), [CHECKS.trust, CHECKS.device]);
});

test('a sample phone that answers with a MAC passes with the reader’s session key', async () => {
  const readerKey = p256.utils.randomSecretKey();
  const bytes = altered(await sampleHolder({ request, sessionTranscript: transcript }), (doc) => {
    const payload = deviceAuthenticationBytes(transcript, MDL_DOCTYPE, encode(new Tagged(24, encode(new Map()))));
    const mac = macDevice(unhex(SAMPLE_DEVICE_KEYS.jordan), p256.getPublicKey(readerKey, false), transcript, payload);
    (doc.get('deviceSigned') as Map<string, unknown>).set('deviceAuth', new Map([['deviceMac', mac]]));
  });
  assert.equal((await verifyDeviceResponse(bytes, transcript, { trust, readerKey })).ok, true);
  assert.deepEqual(failed(await verifyDeviceResponse(bytes, sampleTranscript('another session'), { trust, readerKey })), [CHECKS.device]);
});
