import assert from 'node:assert/strict';
import { test } from 'node:test';

import { expiry, proofing } from './proofing';
import type { ChipRead } from './reader';

const read = (over: Partial<Pick<ChipRead, 'genuine' | 'face'>> = {}, expiryDate = '310115') =>
  ({ genuine: true, face: { uri: 'data:image/jpeg;base64,', kind: 'JPEG' }, ...over, mrz: { expiryDate } }) as Pick<ChipRead, 'genuine' | 'mrz' | 'face'>;
const now = new Date(Date.UTC(2026, 11, 15));

test('a genuine, in-date passport with a photo is the evidence IAL2 asks for', () => {
  assert.deepEqual(proofing(read(), now), { genuine: true, current: true, photo: true, evidence: true });
});

test('a chip that is not genuine is not evidence, whatever else it holds', () => {
  assert.equal(proofing(read({ genuine: false }), now).evidence, false);
});

test('an expired passport is not evidence, and it lasts through its last day', () => {
  assert.equal(proofing(read({}, '261214'), now).current, false);
  assert.equal(proofing(read({}, '261214'), now).evidence, false);
  assert.equal(proofing(read({}, '261215'), now).current, true);
  assert.equal(expiry('261215').toISOString(), '2026-12-15T23:59:59.000Z');
});

test('a read with no photo leaves nothing to match a face against', () => {
  const result = proofing(read({ face: null }), now);
  assert.equal(result.photo, false);
  assert.equal(result.evidence, false);
});

test('a zone with no readable expiry date is not in date', () => {
  assert.equal(proofing(read({}, '<<<<<<'), now).current, false);
});
