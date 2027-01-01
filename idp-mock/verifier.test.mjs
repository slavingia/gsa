import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, test } from 'node:test';

import { createApp } from './server.mjs';
import { createVerifier, ROSTER, STARTS_PER_HOUR } from './verifier.mjs';

// A stand-in for the identity provider's accounts: "agent" is on the roster, "person" and "other" are not.
function fakeIdp() {
  const people = {
    agent: { email: 'jordan.rivera@example.com', identity_verified: true },
    person: { email: 'casey.morgan@example.com', identity_verified: false },
    other: { email: 'someone@example.com', identity_verified: false },
    done: { email: 'done@example.com', identity_verified: true },
  };
  const accepted = [];
  return {
    accepted,
    inbox: [],
    account(bearer) {
      if (!people[bearer]) throw new Error('session_invalid');
      return people[bearer];
    },
    passkeysOf: () => [],
    acceptChipEvidence: (bearer, claims, evidence) => accepted.push({ bearer, claims, evidence }),
  };
}

const harness = (challenge) => ({ credential_id: 'x', client_data_json: Buffer.from(JSON.stringify({ type: 'webauthn.get', challenge, origin: 'harness' })).toString('base64'), authenticator_data: '', signature: '' });
const DOC = { type: 'passport', first_name: 'ANA', last_name: 'LIMA', dob: '1991-02-17', document_number: 'X0000000', expiration_date: '2034-01-01', issuing_country_code: 'USA' };
const ADDRESS = { address1: '1 Sample St', address2: '', city: 'Sample City', state: 'DC', zip_code: '20001' };

function rig(options = {}) {
  let clock = Date.parse('2026-12-31T12:00:00Z');
  const idp = fakeIdp();
  const verifier = createVerifier({ idp, issuer: 'https://idp.example', now: () => clock, mockDocument: true, harness: true, ...options });
  const call = (method, path, bearer, body = {}, query = '', device = null) => {
    const out = verifier.handle({ method, path, bearer, body, query: new URLSearchParams(query), attested: { configured: false }, device });
    return out;
  };
  return { idp, verifier, call, tick: (ms) => (clock += ms) };
}

async function throughAttestation(r) {
  const started = r.call('POST', '/api/verifier_agent/verifications', 'agent');
  const id = started.json.id;
  assert.equal(r.call('POST', '/api/verifier_agent/consent', 'person', { code: started.json.consent.code }).json.status, 'consented');
  const { nonce } = r.call('GET', `/api/verifier_agent/verifications/${id}/evidence`, 'agent').json;
  assert.equal(r.call('POST', `/api/verifier_agent/verifications/${id}/evidence`, 'agent', { nonce, mock_document: DOC }).json.status, 'evidence_verified');
  const { challenge } = r.call('POST', `/api/verifier_agent/verifications/${id}/attestation/challenge`, 'agent').json;
  assert.equal(r.call('POST', `/api/verifier_agent/verifications/${id}/attestation`, 'agent', { face_matches: true, statement: 'in_person_v1', webauthn: harness(challenge) }).json.status, 'awaiting_subject');
  return id;
}

test('only a person on the roster is an agent, and the answer says nothing more', () => {
  const r = rig();
  assert.deepEqual(r.call('GET', '/api/verifier_agent', null).json, { error: 'unauthorized' });
  assert.deepEqual(r.call('GET', '/api/verifier_agent', 'person').json, { active: false });
  const me = r.call('GET', '/api/verifier_agent', 'agent').json;
  assert.equal(me.active, true);
  assert.deepEqual(Object.keys(me.agent).sort(), ['agency', 'expires_at', 'id', 'location_id', 'name', 'trained_until']);
  assert.equal(r.call('POST', '/api/verifier_agent/verifications', 'person').status, 403);
});

test('a start gives a code of eight and a link whose last part is the code', () => {
  const r = rig();
  const started = r.call('POST', '/api/verifier_agent/verifications', 'agent');
  assert.equal(started.status, 201);
  assert.match(started.json.consent.code, /^[A-Z0-9]{8}$/);
  assert.equal(started.json.consent.url, `https://idp.example/verify/agent/${started.json.consent.code}`);
  assert.equal(started.json.agency, 'Bureau of Lakes and Ferries');
});

