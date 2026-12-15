import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { outcomeOf } from './outcome';

test('only approved, rejected or undecided comes out of a finished check', () => {
  assert.deepEqual(outcomeOf({ outcome: 'approved' }), { kind: 'approved' });
  assert.deepEqual(outcomeOf({ outcome: 'Rejected' }), { kind: 'rejected' });
  assert.deepEqual(outcomeOf({ outcome: 'somethingNew' }), { kind: 'undecided' });
});

test('an error says what to do, and never passes for an approval', () => {
  assert.match((outcomeOf({ outcome: 'error', error: 'notAllowed' }) as { why: string }).why, /Display Only/);
  assert.equal(outcomeOf({ outcome: 'error', error: 'approved' }).kind, 'failed');
  assert.equal(outcomeOf(null).kind, 'failed');
  assert.equal(outcomeOf({}).kind, 'failed');
});

test('the entitlement is added only when asked for, under Apple’s name for it', () => {
  const plugin = readFileSync('plugins/with-id-verifier.js', 'utf8');
  assert.match(plugin, /com\.apple\.developer\.proximity-reader\.identity\.display/);
  assert.match(plugin, /if \(!enabled\) return config;/);
  const swift = readFileSync('modules/id-verifier/ios/IdVerifierModule.swift', 'utf8');
  assert.match(swift, /MobileDriversLicenseDisplayRequest\(/);
  // A Digital ID made from a passport is a photo ID, so the request must allow one beside a license.
  assert.match(swift, /allowedDocumentTypes: \[\.driversLicense, \.photoID\]/);
  assert.doesNotMatch(swift, /DataRequest/);
});
