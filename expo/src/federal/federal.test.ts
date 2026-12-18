import assert from 'node:assert/strict';
import test from 'node:test';

import { decode, encode, Tagged } from '../mdoc/cbor';
import { SAMPLE_TRUST as LICENSE_TRUST } from '../mdoc/trust';
import { CHECKS } from '../mdoc/verify';
import { openForPin, readPivCard } from '../piv/card';
import { random, sampleCard, samplePin, sampleResponder, sampleSerial, SAMPLE_ROOT, type SampleKind } from '../piv/index';
import { SAMPLE_PIV } from '../piv/sample';
import { FEDERAL_NAMESPACE, FEDERAL_TRUST, sameName } from './credential';
import { issueFrom, tap } from './flow';
import { newDeviceKey, present } from './holder';
import { Refused, SampleIssuer } from './issuer';
import { SHOWN, verifyShown } from './verify';

const NOW = new Date('2027-06-01T12:00:00Z');
const JORDAN = { given: 'Jordan', family: 'Rivera' };
const CASEY = { given: 'Casey', family: 'Morgan' };
const trust = [FEDERAL_TRUST];
const failed = (r: { checks: { name: string; ok: boolean }[] }) => r.checks.filter((c) => !c.ok).map((c) => c.name);

async function setUp(kind: SampleKind = 'piv', withPin = false, person = kind === 'piv' ? JORDAN : CASEY) {
  const responder = sampleResponder(kind, () => NOW);
  const issuer = new SampleIssuer([SAMPLE_ROOT], responder.http, random);
  const device = newDeviceKey(random);
  const card = sampleCard(kind);
  const tapped = await tap(card.transceive, issuer, device);
  let pin;
  if (withPin) {
    const session = await openForPin(card.transceive, random, { contact: false });
    assert.deepEqual(await session.verify(samplePin(kind)), { ok: true });
    pin = await session.authenticate(tapped.challenge);
  }
  const issued = await issueFrom(tapped, issuer, device, person, kind === 'piv' ? 'PIV' : 'CAC', pin, NOW);
  return { responder, issuer, device, card, issued };
}

const show = (s: Awaited<ReturnType<typeof setUp>>, what: Parameters<typeof present>[2], now = NOW, challenge?: Uint8Array) => present(s.issued, s.device, what, { nonce: random(16), now, challenge });

test('a tap issues a credential, and a checker sees only what the holder chose to show', async () => {
  const s = await setUp();
  assert.equal(s.issued.claims.agency, 'Internal Revenue Service');
  assert.equal(s.issued.claims.verification, 'card');
  assert.equal(s.issued.claims.name_matches_card, false);
  const r = await verifyShown(show(s, ['holds_valid_card', 'federal_employee']), { now: NOW, trust, statusList: s.issuer.statusList(NOW), seen: new Set() });
  assert.deepEqual(failed(r), []);
  assert.equal(r.ok, true);
  assert.equal(r.issuer, 'Login.gov');
  assert.deepEqual(r.facts, { holds_valid_card: true, federal_employee: true });
  const more = await verifyShown(show(s, ['federal_employee', 'agency', 'given_name', 'family_name', 'card_expiry']), { now: NOW, trust, statusList: s.issuer.statusList(NOW), seen: new Set() });
  assert.deepEqual(more.facts, { federal_employee: true, agency: 'Internal Revenue Service', given_name: 'Jordan', family_name: 'Rivera', card_expiry: '2031-12-31' });
});

test('with the PIN the credential says so, and the name is the one in the card’s certificate', async () => {
  const s = await setUp('piv', true);
  assert.equal(s.issued.claims.verification, 'card_and_pin');
  assert.equal(s.issued.claims.name_matches_card, true);
  assert.equal(s.issued.result.level, 2);
  const r = await verifyShown(show(s, ['federal_employee', 'verification']), { now: NOW, trust, statusList: s.issuer.statusList(NOW), seen: new Set() });
  assert.deepEqual(r.facts, { federal_employee: true, verification: 'card_and_pin' });
});

test('a CAC gives a service member’s credential', async () => {
  const s = await setUp('cac', true);
  assert.equal(s.issued.claims.card_type, 'CAC');
  assert.equal(s.issued.claims.uniformed_service, true);
  assert.equal(s.issued.claims.federal_employee, false);
  assert.equal(s.issued.claims.agency, 'Department of Defense');
});

test('someone else’s card and PIN do not put your name on a credential', async () => {
  await assert.rejects(setUp('piv', true, CASEY), (e) => e instanceof Refused && e.why === 'name');
  assert.equal(sameName('MORGAN.CASEY.0000000002', 'Casey', 'Morgan'), true);
  assert.equal(sameName('JORDAN RIVERA', 'Jordan', 'Rivers'), false);
});

