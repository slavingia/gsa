import { createHash, createPrivateKey, sign as ecdsa, X509Certificate } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { decode, embed, encode, Tag } from './cbor.mjs';

export const MDL = 'org.iso.18013.5.1.mDL';
export const PHOTO_ID = 'org.iso.23220.photoid.1';
export const ID_PASS = 'com.google.wallet.idcard.1';

const BASIC = ['family_name', 'given_name', 'birth_date', 'age_over_18', 'age_over_21'];
const ADDRESS = ['resident_address', 'resident_city', 'resident_state', 'resident_postal_code'];

export const DEFAULT_POLICY = {
  [MDL]: { 'org.iso.18013.5.1': [...BASIC, ...ADDRESS] },
  [PHOTO_ID]: { 'org.iso.23220.1': BASIC },
  [ID_PASS]: { 'org.iso.18013.5.1': BASIC },
};

export class Refused extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const refuse = (status, message) => {
  throw new Refused(status, message);
};

const b64u = (b) => Buffer.from(b).toString('base64url');
const sha256 = (b) => createHash('sha256').update(b).digest();

export function readChain(pem) {
  const blocks = String(pem).match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g) ?? [];
  if (!blocks.length) throw new Error('No certificate found');
  return blocks.map((b) => new X509Certificate(b));
}

export function identity(keyPem, chainPem, now = new Date()) {
  const key = createPrivateKey(keyPem);
  if (key.asymmetricKeyType !== 'ec' || key.asymmetricKeyDetails?.namedCurve !== 'prime256v1') throw new Error('The reader key must be EC P-256');
  const chain = readChain(chainPem);
  if (!chain[0].checkPrivateKey(key)) throw new Error('The reader key does not match the first certificate');
  if (now < new Date(chain[0].validFrom) || now > new Date(chain[0].validTo)) throw new Error('The reader certificate is outside its dates');
  const sent = chain.length > 1 && chain.at(-1).subject === chain.at(-1).issuer ? chain.slice(0, -1) : chain;
  return { key, chain: sent.map((c) => new Uint8Array(c.raw)) };
}

export function configFrom(env, read = (p) => readFileSync(p, 'utf8')) {
  const origins = (env.READER_ORIGINS ?? '').split(',').map((o) => o.trim().toLowerCase().replace(/\/+$/, '')).filter(Boolean);
  const load = (prefix) => {
    const key = env[`${prefix}_READER_KEY_FILE`];
    const cert = env[`${prefix}_READER_CERT_FILE`];
    return key && cert ? identity(read(key), read(cert)) : undefined;
  };
  return {
    origins,
    apple: load('APPLE'),
    google: load('GOOGLE'),
    googleMetadata: env.GOOGLE_RP_METADATA || undefined,
    policy: env.READER_POLICY_FILE ? JSON.parse(read(env.READER_POLICY_FILE)) : DEFAULT_POLICY,
  };
}

export function checkOrigin(config, origin) {
  if (typeof origin !== 'string' || !origin) refuse(403, 'No Origin header');
  const clean = origin.toLowerCase();
  if (!config.origins.includes(clean)) refuse(403, 'This origin may not ask for signatures');
  return clean;
}

function checkItems(config, docType, nameSpaces) {
  const allowed = config.policy[docType];
  if (!allowed) refuse(400, `Document type ${String(docType)} is not allowed`);
  const entries = Object.entries(nameSpaces ?? {});
  if (!entries.length) refuse(400, 'Nothing was asked for');
  for (const [ns, elements] of entries) {
    const names = Object.entries(elements ?? {});
    if (!names.length) refuse(400, 'Nothing was asked for');
    for (const [name, retain] of names) {
      if (!allowed[ns]?.includes(name)) refuse(400, `${ns} ${name} is not allowed`);
      if (retain !== false) refuse(400, 'This reader keeps nothing, so intent to retain must be false');
    }
  }
}

function sign1(id, toBeSignedPayload) {
  const protectedBytes = encode(new Map([[1, -7]]));
  const signature = ecdsa('sha256', encode(['Signature1', protectedBytes, new Uint8Array(0), toBeSignedPayload]), { key: id.key, dsaEncoding: 'ieee-p1363' });
  return [protectedBytes, new Map([[33, id.chain.length === 1 ? id.chain[0] : id.chain]]), null, new Uint8Array(signature)];
}

