// Reads a VICAL made with the sample keys, and AAMVA's own when one has been fetched with `npm run vical`.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { unhex } from '../chip/bytes';
import { encode, Tagged } from './cbor';
import { signSign1 } from './cose';
import { sampleHolder, sampleTranscript } from './sample';
import { SAMPLE_ISSUERS } from './sample-keys';
import { parseVical, SAMPLE_TRUST, VICAL } from './trust';
import { MDL_DOCTYPE, MDL_NAMESPACE } from './types';
import { verifyDeviceResponse } from './verify';

/** A list in the shape of ISO 18013-5 Annex C, naming the sample Ohio root, signed with the sample Ohio signer. */
function sampleVical() {
  const ohio = SAMPLE_ISSUERS.OH;
  const vical = new Map<string, unknown>([
    ['version', '1.0'],
    ['vicalProvider', 'Sample provider'],
    ['date', new Tagged(0, '2026-12-01T00:00:00Z')],
    ['vicalIssueID', 7],
    ['certificateInfos', [new Map<string, unknown>([['certificate', unhex(ohio.root)], ['serialNumber', new Tagged(2, Uint8Array.of(1))], ['ski', new Uint8Array(20)], ['docType', [MDL_DOCTYPE]], ['issuingCountry', 'US'], ['stateOrProvinceName', 'US-OH']])]],
  ]);
  return signSign1(unhex(ohio.signerKey), encode(vical), new Map([[33, unhex(ohio.signer)]]));
}

test('a VICAL is read, its signature checked, and each root given its jurisdiction', () => {
  const v = parseVical(encode(sampleVical()));
  assert.equal(v.signatureOk, true);
  assert.equal(v.provider, 'Sample provider');
  assert.equal(v.issued, '2026-12-01T00:00:00.000Z');
  assert.equal(v.version, '1.0');
  assert.deepEqual(
    v.anchors.map(({ name, country, state }) => ({ name, country, state })),
    [{ name: 'Design concept, sample data', country: 'US', state: 'US-OH' }],
  );
});

test('a changed VICAL fails its signature', () => {
  const signed = sampleVical();
  signed[3] = (signed[3] as Uint8Array).slice();
  (signed[3] as Uint8Array)[0] ^= 1;
  assert.equal(parseVical(encode(signed)).signatureOk, false);
});

test('an ID whose root is on a VICAL is trusted through it', async () => {
  const transcript = sampleTranscript();
  const bytes = await sampleHolder({ request: { docType: MDL_DOCTYPE, nameSpaces: { [MDL_NAMESPACE]: { age_over_21: false } } }, sessionTranscript: transcript });
  const r = await verifyDeviceResponse(bytes, transcript, { trust: [parseVical(encode(sampleVical()))] });
  assert.equal(r.ok, true);
  assert.equal(r.issuer.trustSource, 'vical');
  assert.equal(r.issuer.state, 'US-OH');
  // Casey's Texas root is not on that list.
  const casey = await verifyDeviceResponse(await sampleHolder({ request: { docType: MDL_DOCTYPE, nameSpaces: {} }, sessionTranscript: transcript, person: 'casey' }), transcript, { trust: [parseVical(encode(sampleVical()))] });
  assert.equal(casey.issuer.trusted, false);
});

test('the sample trust list holds the sample roots', () => {
  assert.deepEqual(SAMPLE_TRUST.anchors.map((a) => a.state), ['US-OH', 'US-TX']);
});

test('AAMVA’s VICAL, when fetched, is signed and names US jurisdictions', { skip: !VICAL && 'no VICAL fetched (npm run vical)' }, () => {
  const v = VICAL as ReturnType<typeof parseVical>;
  assert.equal(v.signatureOk, true);
  assert.ok(v.anchors.length > 0);
  assert.ok(v.anchors.every((a) => a.country === 'US' && /^US-[A-Z]{2}$/.test(a.state ?? '')));
});
