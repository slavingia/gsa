import type { Evidence } from '../chip/evidence';
import type { Presentation } from './device';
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

const read = <T>(body: string): T | null => {
  try {
    return JSON.parse(body) as T;
  } catch {
    return null;
  }
};

export type Outcome = { verified: true; returnTo: string | null; next: 'selfie' | null } | { verified: false; error: string };

export type Asked = { nonce: string; portrait: boolean; digitalId: boolean };

export type Sent = Evidence | { nonce: string; digital_id: Presentation };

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
      const body = answer.status === 200 ? read<{ nonce?: string; portrait?: boolean; digital_id?: boolean }>(answer.body) : null;
      if (!body?.nonce) throw ended(answer.status === 200 ? 500 : answer.status);
      return { nonce: body.nonce, portrait: body.portrait === true, digitalId: body.digital_id === true };
    },
    async submit(uuid: string, evidence: Sent): Promise<Outcome> {
      const answer = await transport({ url: `${origin}${path}`, method: 'POST', headers, json: { document_capture_session_uuid: uuid, ...evidence } });
      sameOrigin(answer.url);
      const body = read<{ verified?: boolean; error?: string; return_to?: string; next?: string }>(answer.body);
      if (answer.status === 200 && body?.verified === true) {
        const to = typeof body.return_to === 'string' && body.return_to.startsWith('/') && !body.return_to.startsWith('//') ? `${origin}${body.return_to}` : null;
        return { verified: true, returnTo: to, next: body.next === 'selfie' ? 'selfie' : null };
      }
      if (answer.status === 422 && body) return { verified: false, error: body.error ?? 'The server did not accept the passport read.' };
      throw ended(answer.status);
    },
  };
}

export type Handoff = ReturnType<typeof handoff>;
