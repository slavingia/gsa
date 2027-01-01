import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';

import { checkChipRead } from './chip.mjs';
import { checkAssertion, WebauthnError } from './webauthn.mjs';

// The mock of in-person verification by an agency's authorized employees ("verifier agents"). An agency keeps a
// roster of named employees, each tied to a Login.gov account, a location and an expiry. Signed in to their own
// account, an employee starts a verification; the person in front of them consents on their own phone; the employee's
// phone reads that person's passport chip, the employee compares the chip's photo with the person and attests with a
// fresh passkey; the person types their Social Security number and phone on their own phone; the server proofs it.
// The routes and fields follow the identity-idp draft (`verifier_agents_enabled`). Invented people only.

const token = (n = 32) => randomBytes(n).toString('base64url');
const ALPHABET = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';
const codeOf = () => Array.from(randomBytes(8), (b) => ALPHABET[b % ALPHABET.length]).join('');
const same = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export const CONSENT_SECONDS = 10 * 60;
export const NONCE_SECONDS = 300;
export const STARTS_PER_HOUR = 10;
const SUBJECT_TRIES = 3;
/** An agent is tested on comparing faces every year (SP 800-63A-4, section 3.12). */
export const TRAINING_DAYS = 365;
const DAY = 86_400_000;
const RAPID_SECONDS = 5;
const BLOCKING = ['shared_phone'];
const PROOFING_MS = 1200;
const STATEMENT = 'in_person_v1';
/** Why an agent stopped a verification. The subject sees an ordinary cancellation. */
export const FLAG_REASONS = ['face_mismatch', 'document_tampered', 'coercion_suspected', 'impersonation_suspected', 'other'];

/** The pilot roster. On the real server it comes from the agency's Partner Portal team. */
export const ROSTER = [{ id: 'roster-0001', name: 'J. Rivera', email: 'jordan.rivera@example.com', agency: 'Bureau of Lakes and Ferries', location_id: 'LOC-0042', expires_at: '2027-06-30T23:59:59Z', trained_on: '2026-11-16' }];

