// The PIV reader against the sample card, and each way a card or a copy of one could try to pass.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';

import { concat, unhex } from '../chip/bytes';
import { channel, PivError, readPivCard, type PivRead } from './card';
import { checkPiv, pathOf } from './check';
import { decodeFascn, encodeFascn, readChuid } from './chuid';
import { random, readSamplePiv, sampleCard, SAMPLE_ROOT } from './index';
import { SAMPLE_PIV } from './sample';
import { SoftPiv } from './softcard';
import { FEDERAL_PKI, FPKI } from './trust';

const NOW = new Date('2027-06-01T00:00:00Z');
const b64 = (s: string) => new Uint8Array(Buffer.from(s, 'base64'));
const byTitle = (r: ReturnType<typeof checkPiv>, title: string) => r.checks.find((c) => c.title === title)?.ok;

test('reads the sample card and every check passes', async () => {
  const { read, result } = await readSamplePiv(undefined, NOW);
  assert.equal(read.compressed, true);
  assert.equal(read.algorithm, 0x07);
  assert.ok(read.commands > 6, 'long replies came in pieces and the challenge was chained');
  assert.equal(result.ok, true);
  assert.deepEqual(result.path, ['Sample Agency PIV CA', 'Sample Federal Root CA']);
  assert.equal(result.trustedBy?.sample, true);
  assert.equal(result.agencyCode, '9999');
  assert.equal(result.cardExpires, '2031-12-31');
  for (const c of result.checks.slice(0, -1)) assert.equal(c.ok, true, c.title);
  assert.equal(byTitle(result, 'Not revoked'), null);
});

test('reads a card that stores its certificate uncompressed', async () => {
  const card = new SoftPiv({ certificate: b64(SAMPLE_PIV.certificate), chuid: unhex(SAMPLE_PIV.chuid), keyPem: SAMPLE_PIV.key, compress: false });
  const read = await readPivCard(card.transceive, random);
  assert.equal(read.compressed, false);
  assert.equal(checkPiv(read, [SAMPLE_ROOT], NOW).ok, true);
});

test('the sample card does not chain to the Federal PKI', async () => {
  const { read } = await readSamplePiv(undefined, NOW);
  const r = checkPiv(read, [FEDERAL_PKI], NOW);
  assert.equal(byTitle(r, 'Issuer chains to a trusted root'), false);
  assert.equal(r.ok, false);
});

test('a copied certificate without the card cannot answer the challenge', async () => {
  const { read } = await readSamplePiv(undefined, NOW);
  // A replayed answer: the signature the card gave for another challenge.
  const replay: PivRead = { ...read, challenge: random(32) };
  assert.equal(byTitle(checkPiv(replay, [SAMPLE_ROOT], NOW), 'Answered a fresh challenge'), false);
  const forged: PivRead = { ...read, response: read.response.map((b, i) => (i === 10 ? b ^ 1 : b)) };
  assert.equal(checkPiv(forged, [SAMPLE_ROOT], NOW).ok, false);
});

test('a certificate moved onto another card does not match its identifier', async () => {
  const { read } = await readSamplePiv(undefined, NOW);
  const other = readChuid(read.chuid);
  const fascn = encodeFascn({ ...decodeFascn(other.fascn!), credential: '000002' });
  const chuid = concat(unhex('3019'), fascn, unhex('3410'), random(16), read.chuid.subarray(2 + 25 + 2 + 16));
  const r = checkPiv({ ...read, chuid }, [SAMPLE_ROOT], NOW);
  assert.equal(byTitle(r, 'Certificate belongs to this card'), false);
});

test('an expired card and certificate fail', async () => {
  const { read } = await readSamplePiv(undefined, NOW);
  const r = checkPiv(read, [SAMPLE_ROOT], new Date('2033-01-01T00:00:00Z'));
  assert.equal(byTitle(r, 'Certificate in date'), false);
  assert.equal(byTitle(r, 'Card in date'), false);
});

test('the keys that need a PIN refuse to sign', async () => {
  const card = sampleCard();
  const c = channel(card.transceive);
  await c.command(0xa4, 0x04, 0x00, unhex('A000000308000010000100'), 'Select');
  await assert.rejects(c.command(0x87, 0x07, 0x9a, unhex('7C0682008104DEADBEEF'), 'PIV Authentication key'), PivError);
});

test('a FASC-N survives encoding, and a flipped bit is caught', () => {
  const f = { agency: '2050', system: '0009', credential: '123456', series: '0', issue: '1', person: '1234567890', category: '1', organization: '2050', association: '1' };
  const bytes = encodeFascn(f);
  assert.deepEqual(decodeFascn(bytes), f);
  const bad = bytes.slice();
  bad[7] ^= 0x10;
  assert.throws(() => decodeFascn(bad));
});

test('the Federal PKI bundle is rooted in the published Federal Common Policy CA G2', () => {
  const root = b64(FPKI.root);
  assert.equal(createHash('sha256').update(root).digest('hex'), '5f9aecc24616b2191372600dd80f6dd320c8ca5a0ceb7f09c985ebf0696934fc');
  assert.ok(FPKI.cas.length > 50);
});

test('Treasury, which issues IRS cards, and DoD, which issues CACs, chain to the Federal root', () => {
  const now = new Date(FPKI.fetched);
  const find = (name: string) => FPKI.cas.map(b64).filter((der) => Buffer.from(der).includes(Buffer.from(name)));
  const ocio = find('OCIO CA');
  assert.ok(ocio.length > 0);
  assert.ok(ocio.some((der) => pathOf(der, FEDERAL_PKI, now)?.at(-1) === 'Federal Common Policy CA G2'));
  const dodId = find('DOD ID CA-');
  assert.ok(dodId.length > 0);
  const path = pathOf(dodId[0], FEDERAL_PKI, now);
  assert.ok(path && path.some((n) => /Bridge/.test(n)), `DoD reaches the root through the Federal Bridge: ${path?.join(' → ')}`);
});

test('State and USPTO, whose repositories are often down, still chain to the Federal root', () => {
  const now = new Date(FPKI.fetched);
  for (const name of ['U.S. Department of State PIV CA3', 'USPTO_INTR_CA1']) {
    const found = FPKI.cas.map(b64).filter((der) => Buffer.from(der).includes(Buffer.from(name)));
    assert.ok(found.length > 0, name);
    assert.ok(found.some((der) => pathOf(der, FEDERAL_PKI, now)?.at(-1) === 'Federal Common Policy CA G2'), name);
  }
});