test('the whole way through: consent, evidence, attestation, the person’s own number, then verified', async () => {
  const r = rig();
  const id = await throughAttestation(r);
  const waiting = r.call('GET', '/api/verifier_agent/subject', 'person', {}, `verification_id=${id}`).json;
  assert.equal(waiting.status, 'awaiting_subject');
  assert.deepEqual(waiting.document, { type: 'passport' });
  assert.equal(r.call('POST', '/api/verifier_agent/subject', 'person', { verification_id: id, ssn: '900-12-3456', phone: '+1 202 555 0123', residential_address: ADDRESS }).status, 202);
  assert.equal(r.call('GET', `/api/verifier_agent/verifications/${id}`, 'agent').json.status, 'proofing');
  r.tick(2000);
  const done = r.call('GET', `/api/verifier_agent/verifications/${id}`, 'agent').json;
  assert.equal(done.status, 'verified');
  assert.deepEqual(done.result, { success: true, reason: null });
  assert.equal(r.idp.accepted[0].evidence, 'verifier_agent');
  assert.equal(r.idp.inbox.length, 1);
});

test('the agent never reads a name, a birth date, a number or the address', async () => {
  const r = rig();
  const id = await throughAttestation(r);
  r.call('POST', '/api/verifier_agent/subject', 'person', { verification_id: id, ssn: '900123456', phone: '2025550123', residential_address: ADDRESS });
  r.tick(2000);
  const seen = JSON.stringify([r.call('GET', `/api/verifier_agent/verifications/${id}`, 'agent').json, r.verifier.events]);
  for (const secret of ['ANA', 'LIMA', '1991', '900123456', '3456', '5550123', 'Sample St', 'X0000000']) assert.ok(!seen.includes(secret), secret);
});

test('only the person who consented can read or finish it', async () => {
  const r = rig();
  const id = await throughAttestation(r);
  assert.equal(r.call('GET', '/api/verifier_agent/subject', 'other', {}, `verification_id=${id}`).status, 404);
  assert.equal(r.call('POST', '/api/verifier_agent/subject', 'other', { verification_id: id, ssn: '900123456', phone: '2025550123', residential_address: ADDRESS }).status, 404);
  assert.equal(r.call('GET', '/api/verifier_agent/subject', 'agent', {}, `verification_id=${id}`).status, 404);
});

test('consent refuses the agent themselves, a verified account and a wrong code', () => {
  const r = rig();
  const { code } = r.call('POST', '/api/verifier_agent/verifications', 'agent').json.consent;
  assert.equal(r.call('POST', '/api/verifier_agent/consent', 'agent', { code }).json.error, 'self');
  assert.equal(r.call('POST', '/api/verifier_agent/consent', 'done', { code }).json.error, 'already_verified');
  assert.equal(r.call('GET', '/api/verifier_agent/consent', 'person', {}, 'code=AAAAAAAA').status, 404);
  assert.equal(r.call('GET', '/api/verifier_agent/consent', 'person', {}, `code=${code.toLowerCase()}`).json.agency, 'Bureau of Lakes and Ferries');
});

test('evidence takes a fresh nonce once, and nothing before consent', () => {
  const r = rig();
  const { id, consent } = r.call('POST', '/api/verifier_agent/verifications', 'agent').json;
  assert.equal(r.call('GET', `/api/verifier_agent/verifications/${id}/evidence`, 'agent').json.error, 'not_ready');
  r.call('POST', '/api/verifier_agent/consent', 'person', { code: consent.code });
  const asked = r.call('GET', `/api/verifier_agent/verifications/${id}/evidence`, 'agent').json;
  assert.deepEqual({ ...asked, nonce: 'n' }, { nonce: 'n', expires_in: 300, passport_chip: true, mdl_proximity: false });
  assert.equal(r.call('POST', `/api/verifier_agent/verifications/${id}/evidence`, 'agent', { nonce: 'wrong', mock_document: DOC }).json.error, 'nonce');
  assert.equal(r.call('POST', `/api/verifier_agent/verifications/${id}/evidence`, 'agent', { nonce: asked.nonce, mock_document: DOC }).json.error, 'nonce');
  const again = r.call('GET', `/api/verifier_agent/verifications/${id}/evidence`, 'agent').json;
  assert.equal(r.call('POST', `/api/verifier_agent/verifications/${id}/evidence`, 'agent', { nonce: again.nonce, mdl_proximity: { device_response: '', session_transcript: '' } }).json.error, 'mdl_unavailable');
});

