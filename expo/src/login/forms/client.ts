import { sha256 } from '@noble/hashes/sha2.js';

import { b64u, publicJwk, type Envelope, type Jwk } from '../../notify/envelope';
import { ServerError, utf8, type Request, type Transport } from '../wire';
import { F } from './words';

/**
 * Forms that an agency collects through Login.gov, against the identity provider's `/api/forms` and
 * `/api/form_submissions` (docs/production/login-gov-changes.md). The server never gets an answer it can read: what goes
 * up is sealed to the agency's keys (seal.ts), and what comes back is sealed to this phone.
 */
export type Reference = { id: string; version: number; digest: string };
/** `definition` is the form as the agency published it, in the schema at ../../../../schema/. Its SHA-256 is `digest`. */
export type Published = Reference & { definition: string; agency: string; prefill: string[]; days: number; most: number };
export type AgencyKey = { kid: string; seal: Jwk; sign: Jwk };
export type Started = { id: string; issuer: string; subject: string; form: Reference; keys: AgencyKey[]; prefill: Record<string, unknown> };
export type Status = 'submitted' | 'acknowledged' | 'expired';
export type Sent = { id: string; form: Reference & { name: string }; agency: string; status: Status; at: string; until: string; device: string; statement: string; waiting: number };
/** One message from an agency, still sealed. */
export type Letter = { id: string; at: string; signedBy: string; envelope: Envelope };
export type Rsa = { kid: string; n: string; e: string };

const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const text = (value: unknown) => (typeof value === 'string' ? value : '');
const object = (value: unknown) => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {});
const array = (value: unknown) => (Array.isArray(value) ? value.map(object) : []);
const read = (body: string): Record<string, unknown> | null => {
  try {
    return object(JSON.parse(body));
  } catch {
    return null;
  }
};

const broken = () => new ServerError('server', F.failed.server);

/** `link` is where the server says to go to fix it, such as its page for a second sign-in step. */
function refused(status: number, body: Record<string, unknown> | null, origin: string) {
  const code = text(body?.error) || (status === 401 ? 'unauthorized' : status === 404 ? 'not_found' : status === 429 ? 'rate_limited' : 'server');
  const problem = new ServerError(code, F.ended[code]?.line ?? F.failed[code] ?? F.failed.other);
  const link = text(body?.url);
  if (link.startsWith(`${origin}/`)) problem.link = link;
  return problem;
}

const reference = (value: unknown): Reference => {
  const given = object(value);
  if (!ID.test(text(given.id)) || !Number.isInteger(given.version) || !text(given.digest)) throw broken();
  return { id: text(given.id), version: given.version as number, digest: text(given.digest) };
};

const keysOf = (value: unknown): AgencyKey[] => {
  const keys = array(value).map((key) => ({ kid: text(key.kid), seal: publicJwk(object(key.seal) as Jwk), sign: publicJwk(object(key.sign) as Jwk) }));
  if (!keys.length || keys.some((key) => !key.kid)) throw broken();
  return keys;
};

const STATUSES: Status[] = ['submitted', 'acknowledged', 'expired'];

function sentOf(value: Record<string, unknown>): Sent {
  const status = STATUSES.find((s) => s === value.status);
  if (!ID.test(text(value.id)) || !status) throw broken();
  return { id: text(value.id), form: { ...reference(value.form), name: text(object(value.form).name) }, agency: text(value.agency) || F.agency, status, at: text(value.submitted_at), until: text(value.expires_at), device: text(value.device), statement: text(value.statement), waiting: typeof value.messages_waiting === 'number' ? value.messages_waiting : 0 };
}

