import type { Evidence } from '../chip/evidence';
import { prf } from './passkey';
import { ServerError, type Response, type Transport } from './wire';
import { W } from './words';

export const CHIP_PATH = '/api/verify/passport_chip';
export const PARAM = 'document-capture-session';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function reference(from: string | string[] | null | undefined): string | null {
  const value = Array.isArray(from) ? from[0] : from;
  return value && UUID.test(value) ? value.toLowerCase() : null;
}

export function referenceIn(link: string): string | null {
  const found = new RegExp(`[?&]${PARAM}=([^&#\\s]+)`).exec(link);
  return found ? reference(decodeURIComponent(found[1])) : reference(link.trim());
}

const ENDED: Record<number, keyof typeof W.ended> = { 404: 'expired', 409: 'claimed', 410: 'cancelled', 426: 'update', 429: 'rate_limited' };

function ended(status: number): ServerError {
  const code = ENDED[status] ?? 'server';
  return new ServerError(code, W.ended[code]);
}

const REFUSED: Record<string, string> = W.refused;

export const refusal = (code: string | undefined) => REFUSED[code?.startsWith('digital_id') ? 'digital_id' : code?.startsWith('passkey') ? 'passkey' : (code ?? '')] ?? W.refused.unknown;

const VERSION = /^\d+(\.\d+){0,3}$/;

export function older(version: string, minimum: string): boolean {
  if (!VERSION.test(version) || !VERSION.test(minimum)) return false;
  const have = version.split('.').map(Number);
  const need = minimum.split('.').map(Number);
  for (let at = 0; at < Math.max(have.length, need.length); at++) {
    if ((have[at] ?? 0) !== (need[at] ?? 0)) return (have[at] ?? 0) < (need[at] ?? 0);
  }
  return false;
}

type Gate = { error?: unknown; store_url?: unknown; app?: { available?: unknown; minimum_version?: unknown } };

const STORES = /^https:\/\/(apps\.apple\.com|play\.google\.com)\//;

function outdated(body: Gate | null): ServerError {
  const error = ended(426);
  if (typeof body?.store_url === 'string' && STORES.test(body.store_url)) error.link = body.store_url;
  return error;
}

function gate(status: number, body: Gate | null, version: string) {
  if (status === 426) throw outdated(body);
  const app = body?.app;
  if (app?.available === false || (status === 503 && body?.error === 'unavailable')) throw new ServerError('unavailable', W.ended.unavailable);
  if (typeof app?.minimum_version === 'string' && older(version, app.minimum_version)) throw outdated(body);
}

type Options = { version?: string; language?: string; pause?: (ms: number) => Promise<void>; used?: Set<string> };

const WAITS = [400, 1200];
const AGAIN = [502, 503, 504];

const read = <T>(body: string): T | null => {
  try {
    return JSON.parse(body) as T;
  } catch {
    return null;
  }
};

export type PasskeyOffer = { nonce: string; rp: string; challenge: string; user: string; name: string };

export type PasskeyMade = { id: string; clientDataJSON: string; attestationObject: string; prf?: string };

export type Outcome = { verified: true; next: 'selfie' | 'ssn' | null; account?: 'new' | 'existing' } | { verified: false; code: string; error: string };

/** What the server asks a passkey to sign, for a sign-in that names nobody: the phone offers whichever passkeys it holds. */
/** With a salt, the passkey's answer can also open what was verified about the person. */
export type PasskeyAsk = { nonce: string; rp: string; challenge: string; salt?: string };

export type PasskeyUsed = { id: string; clientDataJSON: string; authenticatorData: string; signature: string; prf?: string };

/** The answer to a Social Security number: checked with the phone step still to come, or not matched. */
export type SsnAnswer = { result: 'needs_phone' | 'verified'; next: string } | { result: 'failed'; error: string };