test('a chip read without its face picture is refused', () => {
  const r = rig();
  const { id, consent } = r.call('POST', '/api/verifier_agent/verifications', 'agent').json;
  r.call('POST', '/api/verifier_agent/consent', 'person', { code: consent.code });
  const { nonce } = r.call('GET', `/api/verifier_agent/verifications/${id}/evidence`, 'agent').json;
  const out = r.call('POST', `/api/verifier_agent/verifications/${id}/evidence`, 'agent', { nonce, passport_chip: { sod: '', data_groups: { 1: '' } } });
  assert.equal(out.status, 422);
  assert.ok(['portrait_missing', 'malformed'].includes(out.json.error), out.json.error);
});

test('attestation needs the box, the statement and a passkey over this challenge', () => {
  const r = rig();
  const { id, consent } = r.call('POST', '/api/verifier_agent/verifications', 'agent').json;
  r.call('POST', '/api/verifier_agent/consent', 'person', { code: consent.code });
  assert.equal(r.call('POST', `/api/verifier_agent/verifications/${id}/attestation`, 'agent', { face_matches: true, statement: 'in_person_v1' }).json.error, 'evidence_required');
  const { nonce } = r.call('GET', `/api/verifier_agent/verifications/${id}/evidence`, 'agent').json;
  r.call('POST', `/api/verifier_agent/verifications/${id}/evidence`, 'agent', { nonce, mock_document: DOC });
  let { challenge } = r.call('POST', `/api/verifier_agent/verifications/${id}/attestation/challenge`, 'agent').json;
  assert.equal(r.call('POST', `/api/verifier_agent/verifications/${id}/attestation`, 'agent', { face_matches: false, statement: 'in_person_v1', webauthn: harness(challenge) }).json.error, 'attestation_required');
  ({ challenge } = r.call('POST', `/api/verifier_agent/verifications/${id}/attestation/challenge`, 'agent').json);
  assert.equal(r.call('POST', `/api/verifier_agent/verifications/${id}/attestation`, 'agent', { face_matches: true, statement: 'in_person_v1', webauthn: harness('old') }).json.error, 'passkey_failed');
  ({ challenge } = r.call('POST', `/api/verifier_agent/verifications/${id}/attestation/challenge`, 'agent').json);
  assert.equal(r.call('POST', `/api/verifier_agent/verifications/${id}/attestation`, 'agent', { face_matches: true, statement: 'in_person_v1', webauthn: harness(challenge) }).json.status, 'awaiting_subject');
});

test('the person cannot finish before the agent attests, nor after the agent is removed', async () => {
  const r = rig();
  const { id, consent } = r.call('POST', '/api/verifier_agent/verifications', 'agent').json;
  r.call('POST', '/api/verifier_agent/consent', 'person', { code: consent.code });
  assert.equal(r.call('POST', '/api/verifier_agent/subject', 'person', { verification_id: id, ssn: '900123456', phone: '2025550123', residential_address: ADDRESS }).json.error, 'not_ready');
  const later = await throughAttestation(r);
  r.verifier.remove('roster-0001');
  assert.equal(r.call('POST', '/api/verifier_agent/subject', 'person', { verification_id: later, ssn: '900123456', phone: '2025550123', residential_address: ADDRESS }).json.error, 'agent_inactive');
  assert.equal(r.call('GET', `/api/verifier_agent/verifications/${later}`, 'agent').status, 403);
  assert.deepEqual(r.call('GET', '/api/verifier_agent', 'agent').json, { active: false });
});

