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
};

export const refusal = (code: string | undefined) => REFUSED[code?.startsWith('digital_id') ? 'digital_id' : (code ?? '')] ?? 'The server did not accept the passport read.';

const read = <T>(body: string): T | null => {
  try {
    return JSON.parse(body) as T;
  } catch {
    return null;
  }
};

export type Outcome = { verified: true; next: 'selfie' | null } | { verified: false; code: string; error: string };

export type Offered = { apple: boolean; openid4vp: string | null };

export type Asked = { nonce: string; portrait: boolean; wallets: Offered; hint: string | null };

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

export type Sent = (Evidence & { digital_id?: Presentation }) | { nonce: string; digital_id: Presentation };

export function handoff(base: string, transport: Transport) {
  const origin = new URL(base).origin;
  const headers = { Accept: 'application/json', 'X-Login-App': '1' };
  const path = '/api/verify/passport_chip';
  const sameOrigin = (url: string) => {
    if (new URL(url).origin !== origin) throw new ServerError('left_origin', 'The server sent the app somewhere else, so it stopped.');
  };
  return {
    origin,
    async begin(uuid: string): Promise<Asked> {
      const answer = await transport({ url: `${origin}${path}?${PARAM}=${encodeURIComponent(uuid)}`, method: 'GET', headers });
      sameOrigin(answer.url);
      const body = answer.status === 200 ? read<{ nonce?: string; portrait?: boolean; account_hint?: string; digital_id?: { apple_identity_document?: boolean; openid4vp_dc_api?: { request?: string } } }>(answer.body) : null;
      if (!body?.nonce) throw ended(answer.status === 200 ? 500 : answer.status);
      const offer = body.digital_id ?? {};
      const request = offer.openid4vp_dc_api?.request;
      return { nonce: body.nonce, portrait: body.portrait === true, wallets: { apple: offer.apple_identity_document === true, openid4vp: typeof request === 'string' ? request : null }, hint: hintOf(body.account_hint) };
    },
    async submit(uuid: string, evidence: Sent): Promise<Outcome> {
      const answer = await transport({ url: `${origin}${path}`, method: 'POST', headers, json: { document_capture_session_uuid: uuid, ...evidence }, challenge: evidence.nonce });
      sameOrigin(answer.url);
      const body = read<{ verified?: boolean; error?: string; next?: string }>(answer.body);
      if (answer.status === 200 && body?.verified === true) return { verified: true, next: body.next === 'selfie' ? 'selfie' : null };
      if (answer.status === 422 && body) return { verified: false, code: body.error ?? 'unknown', error: refusal(body.error) };
      throw ended(answer.status);
    },
  };
}

export type Handoff = ReturnType<typeof handoff>;
