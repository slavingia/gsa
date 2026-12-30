// Apple's in-app identity answer: a round trip through our own sealing, and, when Apple's sample is on this
// computer, Apple's Digital ID answer, opened and verified. The sample is not committed: unzip
// https://developer.apple.com/sample-code/wallet/identity_verification_sample.zip outside the repository and set
// APPLE_IDENTITY_SAMPLE to that folder.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { p256 } from '@noble/curves/nist.js';
import { sha256 } from '@noble/hashes/sha2.js';

import { verifyDeviceResponse } from '../mdoc/verify';
import { cbor } from './cbor';
import { hpkeSeal } from './hpke';
import { APPLE_HPKE, appleTranscript, openAppleIdentity } from './apple';
import { newKeyPair } from './keys';

const request = { nonce: Uint8Array.from({ length: 32 }, (_, i) => i), merchantId: 'merchant.example', teamId: 'TEAM123456' };

function seal(key: { publicKey: Uint8Array }, req = request, identity: unknown = new Map<string, unknown>([['version', '1.0'], ['documents', []], ['status', 0]])) {
  const st = appleTranscript(req.nonce, req.merchantId, req.teamId, key.publicKey);
  const { enc, cipherText } = hpkeSeal(key.publicKey, st, new Uint8Array(), cbor(new Map([['identity', identity]])));
  return cbor(new Map<string, unknown>([['algorithm', APPLE_HPKE], ['data', cipherText], ['params', new Map<string, unknown>([['mode', 0], ['pkEm', enc], ['pkRHash', sha256(key.publicKey)], ['infoHash', sha256(st)]])]]));
}

test('an answer sealed to the merchant key opens, with the transcript the device signed', () => {
  const key = newKeyPair();
  const opened = openAppleIdentity(seal(key), key, request);
  assert.deepEqual(opened.sessionTranscript, appleTranscript(request.nonce, request.merchantId, request.teamId, key.publicKey));
  assert.ok(opened.deviceResponse.length > 0);
});

test('an answer for another nonce, merchant or key is refused', () => {
  const key = newKeyPair();
  const sealed = seal(key);
  assert.throws(() => openAppleIdentity(sealed, key, { ...request, nonce: new Uint8Array(32) }), /another request/);
  assert.throws(() => openAppleIdentity(sealed, key, { ...request, merchantId: 'merchant.other' }), /another request/);
  assert.throws(() => openAppleIdentity(sealed, newKeyPair(), request), /another key/);
});

const SAMPLE = process.env.APPLE_IDENTITY_SAMPLE;
const pemBody = (s: string, kind: string) => Buffer.from(s.split(`-----BEGIN ${kind}-----`)[1].split('-----END')[0].replace(/\s/g, ''), 'base64');
function merchantKey(file: string) {
  const der = pemBody(fs.readFileSync(file, 'utf8'), 'EC PRIVATE KEY');
  const secret = Uint8Array.from(der.subarray(7, 39));
  return { secret, publicKey: p256.getPublicKey(secret, false) };
}
const params = (dir: string) => Object.fromEntries(fs.readFileSync(path.join(dir, 'session_transcript_parameters.txt'), 'utf8').split('\n').filter((l) => l.includes(': ')).map((l) => l.split(': ').map((s) => s.trim())));

test("Apple's Digital ID sample opens and every check passes", { skip: !SAMPLE && 'APPLE_IDENTITY_SAMPLE is not set' }, async () => {
  const dir = path.join(SAMPLE!, 'sample_digital_id');
  const hex = (f: string) => Uint8Array.from(Buffer.from(fs.readFileSync(path.join(dir, f), 'utf8').trim(), 'hex'));
  const p = params(dir);
  const key = merchantKey(path.join(dir, 'merchant_encryption.key'));
  const opened = openAppleIdentity(hex('hpke_envelope.cbor'), key, { nonce: Uint8Array.from(Buffer.from(p['Nonce'], 'hex')), merchantId: p['Merchant ID'], teamId: p['Team ID'] });
  assert.deepEqual(opened.sessionTranscript, hex('session_transcript.txt'));
  const root = pemBody(fs.readFileSync(path.join(dir, 'issuer_root.crt'), 'utf8'), 'CERTIFICATE');
  const v = await verifyDeviceResponse(opened.deviceResponse, opened.sessionTranscript, { trust: [{ source: 'state', anchors: [{ certificate: Uint8Array.from(root), name: 'Apple sample issuer' }] }], now: new Date('2026-06-01') });
  assert.equal(v.docType, 'org.iso.23220.photoid.1');
  assert.deepEqual(v.checks.filter((c) => !c.ok), []);
  assert.equal(v.ok, true);
});