test('a wrong number names the fields, and three tries is the most', async () => {
  const r = rig();
  const id = await throughAttestation(r);
  const out = r.call('POST', '/api/verifier_agent/subject', 'person', { verification_id: id, ssn: '000123456', phone: '12', residential_address: { ...ADDRESS, zip_code: 'x' } });
  assert.deepEqual(out.json, { error: 'invalid', fields: ['ssn', 'phone', 'zip_code'] });
  r.call('POST', '/api/verifier_agent/subject', 'person', { verification_id: id });
  r.call('POST', '/api/verifier_agent/subject', 'person', { verification_id: id });
  assert.equal(r.call('POST', '/api/verifier_agent/subject', 'person', { verification_id: id, ssn: '900123456', phone: '2025550123', residential_address: ADDRESS }).status, 429);
});

test('a number the records do not match fails, and says only that', async () => {
  const r = rig();
  const id = await throughAttestation(r);
  r.call('POST', '/api/verifier_agent/subject', 'person', { verification_id: id, ssn: '900129999', phone: '2025550123', residential_address: ADDRESS });
  r.tick(2000);
  assert.deepEqual(r.call('GET', `/api/verifier_agent/verifications/${id}`, 'agent').json.result, { success: false, reason: 'resolution_failed' });
  assert.equal(r.idp.accepted.length, 0);
});

test('a code runs out after ten minutes, and a cancel is final', () => {
  const r = rig();
  const first = r.call('POST', '/api/verifier_agent/verifications', 'agent').json;
  r.tick(10 * 60_000 + 1);
  assert.equal(r.call('GET', `/api/verifier_agent/verifications/${first.id}`, 'agent').json.status, 'expired');
  assert.equal(r.call('POST', '/api/verifier_agent/consent', 'person', { code: first.consent.code }).status, 404);
  const second = r.call('POST', '/api/verifier_agent/verifications', 'agent').json;
  assert.equal(r.call('DELETE', `/api/verifier_agent/verifications/${second.id}`, 'agent').json.status, 'cancelled');
  assert.equal(r.call('POST', '/api/verifier_agent/consent', 'person', { code: second.consent.code }).status, 404);
});

test('an agent may start only so many an hour', () => {
  const r = rig();
  for (let i = 0; i < STARTS_PER_HOUR; i += 1) assert.equal(r.call('POST', '/api/verifier_agent/verifications', 'agent').status, 201);
  assert.equal(r.call('POST', '/api/verifier_agent/verifications', 'agent').json.error, 'rate_limited');
  r.tick(3_600_001);
  assert.equal(r.call('POST', '/api/verifier_agent/verifications', 'agent').status, 201);
});

test('an agent can flag a possible fraud; it ends at once and the person sees only a cancellation', async () => {
  const r = rig();
  const { id, consent } = r.call('POST', '/api/verifier_agent/verifications', 'agent').json;
  r.call('POST', '/api/verifier_agent/consent', 'person', { code: consent.code });
  assert.deepEqual(r.call('POST', `/api/verifier_agent/verifications/${id}/flag`, 'agent', { reason: 'looks_odd' }).json, { error: 'invalid_reason' });
  assert.deepEqual(r.call('POST', `/api/verifier_agent/verifications/${id}/flag`, 'agent', { reason: 'face_mismatch' }).json, { status: 'cancelled' });
  const seen = r.call('GET', '/api/verifier_agent/subject', 'person', {}, `verification_id=${id}`).json;
  assert.equal(seen.status, 'cancelled');
  assert.ok(!JSON.stringify(seen).includes('face_mismatch') && !JSON.stringify(seen).includes('flag'));
  assert.equal(r.call('GET', `/api/verifier_agent/verifications/${id}/evidence`, 'agent').status, 410);
  assert.equal(r.verifier.events.at(-1).reason, 'face_mismatch');
});

