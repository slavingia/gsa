import assert from 'node:assert/strict';
import { test } from 'node:test';

import { zipSync } from 'fflate';
import forge from 'node-forge';

import { toBinary, unhex } from '../chip/bytes';
import { certificatesIn, fingerprint, IACA_SOURCES, importSource, stateTrust, type IacaSource } from './iaca';
import { respond, sampleTranscript } from './sample';
import { SAMPLE_ISSUERS } from './sample-keys';
import { MDL_DOCTYPE, MDL_NAMESPACE } from './types';
import { verifyDeviceResponse } from './verify';

const root = unhex(SAMPLE_ISSUERS.OH.root);
const signer = unhex(SAMPLE_ISSUERS.OH.signer);
const pem = (der: Uint8Array) => new TextEncoder().encode(`-----BEGIN CERTIFICATE-----\n${forge.util.encode64(toBinary(der), 64)}\n-----END CERTIFICATE-----\n`);
const source = (over: Partial<IacaSource> = {}): IacaSource => ({ id: 'OH', state: 'US-OH', name: 'Stand-in state', url: 'https://example.gov/root.cer', linkedFrom: 'https://example.gov', seen: '2026-12-14', sha256: [fingerprint(root)], terms: '', ...over });

test('each state missing from AAMVA’s list has an official source and a recorded fingerprint', () => {
  assert.deepEqual(IACA_SOURCES.map((s) => s.id), ['CA', 'HI', 'NM', 'PR', 'WV', 'GOOGLE-US', 'GOOGLE-SANDBOX']);
  assert.deepEqual(IACA_SOURCES.filter((s) => s.sandbox).map((s) => s.id), ['GOOGLE-SANDBOX']);
  for (const s of IACA_SOURCES) {
    assert.match(s.url, /^https:\/\/[a-z.]+\.(gov|google\.com)\//, s.id);
    assert.ok(s.sha256.length >= 1 && s.sha256.every((f) => /^[0-9A-F]{64}$/.test(f)), s.id);
    assert.match(s.seen, /^\d{4}-\d{2}-\d{2}$/);
  }
});

test('a root is read from DER, PEM or a zip archive', () => {
  assert.deepEqual(certificatesIn(root), [root]);
  assert.deepEqual(certificatesIn(pem(root)), [root]);
  assert.deepEqual(certificatesIn(zipSync({ 'Root.cer': root, 'Other.pem': pem(root) })), [root, root]);
  assert.deepEqual(certificatesIn(new TextEncoder().encode('<html>Not found</html>')), []);
});

test('a download is kept only when its fingerprint is the one recorded', () => {
  const { kept, skipped } = importSource(source(), pem(root));
  assert.equal(kept.length, 1);
  assert.equal(kept[0].sha256, fingerprint(root));
  assert.deepEqual(skipped, []);
  const other = unhex(SAMPLE_ISSUERS.TX.root);
  assert.throws(() => importSource(source(), other), /not the one recorded on 2026-12-14/);
  assert.equal(importSource(source(), other, new Date(), true).kept.length, 1);
  assert.throws(() => importSource(source(), new TextEncoder().encode('<html></html>')), /no certificate/);
});

test('a certificate that is not a root, or is out of date, is left out', () => {
  assert.match(importSource(source({ sha256: [fingerprint(signer)] }), signer).skipped[0], /not a self-signed root/);
  assert.match(importSource(source(), root, new Date('2050-01-01')).skipped[0], /outside its dates/);
});

test('an ID signed under an imported root verifies, and says where the root came from', async () => {
  const trust = stateTrust(importSource(source(), root).kept);
  assert.equal(trust?.source, 'state');
  const transcript = sampleTranscript();
  const response = respond({ docType: MDL_DOCTYPE, nameSpaces: { [MDL_NAMESPACE]: { age_over_21: false } } }, transcript, 'jordan');
  const verified = await verifyDeviceResponse(response, transcript, { trust: [trust!] });
  assert.equal(verified.ok, true);
  assert.equal(verified.issuer.trustSource, 'state');
  assert.equal(verified.issuer.name, 'Stand-in state');
  assert.equal(stateTrust(undefined), undefined);
  assert.equal(stateTrust([{ state: 'US-XX', name: 'Broken', hex: '00' }]), undefined);
});