export const COLD_PATHS = { start: '/api/app/digital_id_sessions', passkey: '/api/app/passkey_sign_in', ssn: '/api/app/digital_id_sessions/ssn' };

/**
 * The digital evidence steps' face check (identity-idp #14224): after a passport chip read opened cold, a selfie the
 * server compares with the chip's photo, through the same comparison as the hand-off's. Each answer names the next step.
 */
export const EVIDENCE_SELFIE_PATH = '/verify/digital_evidence/selfie';

export type Offered = { apple: boolean; openid4vp: string | null };

export type Asked = { chip: boolean; nonce: string; portrait: boolean; wallets: Offered; hint: string | null };

export type Readiness = 'ready' | 'no_id' | 'old' | 'not_offered';

export class WalletError extends Error {
  code: 'cancelled' | 'no_id' | 'failed';
  constructor(code: 'cancelled' | 'no_id' | 'failed') {
    super(code);
    this.code = code;
  }
}

const hintOf = (value: unknown) => (typeof value === 'string' && /^[\x20-\x7e]{3,64}$/.test(value) ? value : null);

export type Presentation = { format: 'apple_identity_document' | 'openid4vp_dc_api' | 'harness'; response: string };

export const LIVE_KIND = 'aws_face_liveness';

export type LiveCapture = { kind: typeof LIVE_KIND; sessionId: string; region: string; credentials: { accessKeyId: string; secretAccessKey: string; sessionToken: string; expiresAt: string } };

export type FaceCheck = { nonce: string; vendor: string | null; live: LiveCapture | null };

export type Selfie = { nonce: string; image: string; liveness: { provider: string; transcript: unknown } } | { nonce: string; liveness: { provider: typeof LIVE_KIND; session_id: string; acted?: string } };

type OfferedCapture = { kind?: unknown; session_id?: unknown; region?: unknown; credentials?: { access_key_id?: unknown; secret_access_key?: unknown; session_token?: unknown; expires_at?: unknown } };

export function liveOf(offered: OfferedCapture | undefined): LiveCapture | null {
  const held = offered?.credentials;
  if (offered?.kind !== LIVE_KIND || typeof offered.session_id !== 'string' || !/^[0-9a-f-]{36}$/.test(offered.session_id) || typeof offered.region !== 'string' || !/^[a-z]{2}(-[a-z]+)+-\d$/.test(offered.region)) return null;
  if (typeof held?.access_key_id !== 'string' || typeof held.secret_access_key !== 'string' || typeof held.session_token !== 'string' || typeof held.expires_at !== 'string') return null;
  return { kind: LIVE_KIND, sessionId: offered.session_id, region: offered.region, credentials: { accessKeyId: held.access_key_id, secretAccessKey: held.secret_access_key, sessionToken: held.session_token, expiresAt: held.expires_at } };
}

const B64URL = /^[A-Za-z0-9_-]{16,1024}$/;
const standard = (url64: string) => url64.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(url64.length / 4) * 4, '=');

type Creation = { challenge?: unknown; rp?: { id?: unknown }; user?: { id?: unknown; name?: unknown } };

function offerOf(nonce: unknown, value: Creation | null | undefined): PasskeyOffer | null {
  if (typeof nonce !== 'string' || !nonce || !value) return null;
  if (typeof value.rp?.id !== 'string' || !/^[a-z0-9.-]{1,253}$/.test(value.rp.id)) return null;
  if (typeof value.challenge !== 'string' || !B64URL.test(value.challenge)) return null;
  if (typeof value.user?.id !== 'string' || !/^[A-Za-z0-9_-]{1,86}$/.test(value.user.id) || typeof value.user.name !== 'string' || !/^[\x20-\x7e]{1,64}$/.test(value.user.name)) return null;
  return { nonce, rp: value.rp.id, challenge: value.challenge, user: value.user.id, name: value.user.name };
}

type Answer = { verified?: boolean; error?: string; next?: string; account?: string };

