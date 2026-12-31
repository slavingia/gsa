import type { Evidence } from '../../chip/evidence';
import type { PasskeyAsk, PasskeyUsed } from '../handoff';
import { ServerError, type Request, type Response, type Transport } from '../wire';
import { A, W } from '../words';

/**
 * In-person verification by an agency's authorized employees ("verifier agents"), against the identity provider's
 * `/api/verifier_agent` routes (docs/production/login-gov-changes.md, docs/production/verifier-agents.md). Two people use
 * it, each signed in to their own Login.gov account on their own phone: the agent, who starts it, reads the document and
 * attests, and the person verified (the subject), who consents and types their own Social Security number. The agent
 * never sees that number, the person's name or their date of birth: the server returns none of them to the agent.
 */
export const AGENT_PATH = '/api/verifier_agent';

export type Agent = { id: string; name: string; agency: string; location_id: string; expires_at: string; trained_until: string };

/** Why someone on a roster may not verify anyone right now. */
export const LAPSES = ['training_expired', 'device_not_managed'] as const;

export type Lapse = (typeof LAPSES)[number];

export type Standing = { agent: Agent | null; lapse: Lapse | null };

export type Status = 'awaiting_consent' | 'consented' | 'evidence_verified' | 'awaiting_subject' | 'proofing' | 'verified' | 'failed' | 'expired' | 'cancelled';

const STATUSES: Status[] = ['awaiting_consent', 'consented', 'evidence_verified', 'awaiting_subject', 'proofing', 'verified', 'failed', 'expired', 'cancelled'];

/** A state from which nothing more happens. */
export const over = (status: Status) => ['verified', 'failed', 'expired', 'cancelled'].includes(status);

export type Started = { id: string; code: string; url: string; expires: string; agency: string; location: string };

export type Checked = { status: Status; document: { type: string; issuer?: string; expires_on?: string } | null; result: { success: boolean; reason: string | null } | null };

export type Asked = { nonce: string; mdl: boolean };

export type Challenge = PasskeyAsk & { allow: string[] };

export const FLAG_REASONS = ['face_mismatch', 'document_tampered', 'coercion_suspected', 'impersonation_suspected', 'other'] as const;

export type FlagReason = (typeof FLAG_REASONS)[number];

export type Invitation = { id: string; agency: string; location: string; agent: string };

export type Seen = { id: string; status: Status; agency: string; location: string; document: string | null };

export type Address = { address1: string; address2: string; city: string; state: string; zip_code: string };

export type Finished = { ok: true } | { ok: false; fields: string[]; error: string };

const CODE = /^[A-HJ-NP-Z2-9]{8}$/;
const ID = /^[0-9a-f-]{36}$/i;