test('the issuer refuses a read made for another challenge, another phone or used twice', async () => {
  const responder = sampleResponder('piv', () => NOW);
  const issuer = new SampleIssuer([SAMPLE_ROOT], responder.http, random);
  const device = newDeviceKey(random);
  const card = sampleCard('piv');
  const old = await readPivCard(card.transceive, random);
  const request = { devicePoint: device.point, person: JORDAN, cardType: 'PIV' as const };
  await assert.rejects(issuer.issue({ ...request, nonce: issuer.nonce(), read: old }, NOW), (e) => e instanceof Refused && e.why === 'challenge');
  const tapped = await tap(card.transceive, issuer, device);
  const thief = newDeviceKey(random);
  await assert.rejects(issuer.issue({ ...request, devicePoint: thief.point, nonce: tapped.nonce, read: tapped.read }, NOW), (e) => e instanceof Refused && e.why === 'challenge');
  const again = await tap(card.transceive, issuer, device);
  await issuer.issue({ ...request, nonce: again.nonce, read: again.read }, NOW);
  await assert.rejects(issuer.issue({ ...request, nonce: again.nonce, read: again.read }, NOW), (e) => e instanceof Refused && e.why === 'challenge');
});

test('the issuer refuses a revoked card, and refuses when the card’s issuer cannot be reached', async () => {
  for (const [change, why] of [[(r: ReturnType<typeof sampleResponder>) => r.revoke(sampleSerial('piv'), NOW), 'revoked'], [(r: ReturnType<typeof sampleResponder>) => void (r.down = true), 'unreachable']] as const) {
    const responder = sampleResponder('piv', () => NOW);
    change(responder);
    const issuer = new SampleIssuer([SAMPLE_ROOT], responder.http, random);
    const device = newDeviceKey(random);
    const tapped = await tap(sampleCard('piv').transceive, issuer, device);
    await assert.rejects(issueFrom(tapped, issuer, device, JORDAN, 'PIV', undefined, NOW), (e) => e instanceof Refused && e.why === why);
  }
});

test('a changed detail, a changed signature and an issuer off the list all fail', async () => {
  const s = await setUp();
  const options = () => ({ now: NOW, trust, statusList: s.issuer.statusList(NOW), seen: new Set<string>() });
  const alter = (code: Uint8Array, change: (doc: Map<string, unknown>) => void) => {
    const envelope = decode(code) as Map<string, unknown>;
    const response = decode(envelope.get('response') as Uint8Array) as Map<string, unknown>;
    change((response.get('documents') as Map<string, unknown>[])[0]);
    envelope.set('response', encode(response));
    return encode(envelope);
  };
  const lied = alter(show(s, ['federal_employee', 'agency']), (doc) => {
    const items = ((doc.get('issuerSigned') as Map<string, unknown>).get('nameSpaces') as Map<string, Tagged[]>).get(FEDERAL_NAMESPACE)!;
    const item = decode(items[1].value as Uint8Array) as Map<string, unknown>;
    item.set('elementValue', 'Department of State');
    items[1] = new Tagged(24, encode(item));
  });
  const a = await verifyShown(lied, options());
  assert.deepEqual(failed(a), [CHECKS.digests]);
  assert.deepEqual(a.facts, {});
  const forged = alter(show(s, ['federal_employee']), (doc) => {
    const auth = (doc.get('issuerSigned') as Map<string, unknown>).get('issuerAuth') as Uint8Array[];
    auth[3] = auth[3].map((b, i) => (i === 5 ? b ^ 1 : b));
  });
  assert.ok(failed(await verifyShown(forged, options())).includes(CHECKS.issuerSignature));
  const stranger = await verifyShown(show(s, ['federal_employee']), { ...options(), trust: [LICENSE_TRUST] });
  assert.ok(failed(stranger).includes(CHECKS.trust));
  assert.equal(stranger.ok, false);
});

test('a credential shown from another phone fails', async () => {
  const s = await setUp();
  const other = newDeviceKey(random);
  const r = await verifyShown(present(s.issued, other, ['federal_employee'], { nonce: random(16), now: NOW }), { now: NOW, trust, statusList: s.issuer.statusList(NOW), seen: new Set() });
  assert.deepEqual(failed(r), [CHECKS.device]);
});