export function formsClient(base: string, transport: Transport) {
  const origin = new URL(base).origin;
  let csrf: string | null = null;

  async function call(method: Request['method'], path: string, json?: unknown): Promise<{ status: number; body: Record<string, unknown> | null }> {
    // Every answer for someone signed in carries a fresh CSRF token. A change sent before any of them asks for one first.
    if (method !== 'GET' && !csrf) {
      const first = await call('GET', '/form_submissions');
      if (!csrf) return first; // Nobody is signed in, or the server is down. The change would only fail in a stranger way.
    }
    const answer = await transport({ url: `${origin}/api${path}`, method, headers: { Accept: 'application/json', 'X-Login-App': '1', ...(method !== 'GET' && csrf ? { 'X-CSRF-Token': csrf } : {}) }, json: method === 'GET' ? undefined : (json ?? {}), redirect: 'refuse' });
    if (answer.redirected || new URL(answer.url).origin !== origin) throw new ServerError('left_origin', F.failed.left_origin);
    if (answer.csrf) csrf = answer.csrf;
    return { status: answer.status, body: read(answer.body) };
  }

  async function must(method: Request['method'], path: string, json?: unknown) {
    let answer = await call(method, path, json);
    // Signing in makes a new session, so a token from before it is no good. Ask for another and try once more.
    if (answer.body?.error === 'csrf') {
      csrf = null;
      answer = await call(method, path, json);
    }
    if (answer.status < 200 || answer.status > 299) throw refused(answer.status, answer.body, origin);
    return answer.body ?? {};
  }

  const submission = (id: string) => {
    if (!ID.test(id)) throw new ServerError('not_found', F.ended.not_found.line);
    return `/form_submissions/${id}`;
  };

  return {
    origin,
    async form(id: string): Promise<Published> {
      if (!ID.test(id)) throw new ServerError('not_found', F.ended.not_found.line);
      const body = await must('GET', `/forms/${id}`);
      const definition = text(body.definition);
      const found = reference(body);
      // The person signs for this exact form, so it has to be the one its name says it is.
      if (b64u(sha256(utf8(definition))) !== found.digest) throw broken();
      return { ...found, definition, agency: text(body.agency) || F.agency, prefill: Array.isArray(body.prefill) ? body.prefill.map(text) : [], days: Number(body.retention_days) || 0, most: Number(body.max_bytes) || 0 };
    },
    /** `consent` is the list the person was shown and agreed to. The server takes only the whole of what the form asks for. */
    async start(form: Published, consent: string[]): Promise<Started> {
      const body = await must('POST', `/forms/${form.id}/submissions`, { version: form.version, consent });
      const started = { id: text(body.id), issuer: text(body.issuer), subject: text(body.subject), form: reference(body.form), keys: keysOf(body.keys), prefill: object(body.prefill) };
      if (!ID.test(started.id) || !started.issuer || !started.subject || started.form.digest !== form.digest) throw broken();
      return started;
    },
    /** Sending the same envelopes again gets the same receipt, so this is safe to repeat when no answer came. */
    send: async (id: string, device: Jwk, envelopes: Record<string, Envelope>) => sentOf(await must('PUT', submission(id), { device, envelopes })),
    sent: async () => array((await must('GET', '/form_submissions')).submissions).map(sentOf),
    /** What the agency wrote, and the keys it has now, which an answer is sealed to. */
    async letters(id: string): Promise<{ keys: AgencyKey[]; letters: Letter[] }> {
      const body = await must('GET', `${submission(id)}/messages`);
      const device = text(body.device);
      const letters = array(body.messages).map((m) => ({ id: text(m.id), at: text(m.sent_at), signedBy: text(m.signed_by), envelope: object(m.envelopes)[device] as Envelope }));
      return { keys: keysOf(body.keys), letters: letters.filter((l) => ID.test(l.id) && l.envelope) };
    },
    answer: async (id: string, letter: string, envelopes: Record<string, Envelope>) => void (await must('PUT', `${submission(id)}/messages/${letter}`, { envelopes })),
    /** This phone has it, so the server's copy goes. */
    have: async (id: string, letter: string) => void (await must('DELETE', `${submission(id)}/messages/${letter}`)),
    jwks: async (): Promise<Rsa[]> => array((await must('GET', '/openid_connect/certs')).keys).filter((key) => key.kty === 'RSA').map((key) => ({ kid: text(key.kid), n: text(key.n), e: text(key.e) })),
  };
}

export type FormsClient = ReturnType<typeof formsClient>;