test('a verified result records the non-biometric, on-site pathway', async () => {
  const r = rig();
  const id = await throughAttestation(r);
  r.call('POST', '/api/verifier_agent/subject', 'person', { verification_id: id, ssn: '900123456', phone: '2025550123', residential_address: ADDRESS });
  r.tick(2000);
  r.call('GET', `/api/verifier_agent/verifications/${id}`, 'agent');
  const done = r.verifier.events.find((e) => e.name === 'verifier_agent_verification_completed');
  assert.deepEqual([done.verification_pathway, done.comparison_method, done.attendance], ['non_biometric', 'visual_comparison_by_agent', 'on_site']);
});

const app = createServer(createApp({ fixtures: true }));
await new Promise((done) => app.listen(0, '127.0.0.1', done));
const base = `http://127.0.0.1:${app.address().port}`;
after(() => app.close());

test('over HTTP: the session cookie signs in, a GET hands out the CSRF token, and a POST without it is refused', async () => {
  const signed = await fetch(`${base}/mock/session`, { redirect: 'manual' });
  const cookie = signed.headers.get('set-cookie').split(';')[0];
  const me = await fetch(`${base}/api/verifier_agent`, { headers: { cookie } });
  assert.equal((await me.json()).active, true);
  const csrf = me.headers.get('x-csrf-token');
  assert.ok(csrf);
  assert.equal((await fetch(`${base}/api/verifier_agent/verifications`, { method: 'POST', headers: { cookie } })).status, 403);
  const started = await fetch(`${base}/api/verifier_agent/verifications`, { method: 'POST', headers: { cookie, 'X-CSRF-Token': csrf } });
  assert.equal(started.status, 201);
  assert.equal((await fetch(`${base}/api/verifier_agent`)).status, 401);
});

test('an agent whose yearly test lapsed is told so, and can do nothing', async () => {
  const r = rig({ roster: [{ ...ROSTER[0], trained_on: '2025-12-31' }] });
  assert.equal(r.call('GET', '/api/verifier_agent', 'agent').json.active, true, 'the last day counts');
  const later = await throughAttestation(r);
  r.tick(86_400_000);
  assert.deepEqual(r.call('GET', '/api/verifier_agent', 'agent').json, { active: false, reason: 'training_expired' });
  assert.deepEqual(r.call('POST', '/api/verifier_agent/verifications', 'agent'), { status: 403, json: { error: 'training_expired' } });
  assert.equal(r.call('POST', '/api/verifier_agent/subject', 'person', { verification_id: later, ssn: '900123456', phone: '2025550123', residential_address: ADDRESS }).json.error, 'agent_inactive');
});

test('with managed phones required, only a phone with the agency’s token can verify', () => {
  const r = rig({ managedDevice: 'token-from-mdm' });
  const ask = (device) => r.call('GET', '/api/verifier_agent', 'agent', {}, '', device).json;
  assert.deepEqual(ask(null), { active: false, reason: 'device_not_managed' });
  assert.deepEqual(ask('another'), { active: false, reason: 'device_not_managed' });
  assert.equal(ask('token-from-mdm').active, true);
  assert.equal(r.call('POST', '/api/verifier_agent/verifications', 'agent').json.error, 'device_not_managed');
  assert.deepEqual(r.call('GET', '/api/verifier_agent', 'person').json, { active: false }, 'nobody else is told anything');
});

test('a person who gives the agent’s own phone number is stopped, and neither phone says why', async () => {
  const r = rig({ roster: [{ ...ROSTER[0], phone: '+1 202 555 0188' }] });
  const id = await throughAttestation(r);
  assert.deepEqual(r.call('POST', '/api/verifier_agent/subject', 'person', { verification_id: id, ssn: '900123456', phone: '(202) 555-0188', residential_address: ADDRESS }), { status: 202, json: { status: 'failed' } });
  assert.deepEqual(r.call('GET', `/api/verifier_agent/verifications/${id}`, 'agent').json.result, { success: false, reason: 'not_verified' });
  assert.deepEqual(r.verifier.events.at(-1).risk_signals, ['shared_phone', 'rapid_comparison']);
  assert.equal(r.idp.accepted.length, 0);
});
