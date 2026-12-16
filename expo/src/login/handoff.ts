import type { Evidence } from '../chip/evidence';
import { ServerError, type Transport } from './wire';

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

const ENDED: Record<number, [string, string]> = {
  404: ['expired', 'This link has expired. Go back to the website and ask for a new one.'],
  410: ['cancelled', 'This request was cancelled on the website. Start again there.'],
  429: ['rate_limited', 'Too many tries. Wait a while, then start again on the website.'],
};

function ended(status: number): ServerError {
  const [code, message] = ENDED[status] ?? ['server', 'The server could not take this request. Try again from the website.'];
  return new ServerError(code, message);
}

const REFUSED: Record<string, string> = {
  attestation: 'The server could not check that this is the real app on a real phone.',
  nonce: 'That took too long. Open the link from the website again.',
  clone_check: 'The chip could not prove it is not a copy.',
  active_authentication: 'The chip’s own signature did not hold. Try the read again.',
  data_group_hash: 'What the chip sent does not match its own signature.',
  signature: 'The signature in the chip does not hold.',
  untrusted: 'The server does not recognise who signed this passport.',
  expired_certificate: 'The certificate that signed this passport has expired.',
  revoked: 'The certificate that signed this passport was withdrawn.',
  mrz: 'The details in the chip do not add up.',
  expired_document: 'This passport has expired.',
  unsupported_document: 'The server does not take this kind of document. Today that means a U.S. passport.',
  data_group_missing: 'The chip did not give everything the server needs.',
  malformed: 'The server could not read what the app sent.',
  portrait_missing: 'The chip did not give the photo the server asked for.',
  chip_read_missing: 'The server needs the passport read as well.',
  digital_id: 'The server could not use the ID from your wallet.',
  selfie_no_match: 'The face did not match the passport photo.',
  selfie_not_live: 'The check could not tell this was a live face.',
  selfie_quality: 'The picture was not clear enough. Find better light.',
  selfie_malformed: 'The picture was too large to send.',
  selfie_unavailable: 'The website could not compare the picture just now.',
  selfie_liveness_unavailable: 'The website could not check that this was a live face.',
  passkey: 'The passkey could not be checked.',
};

export const refusal = (code: string | undefined) => REFUSED[code?.startsWith('digital_id') ? 'digital_id' : code?.startsWith('passkey') ? 'passkey' : (code ?? '')] ?? 'The server did not accept the passport read.';

const read = <T>(body: string): T | null => {
  try {
    return JSON.parse(body) as T;
  } catch {
    return null;
  }
};

export type PasskeyOffer = { nonce: string; rp: string; challenge: string; user: string; name: string };

export type PasskeyMade = { id: string; clientDataJSON: string; attestationObject: string };

export type Outcome = { verified: true; next: 'selfie' | null } | { verified: false; code: string; error: string };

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

export type FaceCheck = { nonce: string; vendor: string | null };

export type Selfie = { nonce: string; image: string; liveness: { provider: string; transcript: unknown } };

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

type Answer = { verified?: boolean; error?: string; next?: string; pending?: string };

function outcomeOf(status: number, body: Answer | null): Outcome {
  if (status === 200 && body?.verified === true) return { verified: true, next: body.next === 'selfie' ? 'selfie' : null };
  if (status === 422 && body) return { verified: false, code: body.error ?? 'unknown', error: refusal(body.error) };
  throw ended(status);
}

type ChipAsked = { nonce?: string; portrait?: boolean; account?: string };
type WalletAsked = { nonce?: string; digital_id?: { apple_identity_document?: boolean; openid4vp_dc_api?: { request?: string } } };

export function handoff(base: string, transport: Transport) {
  const origin = new URL(base).origin;
  const headers = { Accept: 'application/json', 'X-Login-App': '1' };
  const paths = { chip: '/api/verify/passport_chip', wallet: '/api/verify/digital_id', selfie: '/api/verify/passport_chip/selfie', passkey: '/api/verify/passport_chip/passkey' };
  const sameOrigin = (url: string) => {
    if (new URL(url).origin !== origin) throw new ServerError('left_origin', 'The server sent the app somewhere else, so it stopped.');
  };
  async function ask<T extends { nonce?: string }>(path: string, uuid: string): Promise<T | null> {
    const answer = await transport({ url: `${origin}${path}?${PARAM}=${encodeURIComponent(uuid)}`, method: 'GET', headers });
    sameOrigin(answer.url);
    if (answer.status === 404) return null;
    const body = answer.status === 200 ? read<T>(answer.body) : null;
    if (!body?.nonce) throw ended(answer.status === 200 ? 500 : answer.status);
    return body;
  }
  async function send(path: string, uuid: string, nonce: string, json: Record<string, unknown>): Promise<Outcome> {
    const answer = await transport({ url: `${origin}${path}`, method: 'POST', headers, json: { document_capture_session_uuid: uuid, nonce, ...json }, challenge: nonce });
    sameOrigin(answer.url);
    return outcomeOf(answer.status, read<Answer>(answer.body));
  }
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
  return {
    origin,
    chip,
    wallet,
    async begin(uuid: string): Promise<Asked> {
      const read = await chip(uuid);
      const shown = await wallet(uuid);
      if (!read && !shown) throw ended(404);
      return { chip: !!read, nonce: read?.nonce ?? '', portrait: read?.portrait ?? false, hint: read?.hint ?? null, wallets: shown?.wallets ?? { apple: false, openid4vp: null } };
    },
    submit: (uuid: string, evidence: Evidence) => send(paths.chip, uuid, evidence.nonce, { ...evidence }),
    present: (uuid: string, nonce: string, digital_id: Presentation) => send(paths.wallet, uuid, nonce, { digital_id }),
    async face(uuid: string): Promise<FaceCheck | null> {
      const body = await ask<{ nonce?: string; capture?: { kind?: unknown } }>(paths.selfie, uuid);
      return body ? { nonce: body.nonce!, vendor: typeof body.capture?.kind === 'string' ? body.capture.kind : null } : null;
    },
    selfie: (uuid: string, { nonce, ...selfie }: Selfie) => send(paths.selfie, uuid, nonce, { selfie }),
    async offer(uuid: string): Promise<PasskeyOffer | null> {
      const body = await ask<{ nonce?: string; public_key?: Creation }>(paths.passkey, uuid).catch(() => null);
      return body ? offerOf(body.nonce, body.public_key) : null;
    },
    async passkey(uuid: string, offer: PasskeyOffer, made: PasskeyMade, device: string): Promise<boolean> {
      const outcome = await send(paths.passkey, uuid, offer.nonce, { attestation_object: standard(made.attestationObject), client_data_json: standard(made.clientDataJSON), transports: 'internal,hybrid', device_name: device });
      return outcome.verified;
    },
  };
}

export type Handoff = ReturnType<typeof handoff>;
