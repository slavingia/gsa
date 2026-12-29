import assert from 'node:assert/strict';
import { test } from 'node:test';

import { p256 } from '@noble/curves/nist.js';

import { b64u, utf8 } from '../online/b64';
import { issuerScheme, json, lifetime, program, simulatorHeader, verifyIncome, walletScheme, type Attribute, type IncomeProof } from './income';
import { linkKeys, recheck } from './income-keys';

const now = 1800000000;

// What the IRS app sends America: one answer, signed with a key made for the visit, and that key's public half.
function answer(under = true) {
  const secret = p256.utils.randomSecretKey();
  const point = p256.getPublicKey(secret, false);
  const key = { kty: 'EC', crv: 'P-256', x: b64u(point.slice(1, 33)), y: b64u(point.slice(33)) };
  const nonce = b64u(new Uint8Array(32).fill(7));
  const attribute: Attribute = { iss: issuerScheme, aud: walletScheme, ...program, nonce, iat: now, exp: now + lifetime, agi_under: under, filing_status: 'single' };
  const input = simulatorHeader('income-proof', 'irs') + '.' + json(attribute);
  return { signed: `${input}.${b64u(p256.sign(utf8(input), secret))}`, challenge: { nonce, iat: now, key } };
}

test('an answer the IRS app gave still checks when its card is shown', async () => {
  const { signed, challenge } = answer();
  const kept = await verifyIncome(signed, challenge, now, linkKeys(challenge.key));
  assert.equal(typeof kept, 'object');
  // The card is shown a minute later, and a week later. Nothing but the answer and its key is at hand.
  assert.deepEqual(await recheck(kept as IncomeProof, undefined, now + 60), kept);
  assert.deepEqual(await recheck(kept as IncomeProof, undefined, now + 7 * 86400), kept);
});

test('it stops checking when it runs out, when it was changed and under another key', async () => {
  const { signed, challenge } = answer();
  const kept = await verifyIncome(signed, challenge, now, linkKeys(challenge.key)) as IncomeProof;
  assert.equal(await recheck(kept, undefined, now + lifetime), 'invalid');
  const [head, , tail] = signed.split('.');
  const other = answer(false);
  assert.equal(await recheck({ ...kept, signed: [head, other.signed.split('.')[1], tail].join('.') }, undefined, now + 60), 'invalid');
  assert.equal(await recheck({ ...kept, challenge: { ...challenge, key: other.challenge.key } }, undefined, now + 60), 'invalid');
});
