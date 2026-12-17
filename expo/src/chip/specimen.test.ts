import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readSample } from './index';
import { unhex } from './bytes';
import { checkEvidence, evidenceFrom } from './evidence';
import { parseExtras } from './reader';
import { SAMPLE_ANCHOR } from './sample';

const DG1_TD2 = '614B5F1F48493C55544F4552494B53534F4E3C3C414E4E413C4D415249413C3C3C3C3C3C3C3C3C3C3C4432333134353839303755544F3734303831323246313230343135393C3C3C3C3C3C3C36';
const DG11 = '6B605C0A5F0E5F115F425F125F135F0E0D534D4954483C3C4A4F484E3C4A5F110A414E59544F574E3C4D4E5F4217313233204D41504C452052443C414E59544F574E3C4D4E5F120B31363132353535313231325F130C54524156454C3C4147454E54';

const encode = (hexed: string) => Buffer.from(unhex(hexed)).toString('base64');

test('the standard’s specimen data groups are read as the standard prints them', () => {
  assert.deepEqual(parseExtras(unhex(DG11)), { fullName: 'SMITH JOHN J', placeOfBirth: 'ANYTOWN MN', address: '123 MAPLE RD ANYTOWN MN' });
});

test('a specimen first data group under another chip’s security object is refused, and its expired date is seen', async () => {
  const read = await readSample();
  const evidence = evidenceFrom(read, 'nonce');
  const swapped = checkEvidence({ ...evidence, data_groups: { ...evidence.data_groups, '1': encode(DG1_TD2) } }, [SAMPLE_ANCHOR], new Date('2026-12-16T00:00:00Z'));
  assert.equal(swapped.ok, false);
  assert.equal(swapped.claims, null);
  assert.ok(swapped.reasons.includes('A file does not match the security object'));
  assert.ok(swapped.reasons.includes('The document has expired'));
  assert.equal(swapped.reasons.includes('The check digits in the zone are wrong'), false);
});