function outcomeOf(status: number, body: Answer | null): Outcome {
  if (status === 200 && body?.verified === true) {
    const next = body.next === 'selfie' || body.next === 'ssn' ? body.next : null;
    const account = body.account === 'new' || body.account === 'existing' ? body.account : undefined;
    return { verified: true, next, ...(account ? { account } : {}) };
  }
  if (status === 422 && body) return { verified: false, code: body.error ?? 'unknown', error: refusal(body.error) };
  throw ended(status);
}

type ChipAsked = { nonce?: string; portrait?: boolean; account?: string };
type WalletAsked = { nonce?: string; digital_id?: { apple_identity_document?: boolean; openid4vp_dc_api?: { request?: string } } };

export function handoff(base: string, transport: Transport, options: Options = {}) {
  const origin = new URL(base).origin;
  const version = options.version ?? '0';
  const pause = options.pause ?? ((ms: number) => new Promise<void>((done) => setTimeout(done, ms)));
  const headers = { Accept: 'application/json', 'X-Login-App': '1', 'X-Login-App-Version': version, ...(options.language ? { 'Accept-Language': options.language } : {}) };
  const used = options.used ?? new Set<string>();
  const paths = { chip: CHIP_PATH, wallet: '/api/verify/digital_id', selfie: `${CHIP_PATH}/selfie`, passkey: `${CHIP_PATH}/passkey` };
  const sameOrigin = (answer: Response) => {
    if (answer.redirected || new URL(answer.url).origin !== origin) throw new ServerError('left_origin', W.ended.left_origin);
  };
  async function patient(url: string): Promise<Response> {
    for (let attempt = 0; ; attempt++) {
      try {
        const answer = await transport({ url, method: 'GET', headers, redirect: 'refuse' });
        sameOrigin(answer);
        gate(answer.status, read<Gate>(answer.body), version);
        if (!AGAIN.includes(answer.status) || attempt >= WAITS.length) return answer;
      } catch (error) {
        if (!(error instanceof ServerError) || error.code !== 'network' || attempt >= WAITS.length) throw error;
      }
      await pause(WAITS[attempt]);
    }
  }
  async function ask<T extends { nonce?: string }>(path: string, uuid: string): Promise<T | null> {
    const answer = await patient(`${origin}${path}?${PARAM}=${encodeURIComponent(uuid)}`);
    if (answer.status === 404) return null;
    const body = answer.status === 200 ? read<T>(answer.body) : null;
    if (!body?.nonce) throw ended(answer.status === 200 ? 500 : answer.status);
    return body;
  }
  async function send(path: string, uuid: string, nonce: string, json: Record<string, unknown>): Promise<Outcome> {
    const answer = await transport({ url: `${origin}${path}`, method: 'POST', headers, json: { document_capture_session_uuid: uuid, nonce, ...json }, challenge: nonce, redirect: 'refuse' });
    sameOrigin(answer);
    const body = read<Answer & Gate>(answer.body);
    gate(answer.status, body, version);
    return outcomeOf(answer.status, body);
  }
  const once = async (uuid: string, sending: Promise<Outcome>) => {
    const outcome = await sending;
    if (outcome.verified) used.add(uuid);
    return outcome;
  };
  const chip = async (uuid: string) => {
    const body = await ask<ChipAsked>(paths.chip, uuid);
    return body ? { nonce: body.nonce!, portrait: body.portrait === true, hint: hintOf(body.account) } : null;
  };
  const wallet = async (uuid: string) => {
    const body = await ask<WalletAsked>(paths.wallet, uuid);
    if (!body) return null;
    const offer = body.digital_id ?? {};
    const request = offer.openid4vp_dc_api?.request;
    return { nonce: body.nonce!, wallets: { apple: offer.apple_identity_document === true, openid4vp: typeof request === 'string' ? request : null } };
  };
  const post = async (path: string, json: Record<string, unknown>, challenge?: string) => {
    const answer = await transport({ url: `${origin}${path}`, method: 'POST', headers, json, challenge, redirect: 'refuse' });
    sameOrigin(answer);
    const body = read<Record<string, unknown> & Gate>(answer.body);
    gate(answer.status, body, version);
    return { status: answer.status, body };
  };
  const ASK_NOT_OFFERED = [404, 405, 501];
  return {
    origin,
    chip,
    wallet,
    /**
     * Opened cold, with no website behind it: a short-lived session for a wallet ID or a passport chip. Null where the
     * server has none. The person agrees first (consent.tsx), because the server makes no session without it.
     */
    async start(agreed: { consent: true }): Promise<string | null> {
      const { status, body } = await post(COLD_PATHS.start, { consent_given: agreed.consent });
      if (ASK_NOT_OFFERED.includes(status)) return null;
      const uuid = status === 201 || status === 200 ? reference(typeof body?.document_capture_session_uuid === 'string' ? body.document_capture_session_uuid : null) : null;
      if (!uuid) throw ended(status === 200 || status === 201 ? 500 : status);
      return uuid;
    },
    /** A challenge for a passkey that names no account. Null where the server has no passkey sign-in for the app. */
    async passkeyAsk(): Promise<PasskeyAsk | null> {
      const answer = await patient(`${origin}${COLD_PATHS.passkey}`);
      if (ASK_NOT_OFFERED.includes(answer.status)) return null;
      const body = answer.status === 200 ? read<{ nonce?: unknown; public_key?: { challenge?: unknown; rp_id?: unknown; prf_salt?: unknown } }>(answer.body) : null;
      const rp = body?.public_key?.rp_id;
      const challenge = body?.public_key?.challenge;
      if (typeof body?.nonce !== 'string' || typeof rp !== 'string' || !/^[a-z0-9.-]{1,253}$/.test(rp) || typeof challenge !== 'string' || !B64URL.test(challenge)) throw ended(answer.status === 200 ? 500 : answer.status);
      const salt = prf(body.public_key?.prf_salt);
      return { nonce: body.nonce, rp, challenge, ...(salt ? { salt } : {}) };
    },
    /** Sends the passkey's answer. True when the server signed this phone in; the session is its cookie, as on the website. */
    async passkeySignIn(ask: PasskeyAsk, used: PasskeyUsed): Promise<{ signedIn: true; next: string } | { signedIn: false; error: string; next?: string }> {
      const { status, body } = await post(COLD_PATHS.passkey, { nonce: ask.nonce, credential_id: standard(used.id), authenticator_data: standard(used.authenticatorData), client_data_json: standard(used.clientDataJSON), signature: standard(used.signature), ...(ask.salt && used.prf ? { prf_output: standard(used.prf) } : {}) }, ask.nonce);
      if (status === 200 && body?.signed_in === true) return { signedIn: true, next: typeof body.next === 'string' && body.next.startsWith('/') && !body.next.startsWith('//') ? body.next : '/account' };
      // An account that may not sign in has a page that says so.
      if (status === 401 && body?.error === 'banned' && typeof body.next === 'string' && body.next.startsWith('/') && !body.next.startsWith('//')) return { signedIn: false, error: refusal('passkey'), next: body.next };
      if (status === 422 || status === 401) return { signedIn: false, error: refusal('passkey') };
      throw ended(status);
    },
    /**
     * The number goes once, in this request, and is not kept: the caller holds it only until this resolves. The server
     * checks it with the name and date of birth the digital ID gave (the Social Security Administration's match, through
     * the server's own resolution step), and then asks for the phone step.
     */
    async ssn(uuid: string, ssn: string): Promise<SsnAnswer> {
      const { status, body } = await post(COLD_PATHS.ssn, { document_capture_session_uuid: uuid, ssn });
      const next = typeof body?.next === 'string' && body.next.startsWith('/') && !body.next.startsWith('//') ? body.next : '/verify/phone';
      if (status === 200 && (body?.result === 'needs_phone' || body?.result === 'verified')) return { result: body.result, next };
      if (status === 422) return { result: 'failed', error: W.ssn.refused[body?.error === 'ssn_invalid' ? 'ssn_invalid' : 'ssn_no_match'] };
      throw ended(status);
    },
    async begin(uuid: string): Promise<Asked> {
      if (used.has(uuid)) throw new ServerError('used', W.ended.used);
      const read = await chip(uuid);
      const shown = await wallet(uuid);
      if (!read && !shown) throw ended(404);
      return { chip: !!read, nonce: read?.nonce ?? '', portrait: read?.portrait ?? false, hint: read?.hint ?? null, wallets: shown?.wallets ?? { apple: false, openid4vp: null } };
    },
    submit: (uuid: string, evidence: Evidence) => once(uuid, send(paths.chip, uuid, evidence.nonce, { ...evidence })),
    present: (uuid: string, nonce: string, digital_id: Presentation) => once(uuid, send(paths.wallet, uuid, nonce, { digital_id })),
    async face(uuid: string): Promise<FaceCheck | null> {
      const body = await ask<{ nonce?: string; capture?: OfferedCapture }>(paths.selfie, uuid);
      return body ? { nonce: body.nonce!, vendor: typeof body.capture?.kind === 'string' ? body.capture.kind : null, live: liveOf(body.capture) } : null;
    },
    selfie: (uuid: string, { nonce, ...selfie }: Selfie) => send(paths.selfie, uuid, nonce, { selfie }),
    /** The face check of the digital evidence steps, for a chip read opened cold. Null where the server has none. */
    async evidenceFace(uuid: string): Promise<FaceCheck | null> {
      const answer = await patient(`${origin}${EVIDENCE_SELFIE_PATH}?document_capture_session_uuid=${encodeURIComponent(uuid)}`);
      if (ASK_NOT_OFFERED.includes(answer.status)) return null;
      const body = answer.status === 200 ? read<{ step?: string; nonce?: string; capture?: OfferedCapture }>(answer.body) : null;
      if (body?.step !== 'selfie' || typeof body.nonce !== 'string' || !body.nonce) throw ended(answer.status === 200 ? 500 : answer.status);
      return { nonce: body.nonce, vendor: typeof body.capture?.kind === 'string' ? body.capture.kind : null, live: liveOf(body.capture) };
    },
    /** Sends the face. A match answers the next step, the Social Security number; a refusal names why, as the hand-off's does. */
    async evidenceSelfie(uuid: string, { nonce, ...selfie }: Selfie): Promise<Outcome> {
      const { status, body } = await post(EVIDENCE_SELFIE_PATH, { document_capture_session_uuid: uuid, nonce, selfie }, nonce);
      if (status === 200 && body?.step === 'ssn') return { verified: true, next: 'ssn' };
      if (status === 422 && body) {
        const code = typeof body.error === 'string' ? body.error : 'unknown';
        return { verified: false, code, error: refusal(code) };
      }
      throw ended(status);
    },
    async offer(uuid: string): Promise<PasskeyOffer | null> {
      const body = await ask<{ nonce?: string; public_key?: Creation }>(paths.passkey, uuid).catch(() => null);
      return body ? offerOf(body.nonce, body.public_key) : null;
    },
    async passkey(uuid: string, offer: PasskeyOffer, made: PasskeyMade, device: string): Promise<boolean> {
      const outcome = await send(paths.passkey, uuid, offer.nonce, { credential_id: standard(made.id), attestation_object: standard(made.attestationObject), client_data_json: standard(made.clientDataJSON), transports: 'internal,hybrid', device_name: device });
      return outcome.verified;
    },
  };
}

export type Handoff = ReturnType<typeof handoff>;
