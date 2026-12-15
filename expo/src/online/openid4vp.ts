// OpenID4VP 1.0 over the Digital Credentials API (Appendix A), unsigned, asking for an mso_mdoc with DCQL and an
// encrypted answer (response_mode dc_api.jwt). Chrome passes this to Android wallets, Google Wallet among them.
import { p256 } from '@noble/curves/nist.js';
import { sha256 } from '@noble/hashes/sha2.js';

import { ID_PASS_DOCTYPE, MDL_DOCTYPE, PHOTO_ID_DOCTYPE, type ItemsRequest } from '../mdoc/types';
import { ecKey, readCert } from '../mdoc/x509';
import { b64u, fromUtf8, unb64u, utf8 } from './b64';
import { cbor } from './cbor';
import { jweDecrypt, jweEncrypt } from './jwe';
import { fromJwk, newKeyPair, randomBytes, toJwk, type Jwk, type KeyPair } from './keys';
import type { Opened, Prepared } from './protocol';

export const OPENID4VP = 'openid4vp-v1-unsigned';
export const OPENID4VP_SIGNED = 'openid4vp-v1-signed';

const IDS: Record<string, string> = { [MDL_DOCTYPE]: 'mdl', [PHOTO_ID_DOCTYPE]: 'photoid', [ID_PASS_DOCTYPE]: 'idpass' };
export const credentialId = (docType: string, index = 0) => IDS[docType] ?? `doc${index}`;

export const thumbprint = (jwk: Pick<Jwk, 'crv' | 'kty' | 'x' | 'y'>) => sha256(utf8(JSON.stringify({ crv: jwk.crv, kty: jwk.kty, x: jwk.x, y: jwk.y })));

export function dcql(items: ItemsRequest | ItemsRequest[]) {
  const all = Array.isArray(items) ? items : [items];
  const credentials = all.map((one, i) => ({
    id: credentialId(one.docType, i),
    format: 'mso_mdoc',
    meta: { doctype_value: one.docType },
    claims: Object.entries(one.nameSpaces).flatMap(([ns, els]) => Object.entries(els).map(([el, retain]) => ({ path: [ns, el], intent_to_retain: retain }))),
  }));
  return credentials.length > 1 ? { credentials, credential_sets: [{ options: credentials.map((c) => [c.id]) }] } : { credentials };
}

export const transcript = (origin: string, nonce: string, jwkThumbprint: Uint8Array | null) => cbor([null, null, ['OpenID4VPDCAPIHandover', sha256(cbor([origin, nonce, jwkThumbprint]))]]);

export function prepare(items: ItemsRequest | ItemsRequest[], origin: string, key: KeyPair = newKeyPair(), nonce: string = b64u(randomBytes(32))): Prepared {
  const all = Array.isArray(items) ? items : [items];
  const jwk: Jwk = { ...toJwk(key.publicKey), kid: '1', use: 'enc', alg: 'ECDH-ES' };
  return {
    protocol: OPENID4VP,
    items: all[0],
    alternatives: all,
    data: {
      response_type: 'vp_token',
      response_mode: 'dc_api.jwt',
      nonce,
      dcql_query: dcql(all),
      client_metadata: {
        jwks: { keys: [jwk] },
        encrypted_response_enc_values_supported: ['A128GCM'],
        vp_formats_supported: { mso_mdoc: { deviceauth_alg_values: [-7], issuerauth_alg_values: [-7] } },
      },
    },
    open(data: unknown): Opened {
      const body = (typeof data === 'string' ? JSON.parse(data) : data) as { response?: string; vp_token?: unknown; error?: string } | undefined;
      if (body?.error) throw new Error(`The wallet said ${body.error}`);
      let token = body?.vp_token;
      let print: Uint8Array | null = null;
      if (typeof body?.response === 'string') {
        token = (jweDecrypt(key, body.response).payload as { vp_token?: unknown }).vp_token;
        print = thumbprint(jwk);
      }
      const given = (token as Record<string, unknown> | undefined) ?? {};
      const at = all.findIndex((one, i) => given[credentialId(one.docType, i)] !== undefined);
      const presentations = at < 0 ? undefined : given[credentialId(all[at].docType, at)];
      const first = Array.isArray(presentations) ? presentations[0] : presentations;
      if (typeof first !== 'string') throw new Error('The wallet sent no mobile ID');
      return { deviceResponse: unb64u(first), sessionTranscript: transcript(origin, nonce, print), items: all[at] };
    },
  };
}

type Claim = { path: [string, string]; intent_to_retain?: boolean };
type Request = { nonce: string; dcql_query: { credentials: { id: string; meta: { doctype_value: string }; claims: Claim[] }[] }; client_metadata: { jwks: { keys: Jwk[] } } };

export function readRequest(data: Request, origin: string, holds: (docType: string) => boolean = () => true) {
  const credential = data.dcql_query.credentials.find((c) => holds(c.meta.doctype_value)) ?? data.dcql_query.credentials[0];
  const nameSpaces: ItemsRequest['nameSpaces'] = {};
  for (const { path, intent_to_retain } of credential.claims) (nameSpaces[path[0]] ??= {})[path[1]] = intent_to_retain ?? false;
  const jwk = data.client_metadata.jwks.keys[0];
  const sessionTranscript = transcript(origin, data.nonce, thumbprint(jwk));
  return {
    items: { docType: credential.meta.doctype_value, nameSpaces } as ItemsRequest,
    sessionTranscript,
    seal: (deviceResponse: Uint8Array) => ({ response: jweEncrypt(fromJwk(jwk), { vp_token: { [credential.id]: [b64u(deviceResponse)] } }, { kid: jwk.kid }) }),
  };
}

export type SignedRequest = Request & { client_id: string; expected_origins: string[] };

export function readJws(compact: string): { header: { alg?: string; typ?: string; x5c?: string[] }; payload: SignedRequest; certificate: Uint8Array } {
  const [h, p, s] = compact.split('.');
  if (!h || !p || !s) throw new Error('Not a signed request');
  const header = JSON.parse(fromUtf8(unb64u(h))) as { alg?: string; typ?: string; x5c?: string[] };
  if (header.alg !== 'ES256' || header.typ !== 'oauth-authz-req+jwt' || !header.x5c?.length) throw new Error('The signed request has the wrong header');
  const certificate = unb64u(header.x5c[0]);
  if (!p256.verify(unb64u(s), sha256(utf8(`${h}.${p}`)), ecKey(readCert(certificate)).point, { prehash: false, lowS: false })) throw new Error('The request’s signature does not match its certificate');
  const payload = JSON.parse(fromUtf8(unb64u(p))) as SignedRequest;
  if (payload.client_id !== `x509_hash:${b64u(sha256(certificate))}`) throw new Error('The request names a different certificate');
  return { header, payload, certificate };
}

export function readSignedRequest(data: { request: string }, origin: string, holds?: (docType: string) => boolean) {
  const { payload, certificate } = readJws(data.request);
  if (!payload.expected_origins?.includes(origin)) throw new Error('The request was signed for another website');
  return { ...readRequest(payload, origin, holds), reader: readCert(certificate).subjectNames.CN ?? 'Unnamed reader' };
}