export function createVerifier({ idp, issuer, now = () => Date.now(), roster = ROSTER.map((entry) => ({ ...entry })), mockDocument = false, mdlProximity = false, harness = false, managedDevice = null, relyingParty = 'secure.login.gov', origins = [] }) {
  const verifications = new Map();
  const starts = new Map();
  const events = [];
  const base = issuer.replace(/\/$/, '');

  const emit = (name, fields) => events.push({ name, at: new Date(now()).toISOString(), ...fields });
  const answer = (status, json) => ({ status, json });
  const email = (bearer) => {
    try {
      return idp.account(bearer).email;
    } catch {
      return null;
    }
  };
  const trainedUntil = (entry) => new Date(Date.parse(entry.trained_on) + TRAINING_DAYS * DAY).toISOString().slice(0, 10);
  const trained = (entry) => trainedUntil(entry) >= new Date(now()).toISOString().slice(0, 10);
  // Why someone on the roster may not verify anyone now: their yearly test has lapsed, or this phone did not send the
  // token their agency's device management gives its phones (`managedDevice`, off unless a test sets one).
  const lapseOf = (entry, device) => (!trained(entry) ? 'training_expired' : managedDevice && !same(device ?? '', managedDevice) ? 'device_not_managed' : null);
  const agentFor = (bearer) => {
    const mail = bearer ? email(bearer) : null;
    const entry = mail ? roster.find((r) => r.email.toLowerCase() === mail.toLowerCase()) : null;
    return entry && new Date(entry.expires_at).getTime() > now() ? entry : null;
  };
  const passkeysOf = (bearer) => {
    try {
      return idp.passkeysOf(bearer);
    } catch {
      return [];
    }
  };
  const shown = (entry) => ({ id: entry.id, name: entry.name, agency: entry.agency, location_id: entry.location_id, expires_at: entry.expires_at, trained_until: trainedUntil(entry) });
  // The audit line: who, for which agency and where, and how it ended. Never a name, a number or the document.
  const audit = (name, v, extra = {}) => emit(name, { verification_id: v.id, agent_id: v.agent.id, agency: v.agent.agency, location_id: v.agent.location_id, ...extra });

  function settle(v) {
    if (['awaiting_consent', 'consented', 'evidence_verified', 'awaiting_subject'].includes(v.status) && v.expires < now()) {
      v.status = 'expired';
      audit('verifier_agent_verification_expired', v);
    }
    if (v.status === 'proofing' && v.proofAt <= now()) {
      v.status = v.outcome.success ? 'verified' : 'failed';
      v.result = v.outcome;
      if (v.outcome.success) {
        try {
          idp.acceptChipEvidence(v.subjectBearer, v.claims, 'verifier_agent');
        } catch {}
      }
      audit('verifier_agent_verification_completed', v, { success: v.outcome.success, reason: v.outcome.reason, verification_pathway: 'non_biometric', comparison_method: 'visual_comparison_by_agent', attendance: 'on_site' });
      // The person is told on their own account, as the proofing agent flow tells them today.
      idp.inbox.unshift({ kind: 'email', to: v.subjectEmail ?? 'the person verified', text: v.outcome.success ? 'Your identity was checked in person. Open Login.gov on your phone to finish.' : 'An in-person identity check did not finish. Nothing was added to your account.', code: null, at: now() });
    }
    return v;
  }

  const status = (v) => {
    settle(v);
    return { id: v.id, status: v.status, ...(v.document ? { document: v.document } : {}), ...(v.result ? { result: v.result } : {}) };
  };

  const consentOf = (v) => ({ code: v.code, url: `${base}/verify/agent/${v.code}`, expires_at: new Date(v.expires).toISOString() });

  function agentRoute(method, rest, bearer, body, attested, device) {
    if (!bearer) return answer(401, { error: 'unauthorized' });
    const agent = agentFor(bearer);
    const lapse = agent && lapseOf(agent, device);
    if (rest === '' && method === 'GET') return lapse ? { active: false, reason: lapse } : agent ? { active: true, agent: shown(agent) } : { active: false };
    // A removal or an expiry takes effect at once: every request reads the roster again.
    if (!agent) return answer(403, { error: 'not_an_agent' });
    if (lapse) return answer(403, { error: lapse });
    if (rest === '/verifications' && method === 'POST') {
      const hits = (starts.get(agent.id) ?? []).filter((at) => now() - at < 3_600_000);
      if (hits.length >= STARTS_PER_HOUR) {
        emit('verifier_agent_rate_limited', { agent_id: agent.id, agency: agent.agency, location_id: agent.location_id });
        return answer(429, { error: 'rate_limited' });
      }
      starts.set(agent.id, [...hits, now()]);
      const v = { id: randomUUID(), agent, agentBearer: bearer, agentEmail: email(bearer), code: codeOf(), status: 'awaiting_consent', expires: now() + CONSENT_SECONDS * 1000, document: null, result: null, nonce: null, challenge: null, subjectBearer: null, subjectEmail: null, claims: null, tries: 0 };
      verifications.set(v.id, v);
      audit('verifier_agent_verification_started', v);
      return answer(201, { id: v.id, status: v.status, consent: consentOf(v), agency: agent.agency, location_id: agent.location_id });
    }
    const found = /^\/verifications\/([0-9a-f-]{36})(\/evidence|\/attestation\/challenge|\/attestation|\/flag)?$/.exec(rest);
    const v = found ? verifications.get(found[1]) : null;
    if (!v || v.agent.id !== agent.id) return answer(404, { error: 'not_found' });
    settle(v);
    const part = found[2] ?? '';
    if (part === '' && method === 'GET') return status(v);
    if (part === '' && method === 'DELETE') {
      if (!['verified', 'failed', 'expired'].includes(v.status)) {
        v.status = 'cancelled';
        audit('verifier_agent_verification_cancelled', v);
      }
      return { status: v.status };
    }
    if (part === '/flag' && method === 'POST') {
      // A possible fraud, flagged by the agent in person (SP 800-63A-4, on-site attended). It ends the verification at
      // once. To the person it is any ordinary cancellation: nothing they can read says it was flagged, or why.
      if (!FLAG_REASONS.includes(body.reason)) return answer(422, { error: 'invalid_reason' });
      if (!['verified', 'failed', 'expired', 'cancelled'].includes(v.status)) {
        v.status = 'cancelled';
        v.flagged = body.reason;
        audit('verifier_agent_verification_flagged', v, { reason: body.reason });
      }
      return { status: v.status === 'cancelled' ? 'cancelled' : v.status };
    }
    if (['expired', 'cancelled'].includes(v.status)) return answer(410, { error: v.status });
    if (part === '/evidence' && method === 'GET') {
      if (v.status !== 'consented') return answer(409, { error: 'not_ready' });
      v.nonce = { value: token(32), expires: now() + NONCE_SECONDS * 1000 };
      return { nonce: v.nonce.value, expires_in: NONCE_SECONDS, passport_chip: true, mdl_proximity: mdlProximity };
    }
    if (part === '/evidence' && method === 'POST') {
      if (v.status !== 'consented') return answer(409, { error: 'not_ready' });
      const issued = v.nonce;
      v.nonce = null;
      if (!issued || issued.expires < now() || !same(String(body.nonce ?? ''), issued.value)) return answer(422, { error: 'nonce' });
      if (attested.configured && !attested.check(issued.value)) return answer(422, { error: 'attestation' });
      let claims = null;
      let type = 'passport';
      if (body.passport_chip) {
        const checked = checkChipRead(body.passport_chip, issued.value, { portrait: true, now: now() });
        if (checked.error) {
          audit('verifier_agent_evidence_refused', v, { error: checked.error });
          return answer(422, { error: checked.error });
        }
        claims = checked.claims;
      } else if (body.mock_document && mockDocument) {
        const d = body.mock_document;
        if (!['passport', 'drivers_license'].includes(d.type) || !d.first_name || !d.last_name || !/^\d{4}-\d{2}-\d{2}$/.test(String(d.dob ?? ''))) return answer(422, { error: 'malformed' });
        claims = { given_name: d.first_name, family_name: d.last_name, birthdate: d.dob, document_expires: d.expiration_date ?? '2034-01-01', issuing_state: d.issuing_country_code ?? 'USA' };
        type = d.type;
      } else if (body.mdl_proximity) {
        return answer(422, { error: mdlProximity ? 'mdl_unsupported' : 'mdl_unavailable' });
      } else return answer(422, { error: 'malformed' });
      v.claims = claims;
      v.readAt = now();
      v.document = { type, issuer: claims.issuing_state, expires_on: claims.document_expires };
      v.status = 'evidence_verified';
      audit('verifier_agent_evidence_verified', v, { document_type: type });
      return { status: v.status, document: v.document };
    }
    if (part === '/attestation/challenge' && method === 'POST') {
      if (v.status !== 'evidence_verified') return answer(409, { error: 'not_ready' });
      v.challenge = { value: token(32), expires: now() + 120_000 };
      const keys = passkeysOf(bearer);
      return { challenge: v.challenge.value, rp_id: relyingParty, allow_credentials: keys.map((k) => ({ id: k.id })), user_verification: 'required', timeout: 60_000 };
    }
    if (part === '/attestation' && method === 'POST') {
      if (v.status !== 'evidence_verified') return answer(422, { error: 'evidence_required' });
      const asked = v.challenge;
      v.challenge = null;
      if (body.face_matches !== true || body.statement !== STATEMENT) return answer(422, { error: 'attestation_required' });
      const sent = body.webauthn ?? {};
      if (!asked || asked.expires < now()) return answer(422, { error: 'passkey_failed' });
      const checked = passkey(bearer, sent, asked.value);
      if (checked !== 'ok') {
        audit('verifier_agent_attestation_refused', v, { error: checked });
        return answer(422, { error: checked });
      }
      v.status = 'awaiting_subject';
      v.attestedAt = now();
      v.expires = now() + CONSENT_SECONDS * 1000;
      audit('verifier_agent_attested', v, { face_matches: true, passkey: 'user_verified', agent_trained_on: agent.trained_on });
      return { status: v.status };
    }
    return answer(404, { error: 'not_found' });
  }

  // A fresh assertion by the agent's own passkey, with user verification, over this attestation's challenge. The
  // browser harness acts one (origin "harness"), which only this mock accepts.
  function passkey(bearer, sent, challenge) {
    let client = null;
    try {
      client = JSON.parse(Buffer.from(String(sent.client_data_json ?? ''), 'base64').toString('utf8'));
    } catch {
      return 'passkey_failed';
    }
    if (client?.type !== 'webauthn.get' || !same(String(client.challenge ?? ''), challenge)) return 'passkey_failed';
    const key = passkeysOf(bearer).find((k) => k.id === String(sent.credential_id ?? ''));
    // With fixtures on, the browser harness may act the agent's passkey (it holds none of this account's keys).
    if (client.origin === 'harness') return key?.acted || (harness && !key) ? 'ok' : 'passkey_failed';
    if (!key?.publicKey) return 'passkey_failed';
    try {
      const checked = checkAssertion({ ...sent, challenge, origins: [...origins, `https://${relyingParty}`], publicKey: key.publicKey });
      return checked.userVerified ? 'ok' : 'user_verification_required';
    } catch (error) {
      if (error instanceof WebauthnError) return 'passkey_failed';
      throw error;
    }
  }

  const byCode = (code) => [...verifications.values()].find((v) => same(v.code, String(code ?? '').toUpperCase()));

  function subjectRoute(method, rest, bearer, body, query) {
    if (!bearer) return answer(401, { error: 'unauthorized' });
    if (rest === '/consent') {
      const v = byCode(method === 'GET' ? query.get('code') : body.code);
      if (!v || settle(v).status !== 'awaiting_consent') return answer(404, { error: 'not_found' });
      if (v.agentEmail && email(bearer) === v.agentEmail) return answer(422, { error: 'self' });
      let verified = false;
      try {
        verified = idp.account(bearer).identity_verified;
      } catch {}
      if (verified) return answer(409, { error: 'already_verified' });
      if (method === 'GET') return { verification_id: v.id, agency: v.agent.agency, location_id: v.agent.location_id, agent: { name: v.agent.name } };
      if (method !== 'POST') return answer(404, { error: 'not_found' });
      v.subjectBearer = bearer;
      v.subjectEmail = email(bearer);
      v.status = 'consented';
      audit('verifier_agent_consented', v);
      return { verification_id: v.id, status: v.status };
    }
    if (rest === '/subject') {
      const v = verifications.get(String(method === 'GET' ? query.get('verification_id') : body.verification_id));
      // Only the person who consented may read or finish it.
      if (!v || v.subjectBearer !== bearer) return answer(404, { error: 'not_found' });
      settle(v);
      if (method === 'GET') return { verification_id: v.id, status: v.status, agency: v.agent.agency, location_id: v.agent.location_id, ...(v.document ? { document: { type: v.document.type } } : {}) };
      if (method !== 'POST') return answer(404, { error: 'not_found' });
      const agent = agentFor(v.agentBearer);
      if (!agent || !trained(agent) || roster.every((r) => r.id !== v.agent.id)) return answer(409, { error: 'agent_inactive' });
      if (v.status !== 'awaiting_subject') return answer(409, { error: 'not_ready' });
      v.tries += 1;
      if (v.tries > SUBJECT_TRIES) return answer(429, { error: 'rate_limited' });
      const fields = invalid(body);
      if (fields.length) return answer(422, { error: 'invalid', fields });
      // The number is checked and dropped. Nothing here keeps it, logs it or returns it.
      const serial = String(body.ssn).replace(/\D/g, '').slice(5);
      v.outcome = serial === '9999' ? { success: false, reason: 'resolution_failed' } : { success: true, reason: null };
      // Signs the two may be working together (section 3.2.1). One that blocks ends it as an ordinary failure on both
      // phones; the audit line alone says why. The real server also compares the devices the two accounts have used.
      const digits = (text) => String(text ?? '').replace(/\D/g, '').slice(-10);
      const signals = [...(v.agent.phone && digits(v.agent.phone) === digits(body.phone) ? ['shared_phone'] : []), ...((v.attestedAt - v.readAt) / 1000 < RAPID_SECONDS ? ['rapid_comparison'] : [])];
      if (signals.some((s) => BLOCKING.includes(s))) {
        v.status = 'failed';
        v.result = { success: false, reason: 'not_verified' };
        audit('verifier_agent_subject_submitted', v, { success: false, error: 'stopped_for_review', risk_signals: signals });
        return answer(202, { status: v.status });
      }
      v.status = 'proofing';
      v.proofAt = now() + PROOFING_MS;
      audit('verifier_agent_subject_submitted', v, { success: true, error: null, risk_signals: signals });
      return answer(202, { status: v.status });
    }
    return answer(404, { error: 'not_found' });
  }

  return {
    events,
    roster,
    /** True when this module answers the path. */
    owns: (path) => /^\/api\/verifier_agent(\/|$)/.test(path),
    handle({ method, path, bearer, body, query, attested, device = null }) {
      const rest = path.replace(/^\/api\/verifier_agent/, '');
      const out = rest === '/consent' || rest === '/subject' ? subjectRoute(method, rest, bearer, body, query) : agentRoute(method, rest, bearer, body, attested, device);
      // Always `{ status, json }`: a body may carry its own `status` field (the verification's state).
      return typeof out.status === 'number' && 'json' in out ? out : { status: 200, json: out };
    },
    /** Mock only: what the agency's roster sync would do when an entry is removed. */
    remove(id) {
      const at = roster.findIndex((r) => r.id === id);
      if (at >= 0) roster.splice(at, 1);
      return at >= 0;
    },
  };
}

function invalid(body) {
  const out = [];
  const digits = String(body.ssn ?? '').replace(/\D/g, '');
  const [area, group, serial] = [digits.slice(0, 3), digits.slice(3, 5), digits.slice(5)];
  if (digits.length !== 9 || area === '000' || area === '666' || group === '00' || serial === '0000') out.push('ssn');
  if (!/^\+?1?\d{10}$/.test(String(body.phone ?? '').replace(/[\s().-]/g, ''))) out.push('phone');
  const a = body.residential_address ?? {};
  if (!String(a.address1 ?? '').trim()) out.push('address1');
  if (!String(a.city ?? '').trim()) out.push('city');
  if (!/^[A-Za-z]{2}$/.test(String(a.state ?? ''))) out.push('state');
  if (!/^\d{5}(-\d{4})?$/.test(String(a.zip_code ?? ''))) out.push('zip_code');
  return out;
}