test('a code shown twice, an old code and a code made for another checker all fail', async () => {
  const s = await setUp();
  const seen = new Set<string>();
  const list = s.issuer.statusList(NOW);
  const code = show(s, ['federal_employee']);
  assert.equal((await verifyShown(code, { now: NOW, trust, statusList: list, seen })).ok, true);
  assert.deepEqual(failed(await verifyShown(code, { now: NOW, trust, statusList: list, seen })), [SHOWN.once]);
  const later = new Date(NOW.getTime() + 61_000);
  assert.deepEqual(failed(await verifyShown(show(s, ['federal_employee']), { now: later, trust, statusList: s.issuer.statusList(later), seen })), [SHOWN.fresh]);
  const redated = decode(show(s, ['federal_employee'])) as Map<string, unknown>;
  (redated.get('handover') as unknown[])[2] = Math.floor(later.getTime() / 1000);
  assert.ok(failed(await verifyShown(encode(redated), { now: later, trust, statusList: s.issuer.statusList(later), seen })).includes(CHECKS.device));
  const mine = random(16);
  assert.equal((await verifyShown(show(s, ['federal_employee'], NOW, mine), { now: NOW, trust, statusList: list, seen, challenge: mine })).ok, true);
  assert.deepEqual(failed(await verifyShown(show(s, ['federal_employee'], NOW, random(16)), { now: NOW, trust, statusList: list, seen, challenge: mine })), [SHOWN.mine]);
  assert.deepEqual(failed(await verifyShown(show(s, ['federal_employee']), { now: NOW, trust, statusList: list, seen, challenge: mine })), [SHOWN.mine]);
});

test('the credential expires, and never outlives the card', async () => {
  const s = await setUp();
  assert.equal(s.issued.validUntil.toISOString(), '2027-07-01T12:00:00.000Z');
  const later = new Date(NOW.getTime() + 31 * 86_400_000);
  assert.deepEqual(failed(await verifyShown(show(s, ['federal_employee'], later), { now: later, trust, statusList: s.issuer.statusList(later), seen: new Set() })), [CHECKS.validity]);
  const nearEnd = new Date('2031-12-20T12:00:00Z');
  const responder = sampleResponder('piv', () => nearEnd);
  const issuer = new SampleIssuer([SAMPLE_ROOT], responder.http, random);
  const device = newDeviceKey(random);
  const issued = await issueFrom(await tap(sampleCard('piv').transceive, issuer, device), issuer, device, JORDAN, 'PIV', undefined, nearEnd);
  assert.equal(issued.validUntil.toISOString(), '2031-12-31T23:59:59.000Z');
});

test('when the card is revoked the credential is withdrawn, and a checker without a current list says no', async () => {
  const s = await setUp();
  const before = s.issuer.statusList(NOW);
  assert.equal((await verifyShown(show(s, ['federal_employee']), { now: NOW, trust, statusList: before, seen: new Set() })).ok, true);
  s.responder.revoke(sampleSerial('piv'), NOW);
  await s.issuer.refresh(NOW);
  const r = await verifyShown(show(s, ['federal_employee']), { now: NOW, trust, statusList: s.issuer.statusList(NOW), seen: new Set() });
  assert.deepEqual(failed(r), [SHOWN.status]);
  assert.deepEqual(r.facts, {});
  assert.deepEqual(failed(await verifyShown(show(s, ['federal_employee']), { now: NOW, trust, seen: new Set() })), [SHOWN.status]);
  const stale = new Date(NOW.getTime() + 2 * 3_600_000);
  assert.deepEqual(failed(await verifyShown(show(s, ['federal_employee'], stale), { now: stale, trust, statusList: before, seen: new Set() })), [SHOWN.status]);
  const bent = before.slice();
  bent[bent.length - 3] ^= 1;
  assert.deepEqual(failed(await verifyShown(show(s, ['federal_employee']), { now: NOW, trust, statusList: bent, seen: new Set() })), [SHOWN.status]);
});

test('a card past its expiry is withdrawn at the next refresh', async () => {
  const s = await setUp();
  const after = new Date('2032-01-02T00:00:00Z');
  await s.issuer.refresh(after);
  const r = await verifyShown(show(s, ['federal_employee'], after), { now: after, trust, statusList: s.issuer.statusList(after), seen: new Set() });
  assert.ok(failed(r).includes(SHOWN.status));
});

test('the card’s own numbers never leave the phone in a code', async () => {
  const s = await setUp('cac', true);
  const code = Buffer.from(show(s, Object.keys(s.issued.claims) as (keyof typeof s.issued.claims)[]));
  const chuid = Buffer.from(SAMPLE_PIV.cards.cac.chuid, 'hex');
  assert.equal(code.includes(chuid.subarray(2, 27)), false, 'FASC-N');
  assert.equal(code.includes(chuid.subarray(29, 45)), false, 'card UUID');
  assert.equal(code.includes(Buffer.from('0000000002')), false, 'the person identifier');
  const usual = show(s, ['uniformed_service', 'agency', 'given_name', 'family_name', 'verification']);
  assert.ok(usual.length < 2900, `the fullest showing fits in one code: ${usual.length} bytes`);
});
