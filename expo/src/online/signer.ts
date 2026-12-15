import * as annexC from './annexc';
import { readJws } from './openid4vp';
import type { Prepared } from './protocol';

export type Post = (url: string, body: unknown) => Promise<unknown>;

export const signerUrl = (): string | undefined => process.env.EXPO_PUBLIC_READER_SIGNER?.replace(/\/+$/, '') || undefined;

export const post: Post = async (url, body) => {
  const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const answer = (await response.json()) as { error?: string };
  if (!response.ok) throw new Error(answer.error ?? `The signing service answered ${response.status}`);
  return answer;
};

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export async function signAnnexC(prepared: Prepared, url: string, send: Post = post): Promise<Prepared> {
  const asked = prepared.alternatives ?? [prepared.items];
  const answer = (await send(`${url}/sign/org-iso-mdoc`, { encryptionInfo: prepared.data.encryptionInfo, docRequests: asked })) as { deviceRequest?: string };
  if (typeof answer.deviceRequest !== 'string') throw new Error('The signing service sent no request');
  if (!same(annexC.requested(answer.deviceRequest), asked)) throw new Error('The signing service changed what was asked for');
  return { ...prepared, signed: true, data: { ...prepared.data, deviceRequest: answer.deviceRequest } };
}

export async function signOpenid4vp(prepared: Prepared, url: string, send: Post = post): Promise<Prepared> {
  const answer = (await send(`${url}/sign/openid4vp`, { request: prepared.data })) as { request?: string };
  if (typeof answer.request !== 'string') throw new Error('The signing service sent no request');
  const { payload } = readJws(answer.request);
  const mine = prepared.data as { nonce: string; dcql_query: { credentials: unknown[] }; client_metadata: { jwks: unknown } };
  const key = (jwks: unknown) => (jwks as { keys: { x: string; y: string }[] }).keys.map((k) => [k.x, k.y]);
  const claims = (list: unknown[]) => (list as { id: string; meta: unknown; claims: { path: string[] }[] }[]).map((c) => [c.id, c.meta, c.claims.map((x) => x.path)]);
  if (payload.nonce !== mine.nonce || !same(claims(payload.dcql_query.credentials), claims(mine.dcql_query.credentials)) || !same(key(payload.client_metadata.jwks), key(mine.client_metadata.jwks))) throw new Error('The signing service changed what was asked for');
  return { ...prepared, protocol: 'openid4vp-v1-signed', signed: true, data: { request: answer.request } };
}
