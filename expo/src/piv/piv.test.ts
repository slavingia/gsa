// The PIV reader against the sample card, and each way a card or a copy of one could try to pass.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';

import { concat, unhex } from '../chip/bytes';
import { channel, openForPin, PinUnavailable, PivError, readPivCard, type PivRead } from './card';
import { checkPiv, pathOf } from './check';
import { decodeFascn, encodeFascn, readChuid } from './chuid';
import { askIssuer, random, readSamplePiv, sampleCard, samplePin, sampleResponder, sampleSerial, SAMPLE_ROOT } from './index';
import { checkOcsp, ocspRequest } from './ocsp';
import { revocationCache, checkRevocation } from './revocation';
import { SAMPLE_PIV } from './sample';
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
  assert.equal(result.agencyCode, '2050');
  assert.equal(result.affiliation, 'Employee');
  assert.equal(result.level, 1);
  assert.equal(result.verified, false, 'revocation has not been asked');
  assert.equal(result.cardExpires, '2031-12-31');
  for (const c of result.checks.slice(0, -1)) assert.equal(c.ok, true, c.title);
  assert.equal(byTitle(result, 'Not revoked'), null);
});

test('reads a card that stores its certificate uncompressed', async () => {
  const card = sampleCard('piv', { compress: false });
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

const PIV = SAMPLE_PIV.cards.piv;
const cardCert = b64(PIV.certificate);
const caCert = b64(PIV.ca);

test('the CAC reads as a Defense card held by a uniformed service member', async () => {
  const { result } = await readSamplePiv(undefined, NOW, 'cac');
  assert.equal(result.ok, true);
  assert.equal(result.agency, 'Department of Defense');
  assert.equal(result.affiliation, 'Uniformed service');
  assert.deepEqual(result.path, ['Sample DoD ID CA', 'Sample Federal Root CA']);
});

test('the card identifier is signed, and a changed expiry or a stripped signature is caught', async () => {
  const { read, result } = await readSamplePiv(undefined, NOW);
  assert.equal(byTitle(result, 'Card identifier signed by its issuer'), true);
  const later = read.chuid.slice();
  const at = Buffer.from(later).indexOf(Buffer.from('20311231'));
  later[at + 3] = 0x39;
  const changed = checkPiv({ ...read, chuid: later }, [SAMPLE_ROOT], NOW);
  assert.equal(changed.cardExpires, '2039-12-31');
  assert.equal(byTitle(changed, 'Card identifier signed by its issuer'), false);
  const stripped = concat(read.chuid.subarray(0, at + 8), unhex('3E00FE00'));
  assert.equal(byTitle(checkPiv({ ...read, chuid: stripped }, [SAMPLE_ROOT], NOW), 'Card identifier signed by its issuer'), false);
  const other = await readSamplePiv(undefined, NOW, 'cac');
  const swapped = checkPiv({ ...read, chuid: other.read.chuid }, [SAMPLE_ROOT], NOW);
  assert.equal(byTitle(swapped, 'Certificate belongs to this card'), false);
});

test('the issuer’s status service says good, and every check then passes', async () => {
  const { read } = await readSamplePiv(undefined, NOW);
  const responder = sampleResponder('piv', () => NOW);
  const revocation = await askIssuer(read.certificate, [SAMPLE_ROOT], responder.http, NOW, false);
  assert.equal(revocation.state, 'good');
  assert.equal(revocation.via, 'ocsp');
  assert.equal(revocation.responder, 'Sample Agency PIV CA status responder');
  const result = checkPiv(read, [SAMPLE_ROOT], NOW, { revocation });
  assert.equal(result.verified, true);
});

test('a revoked card fails, with the date the issuer gave', async () => {
  const { read } = await readSamplePiv(undefined, NOW);
  const responder = sampleResponder('piv', () => NOW);
  responder.revoke(sampleSerial('piv'), new Date('2027-05-20T00:00:00Z'));
  const revocation = await askIssuer(read.certificate, [SAMPLE_ROOT], responder.http, NOW, false);
  assert.equal(revocation.state, 'revoked');
  assert.equal(revocation.revokedAt?.toISOString(), '2027-05-20T00:00:00.000Z');
  const result = checkPiv(read, [SAMPLE_ROOT], NOW, { revocation });
  assert.equal(result.ok, false);
  assert.equal(byTitle(result, 'Not revoked'), false);
});

test('a status service that does not answer leaves the check open, never passed', async () => {
  const { read } = await readSamplePiv(undefined, NOW);
  const responder = sampleResponder('piv', () => NOW);
  responder.down = true;
  const revocation = await askIssuer(read.certificate, [SAMPLE_ROOT], responder.http, NOW, false);
  assert.equal(revocation.state, 'unreachable');
  const result = checkPiv(read, [SAMPLE_ROOT], NOW, { revocation });
  assert.equal(byTitle(result, 'Not revoked'), null);
  assert.equal(result.verified, false);
});

test('a status answer is refused when it is stale, replayed, about another card or signed by someone else', async () => {
  const responder = sampleResponder('piv', () => NOW);
  const nonce = random(16);
  const answer = responder.answer(ocspRequest(cardCert, caCert, nonce));
  assert.equal(checkOcsp(answer, cardCert, caCert, NOW, nonce).state, 'good');
  assert.equal(checkOcsp(answer, cardCert, caCert, new Date(NOW.getTime() + 3 * 86_400_000), nonce).state, 'unreachable');
  assert.equal(checkOcsp(answer, cardCert, caCert, NOW, random(16)).state, 'unreachable');
  assert.equal(checkOcsp(answer, b64(PIV.auth.certificate), caCert, NOW, nonce).state, 'unreachable');
  const bent = answer.slice();
  bent[bent.length - 700] ^= 1;
  assert.equal(checkOcsp(bent, cardCert, caCert, NOW, nonce).state, 'unreachable');
  const other = sampleResponder('cac', () => NOW);
  const foreign = other.answer(ocspRequest(cardCert, caCert, nonce));
  assert.equal(checkOcsp(foreign, cardCert, caCert, NOW, nonce).state, 'unreachable');
  const stranger = sampleResponder('piv', () => NOW).answer(ocspRequest(b64(SAMPLE_PIV.cards.cac.certificate), b64(SAMPLE_PIV.cards.cac.ca)));
  assert.equal(checkOcsp(stranger, b64(SAMPLE_PIV.cards.cac.certificate), b64(SAMPLE_PIV.cards.cac.ca), NOW).state, 'unreachable');
});

test('a good answer is kept until its next update and then asked again', async () => {
  const responder = sampleResponder('piv', () => NOW);
  const cache = revocationCache();
  const ask = (now: Date) => checkRevocation(cardCert, caCert, { http: responder.http, now, cache, random });
  await ask(NOW);
  await ask(new Date(NOW.getTime() + 3_600_000));
  assert.equal(responder.asked, 1);
  const later = new Date(NOW.getTime() + 2 * 86_400_000);
  const again = sampleResponder('piv', () => later);
  await checkRevocation(cardCert, caCert, { http: again.http, now: later, cache, random });
  assert.equal(again.asked, 1);
});

async function withPin(card: ReturnType<typeof sampleCard>, contact: boolean, pin: string) {
  const first = await readPivCard(card.transceive, random);
  const session = await openForPin(card.transceive, random, { contact });
  const before = session.tries();
  const answer = await session.verify(pin);
  return { first, session, before, answer };
}

test('the right PIN over the radio: sealed, verified, and the PIN-protected key answers', async () => {
  const card = sampleCard('piv');
  const { first, session, before, answer } = await withPin(card, false, samplePin('piv'));
  assert.deepEqual(before, { state: 'open', left: 5 });
  assert.deepEqual(answer, { ok: true });
  assert.equal(session.route, 'vci');
  const pin = await session.authenticate();
  const responder = sampleResponder('piv', () => NOW);
  const result = checkPiv(first, [SAMPLE_ROOT], NOW, {
    pin,
    revocation: await askIssuer(first.certificate, [SAMPLE_ROOT], responder.http, NOW, false),
    pinRevocation: await askIssuer(pin.certificate, [SAMPLE_ROOT], responder.http, NOW, false),
  });
  assert.deepEqual(result.checks.filter((c) => c.ok !== true).map((c) => c.title), []);
  assert.equal(result.level, 2);
  assert.equal(result.holder, 'JORDAN RIVERA');
  assert.equal(result.verified, true);
});

test('the PIN never crosses the radio in the clear', async () => {
  const card = sampleCard('piv');
  await withPin(card, false, samplePin('piv'));
  const digits = Buffer.from(samplePin('piv'), 'ascii');
  assert.equal(card.seen.some((apdu) => Buffer.from(apdu).includes(digits)), false);
  const wired = sampleCard('piv', { contact: true });
  await withPin(wired, true, samplePin('piv'));
  assert.equal(wired.seen.filter((apdu) => Buffer.from(apdu).includes(digits)).length, 1, 'through a reader it goes to the card once');
});

test('asking how many tries are left spends none, and a wrong PIN spends one', async () => {
  const card = sampleCard('piv', { contact: true, tries: 3 });
  const session = await openForPin(card.transceive, random, { contact: true });
  assert.deepEqual(session.tries(), { state: 'open', left: 3 });
  assert.equal(card.triesLeft, 3);
  assert.deepEqual(await session.verify('000000'), { ok: false, left: 2, blocked: false });
  assert.equal(card.triesLeft, 2);
  await assert.rejects(session.authenticate(), PivError);
  assert.deepEqual(await session.verify(samplePin('piv')), { ok: true });
});

test('a PIN that is not 6 to 8 digits is never sent', async () => {
  const card = sampleCard('piv', { contact: true });
  const session = await openForPin(card.transceive, random, { contact: true });
  const sent = card.commands;
  for (const bad of ['12345', '123456789', '12a456', '']) await assert.rejects(session.verify(bad), PivError);
  assert.equal(card.commands, sent);
  assert.equal(card.triesLeft, 5);
});

test('a blocked card says so and takes no more tries', async () => {
  const card = sampleCard('piv', { contact: true, tries: 1 });
  const session = await openForPin(card.transceive, random, { contact: true });
  assert.deepEqual(await session.verify('000000'), { ok: false, left: 0, blocked: true });
  await assert.rejects(session.verify(samplePin('piv')), /blocked/);
  const again = await openForPin(card.transceive, random, { contact: true });
  assert.deepEqual(again.tries(), { state: 'blocked' });
});

test('a card without the virtual contact interface asks for a reader, and one that wants a pairing code says so', async () => {
  const old = sampleCard('piv', { vci: false });
  await assert.rejects(openForPin(old.transceive, random, { contact: false }), (e) => e instanceof PinUnavailable && e.why === 'no-vci');
  const bare = sampleCard('piv', { secure: undefined });
  await assert.rejects(openForPin(bare.transceive, random, { contact: false }), (e) => e instanceof PinUnavailable && e.why === 'no-vci');
  const paired = sampleCard('piv', { pairingCode: '65135275' });
  await assert.rejects(openForPin(paired.transceive, random, { contact: false }), (e) => e instanceof PinUnavailable && e.why === 'pairing');
  await assert.rejects(openForPin(paired.transceive, random, { contact: false, pairingCode: '11111111' }), (e) => e instanceof PinUnavailable && e.why === 'pairing');
  const session = await openForPin(paired.transceive, random, { contact: false, pairingCode: '65135275' });
  assert.deepEqual(await session.verify(samplePin('piv')), { ok: true });
});

test('over the radio without secure messaging the card refuses the PIN and its PIN-protected objects', async () => {
  const card = sampleCard('piv');
  const c = channel(card.transceive);
  await c.command(0xa4, 0x04, 0x00, unhex('A000000308000010000100'), 'Select');
  assert.equal((await c.raw(0x20, 0x00, 0x80, new Uint8Array(), false)).status, 0x6982);
  assert.equal((await c.raw(0xcb, 0x3f, 0xff, unhex('5C035FC105'))).status, 0x6982);
});

test('a card that cannot prove its secure messaging key, or whose key is for another card, is caught', async () => {
  const cac = SAMPLE_PIV.cards.cac;
  const wrongKey = sampleCard('piv', { secure: { key: unhex(cac.secure.key), cvc: unhex(PIV.secure.cvc), signer: b64(PIV.secure.signer) } });
  await assert.rejects(openForPin(wrongKey.transceive, random, { contact: false }), /secure messaging key/);
  const borrowed = sampleCard('piv', { secure: { key: unhex(cac.secure.key), cvc: unhex(cac.secure.cvc), signer: b64(cac.secure.signer) } });
  const { first, session } = await withPin(borrowed, false, samplePin('piv'));
  const result = checkPiv(first, [SAMPLE_ROOT], NOW, { pin: await session.authenticate() });
  assert.equal(byTitle(result, 'Radio link sealed with the card’s own key'), false);
});
