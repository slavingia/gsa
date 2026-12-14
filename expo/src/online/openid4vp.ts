// OpenID4VP 1.0 over the Digital Credentials API (Appendix A), unsigned, asking for an mso_mdoc with DCQL and an
// encrypted answer (response_mode dc_api.jwt). Chrome passes this to Android wallets, Google Wallet among them.
import { sha256 } from '@noble/hashes/sha2.js';

import type { ItemsRequest } from '../mdoc/types';
import { b64u, unb64u, utf8 } from './b64';
import { cbor } from './cbor';
import { jweDecrypt, jweEncrypt } from './jwe';
import { fromJwk, newKeyPair, randomBytes, toJwk, type Jwk, type KeyPair } from './keys';
import type { Opened, Prepared } from './protocol';

export const OPENID4VP = 'openid4vp-v1-unsigned';
const ID = 'mdl';

/** JWK SHA-256 Thumbprint (RFC 7638): the required members, in lexical order, with no spaces. */
export const thumbprint = (jwk: Pick<Jwk, 'crv' | 'kty' | 'x' | 'y'>) => sha256(utf8(JSON.stringify({ crv: jwk.crv, kty: jwk.kty, x: jwk.x, y: jwk.y })));

/** The DCQL query (OpenID4VP section 6) for one mdoc with the elements of an ItemsRequest. */
export function dcql(items: ItemsRequest) {
  const claims = Object.entries(items.nameSpaces).flatMap(([ns, els]) => Object.entries(els).map(([el, retain]) => ({ path: [ns, el], intent_to_retain: retain })));
  return { credentials: [{ id: ID, format: 'mso_mdoc', meta: { doctype_value: items.docType }, claims }] };
}

/**
 * SessionTranscript = [null, null, ["OpenID4VPDCAPIHandover", sha256(cbor([origin, nonce, jwkThumbprint]))]]
 * (OpenID4VP 1.0, B.2.6.2). The thumbprint is of the key the answer was encrypted to, or null for an unencrypted one.
 */
export const transcript = (origin: string, nonce: string, jwkThumbprint: Uint8Array | null) => cbor([null, null, ['OpenID4VPDCAPIHandover', sha256(cbor([origin, nonce, jwkThumbprint]))]]);

export function prepare(items: ItemsRequest, origin: string, key: KeyPair = newKeyPair(), nonce: string = b64u(randomBytes(32))): Prepared {
  const jwk: Jwk = { ...toJwk(key.publicKey), kid: '1', use: 'enc', alg: 'ECDH-ES' };
  return {
    protocol: OPENID4VP,
    items,
    data: {
      response_type: 'vp_token',
      response_mode: 'dc_api.jwt',
      nonce,
      dcql_query: dcql(items),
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
      const presentations = (token as Record<string, unknown> | undefined)?.[ID];
      const first = Array.isArray(presentations) ? presentations[0] : presentations;
      if (typeof first !== 'string') throw new Error('The wallet sent no mobile ID');
      return { deviceResponse: unb64u(first), sessionTranscript: transcript(origin, nonce, print) };
    },
  };
}

type Claim = { path: [string, string]; intent_to_retain?: boolean };
type Request = { nonce: string; dcql_query: { credentials: { id: string; meta: { doctype_value: string }; claims: Claim[] }[] }; client_metadata: { jwks: { keys: Jwk[] } } };

/** The wallet's side, for the sample wallet and the tests. */
export function readRequest(data: Request, origin: string) {
  const credential = data.dcql_query.credentials[0];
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