export function signAnnexC(config, origin, body) {
  const from = checkOrigin(config, origin);
  if (!config.apple) refuse(503, 'No reader certificate for ISO 18013-7 Annex C is set up');
  const { encryptionInfo, docRequests } = body ?? {};
  if (typeof encryptionInfo !== 'string' || !/^[A-Za-z0-9_-]{40,2000}$/.test(encryptionInfo)) refuse(400, 'encryptionInfo must be base64url');
  let info;
  try {
    info = decode(Buffer.from(encryptionInfo, 'base64url'));
  } catch {
    refuse(400, 'encryptionInfo is not CBOR');
  }
  if (!Array.isArray(info) || info[0] !== 'dcapi' || !(info[1] instanceof Map)) refuse(400, 'encryptionInfo is not for the Digital Credentials API');
  const nonce = info[1].get('nonce');
  const recipient = info[1].get('recipientPublicKey');
  if (!(nonce instanceof Uint8Array) || nonce.length < 16) refuse(400, 'The nonce must be at least 16 bytes');
  if (!(recipient instanceof Map) || recipient.get(1) !== 2 || recipient.get(-1) !== 1) refuse(400, 'The recipient key must be P-256');
  if (!Array.isArray(docRequests) || !docRequests.length || docRequests.length > 4) refuse(400, 'Between one and four documents may be asked for');
  const items = docRequests.map((d) => {
    checkItems(config, d?.docType, d?.nameSpaces);
    return embed(new Map([['docType', d.docType], ['nameSpaces', new Map(Object.entries(d.nameSpaces).map(([ns, els]) => [ns, new Map(Object.entries(els))]))]]));
  });
  const requestInfo = embed(new Map([['useCases', [new Map([['mandatory', true], ['documentSets', items.map((_, i) => [i])]])]]]));
  const sessionTranscript = [null, null, ['dcapi', sha256(encode([encryptionInfo, from]))]];
  const readerAuthenticationAllBytes = encode(embed(['ReaderAuthenticationAll', sessionTranscript, items, requestInfo]));
  const deviceRequest = encode(
    new Map([
      ['version', '1.1'],
      ['docRequests', items.map((itemsRequest) => new Map([['itemsRequest', itemsRequest]]))],
      ['readerAuthAll', [sign1(config.apple, readerAuthenticationAllBytes)]],
      ['deviceRequestInfo', requestInfo],
    ]),
  );
  return { deviceRequest: b64u(deviceRequest) };
}

export function signOpenid4vp(config, origin, body) {
  const from = checkOrigin(config, origin);
  if (!config.google) refuse(503, 'No reader certificate for OpenID4VP is set up');
  const r = body?.request;
  if (!r || typeof r !== 'object') refuse(400, 'No request to sign');
  if (r.response_type !== 'vp_token') refuse(400, 'response_type must be vp_token');
  if (r.response_mode !== 'dc_api.jwt') refuse(400, 'The answer must be encrypted (response_mode dc_api.jwt)');
  if (typeof r.nonce !== 'string' || r.nonce.length < 22 || r.nonce.length > 200) refuse(400, 'The nonce must be at least 16 random bytes, base64url');
  const credentials = r.dcql_query?.credentials;
  if (!Array.isArray(credentials) || !credentials.length || credentials.length > 4) refuse(400, 'Between one and four documents may be asked for');
  const ids = new Set();
  const cleanCredentials = credentials.map((c) => {
    if (typeof c?.id !== 'string' || !/^[A-Za-z0-9_-]{1,40}$/.test(c.id) || ids.has(c.id)) refuse(400, 'Each credential needs its own id');
    ids.add(c.id);
    if (c.format !== 'mso_mdoc') refuse(400, 'Only mso_mdoc is asked for');
    const docType = c.meta?.doctype_value;
    if (!Array.isArray(c.claims)) refuse(400, 'Nothing was asked for');
    const nameSpaces = {};
    for (const claim of c.claims) {
      if (!Array.isArray(claim?.path) || claim.path.length !== 2) refuse(400, 'Each claim path is a namespace and an element');
      (nameSpaces[claim.path[0]] ??= {})[claim.path[1]] = claim.intent_to_retain ?? false;
    }
    checkItems(config, docType, nameSpaces);
    return { id: c.id, format: 'mso_mdoc', meta: { doctype_value: docType }, claims: c.claims.map((claim) => ({ path: [claim.path[0], claim.path[1]], intent_to_retain: false })) };
  });
  const dcql = { credentials: cleanCredentials };
  if (cleanCredentials.length > 1) dcql.credential_sets = [{ options: cleanCredentials.map((c) => [c.id]) }];
  const jwk = r.client_metadata?.jwks?.keys?.[0];
  if (!jwk || jwk.kty !== 'EC' || jwk.crv !== 'P-256' || typeof jwk.x !== 'string' || typeof jwk.y !== 'string' || 'd' in jwk) refuse(400, 'The answer must be encrypted to a P-256 public key');
  const leaf = config.google.chain[0];
  const payload = {
    response_type: 'vp_token',
    response_mode: 'dc_api.jwt',
    client_id: `x509_hash:${b64u(sha256(leaf))}`,
    expected_origins: [from],
    nonce: r.nonce,
    dcql_query: dcql,
    client_metadata: {
      jwks: { keys: [{ kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y, use: 'enc', kid: typeof jwk.kid === 'string' ? jwk.kid : '1', alg: 'ECDH-ES' }] },
      encrypted_response_enc_values_supported: ['A128GCM'],
      vp_formats_supported: { mso_mdoc: { deviceauth_alg_values: [-7], issuerauth_alg_values: [-7] } },
      ...(config.googleMetadata ? { gw_rp_metadata_bytes: config.googleMetadata } : {}),
    },
  };
  const header = { alg: 'ES256', typ: 'oauth-authz-req+jwt', kid: '1', x5c: config.google.chain.map((c) => Buffer.from(c).toString('base64')) };
  const signingInput = `${b64u(JSON.stringify(header))}.${b64u(JSON.stringify(payload))}`;
  const signature = ecdsa('sha256', Buffer.from(signingInput), { key: config.google.key, dsaEncoding: 'ieee-p1363' });
  return { request: `${signingInput}.${b64u(signature)}` };
}

export { Tag };