/** The eight-letter code in a consent link (`https://<idp>/verify/agent/<code>`) or typed alone. Null for anything else. */
export function codeIn(text: string): string | null {
  const trimmed = text.trim();
  const found = /^https:\/\/[^/\s]+\/verify\/agent\/([A-Za-z0-9]{8})\/?(?:[?#].*)?$/.exec(trimmed)?.[1] ?? trimmed.replace(/[\s-]/g, '');
  const code = found.toUpperCase();
  return CODE.test(code) ? code : null;
}

const read = <T>(body: string): T | null => {
  try {
    return JSON.parse(body) as T;
  } catch {
    return null;
  }
};

const text = (value: unknown) => (typeof value === 'string' ? value : '');

const standard = (url64: string) => url64.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(url64.length / 4) * 4, '=');

const ENDED: Record<string, string> = { unauthorized: A.ended.signedOut, not_an_agent: A.ended.notAgent, training_expired: A.ended.trainingExpired, device_not_managed: A.ended.deviceNotManaged, not_found: A.ended.notFound, expired: A.ended.expired, cancelled: A.ended.cancelled, rate_limited: A.ended.rateLimited, agent_inactive: A.ended.agentInactive, not_ready: A.ended.notReady };

function stop(status: number, body: { error?: unknown } | null): ServerError {
  const code = text(body?.error) || (status === 401 ? 'unauthorized' : status === 403 ? 'not_an_agent' : status === 404 ? 'not_found' : status === 429 ? 'rate_limited' : 'server');
  return new ServerError(code, ENDED[code] ?? W.ended.server);
}

/** Why an evidence or attestation answer was refused, in words for the agent. */
export const refusalOf = (code: string) => (A.refused as Record<string, string>)[code] ?? (W.refused as Record<string, string>)[code] ?? A.refused.unknown;

/** `managed` reads the token of a phone the agency manages. It goes only on the agent's own requests, never the person's. */
export function agentClient(base: string, transport: Transport, managed: () => Promise<string | null> = async () => null) {
  const origin = new URL(base).origin;
  const headers = { Accept: 'application/json', 'X-Login-App': '1' };
  let csrf: string | null = null;

  async function call(method: Request['method'], path: string, json?: unknown, challenge?: string): Promise<{ status: number; body: Record<string, unknown> | null }> {
    // The server hands its CSRF token on every GET. A change sent before any GET asks for one first.
    if (method !== 'GET' && !csrf) await call('GET', '');
    const token = path === '' || path.startsWith('/verifications') ? await managed() : null;
    const answer: Response = await transport({ url: `${origin}${AGENT_PATH}${path}`, method, headers: { ...headers, ...(token ? { 'X-Login-Managed-Device': token } : {}), ...(method !== 'GET' && csrf ? { 'X-CSRF-Token': csrf } : {}) }, json: method === 'GET' ? undefined : (json ?? {}), challenge, redirect: 'refuse' });
    if (answer.redirected || new URL(answer.url).origin !== origin) throw new ServerError('left_origin', W.ended.left_origin);
    if (answer.csrf) csrf = answer.csrf;
    return { status: answer.status, body: read<Record<string, unknown>>(answer.body) };
  }
  const must = async (method: Request['method'], path: string, json?: unknown, ok = [200]) => {
    const answer = await call(method, path, json);
    if (!ok.includes(answer.status) || !answer.body) throw stop(answer.status, answer.body);
    return answer.body;
  };
  const checked = (body: Record<string, unknown>): Checked => {
    const status = STATUSES.find((s) => s === body.status);
    if (!status) throw new ServerError('server', W.ended.server);
    const document = body.document && typeof body.document === 'object' ? (body.document as Checked['document']) : null;
    const result = body.result && typeof body.result === 'object' ? (body.result as Checked['result']) : null;
    return { status, document, result };
  };
  const verification = (id: string) => {
    if (!ID.test(id)) throw new ServerError('not_found', A.ended.notFound);
    return `/verifications/${id}`;
  };

  return {
    origin,
    /** Who is signed in, as an agent. No agent when the server has no agent routes or they are on no agency's roster; a lapse when they are on one but may not verify anyone right now. */
    async me(): Promise<Standing> {
      const { status, body } = await call('GET', '');
      if ([404, 405, 501].includes(status)) return { agent: null, lapse: null };
      if (status !== 200 || !body) throw stop(status, body);
      const agent = body.active === true ? (body.agent as Partial<Agent> | undefined) : null;
      const known = agent && typeof agent.agency === 'string' && typeof agent.location_id === 'string' ? { id: text(agent.id), name: text(agent.name), agency: agent.agency, location_id: agent.location_id, expires_at: text(agent.expires_at), trained_until: text(agent.trained_until) } : null;
      return { agent: known, lapse: known ? null : (LAPSES.find((l) => l === body.reason) ?? null) };
    },
    async start(): Promise<Started> {
      const body = await must('POST', '/verifications', {}, [201, 200]);
      const consent = (body.consent ?? {}) as { code?: unknown; url?: unknown; expires_at?: unknown };
      const code = codeIn(text(consent.code));
      const url = text(consent.url);
      if (!ID.test(text(body.id)) || !code || url !== `${origin}/verify/agent/${code}`) throw new ServerError('server', W.ended.server);
      return { id: text(body.id), code, url, expires: text(consent.expires_at), agency: text(body.agency), location: text(body.location_id) };
    },
    status: async (id: string) => checked(await must('GET', verification(id))),
    cancel: async (id: string) => {
      await call('DELETE', verification(id));
    },
    /** Ends the verification at once. The person sees an ordinary cancellation. */
    async flag(id: string, reason: FlagReason) {
      const body = await must('POST', `${verification(id)}/flag`, { reason });
      return text(body.status);
    },
    /** A fresh nonce, asked immediately before the evidence is sent. */
    async ask(id: string): Promise<Asked> {
      const body = await must('GET', `${verification(id)}/evidence`);
      if (!text(body.nonce)) throw new ServerError('server', W.ended.server);
      return { nonce: text(body.nonce), mdl: body.mdl_proximity === true };
    },
    async chip(id: string, evidence: Evidence): Promise<{ ok: true; checked: Checked } | { ok: false; code: string; error: string }> {
      const { nonce, ...passport_chip } = evidence;
      const answer = await call('POST', `${verification(id)}/evidence`, { nonce, passport_chip }, nonce);
      if (answer.status === 200 && answer.body) return { ok: true, checked: checked(answer.body) };
      if (answer.status === 422) {
        const code = text(answer.body?.error) || 'unknown';
        return { ok: false, code, error: refusalOf(code) };
      }
      throw stop(answer.status, answer.body);
    },
    async challenge(id: string): Promise<Challenge> {
      const body = await must('POST', `${verification(id)}/attestation/challenge`);
      const rp = text(body.rp_id);
      const challenge = text(body.challenge);
      if (!/^[a-z0-9.-]{1,253}$/.test(rp) || !/^[A-Za-z0-9_-]{16,1024}$/.test(challenge)) throw new ServerError('server', W.ended.server);
      const allow = Array.isArray(body.allow_credentials) ? body.allow_credentials.map((c) => text((c as { id?: unknown }).id)).filter(Boolean) : [];
      return { nonce: challenge, rp, challenge, allow };
    },
    /** The agent's statement that the photo is the person in front of them, signed by a fresh passkey assertion. */
    async attest(id: string, used: PasskeyUsed): Promise<{ ok: true } | { ok: false; code: string; error: string }> {
      const answer = await call('POST', `${verification(id)}/attestation`, { face_matches: true, statement: 'in_person_v1', webauthn: { credential_id: standard(used.id), authenticator_data: standard(used.authenticatorData), client_data_json: standard(used.clientDataJSON), signature: standard(used.signature) } });
      if (answer.status === 200 && answer.body?.status === 'awaiting_subject') return { ok: true };
      if (answer.status === 422) {
        const code = text(answer.body?.error) || 'unknown';
        return { ok: false, code, error: refusalOf(code) };
      }
      throw stop(answer.status, answer.body);
    },

    /** The person's side: who is asking, by the code the agent shows. */
    async invitation(code: string): Promise<Invitation> {
      const body = await must('GET', `/consent?code=${encodeURIComponent(code)}`);
      return { id: text(body.verification_id), agency: text(body.agency), location: text(body.location_id), agent: text((body.agent as { name?: unknown } | undefined)?.name) };
    },
    async consent(code: string): Promise<string> {
      const body = await must('POST', '/consent', { code });
      return text(body.verification_id);
    },
    async seen(id: string): Promise<Seen> {
      const body = await must('GET', `/subject?verification_id=${encodeURIComponent(id)}`);
      const status = STATUSES.find((s) => s === body.status);
      if (!status) throw new ServerError('server', W.ended.server);
      return { id, status, agency: text(body.agency), location: text(body.location_id), document: text((body.document as { type?: unknown } | undefined)?.type) || null };
    },
    /**
     * The number, phone and home address go once, in this request, and are not kept: the caller holds them only until
     * this resolves. The server runs its usual resolution and phone checks and emails the person the result.
     */
    async finish(id: string, ssn: string, phone: string, address: Address): Promise<Finished> {
      const answer = await call('POST', '/subject', { verification_id: id, ssn, phone, residential_address: address });
      if (answer.status === 202 || answer.status === 200) return { ok: true };
      if (answer.status === 422) {
        const fields = Array.isArray(answer.body?.fields) ? answer.body.fields.map(text).filter(Boolean) : [];
        return { ok: false, fields, error: A.subject.invalid };
      }
      throw stop(answer.status, answer.body);
    },
  };
}

export type AgentClient = ReturnType<typeof agentClient>;

/** A consent code that arrived by a link, held for the subject's screen. Never put in a route's address. */
let held: string | null = null;

export const holdCode = (code: string | null) => {
  held = code;
};

export const heldCode = () => held;
