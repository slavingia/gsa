import { b64, b64u, sha256, token, unb64, utf8 } from './bytes.mjs';
import { readJwt, thumbprint, verifyJwt } from './jose.mjs';
import { handover, issueMdoc, MDL_NS, MSO_MDOC, mdocFromString, mdocToString, verifyPresentation } from './mdoc.mjs';
import { DEMO_KEY_STORAGE, HARDWARE_KEY_STORAGE, metadataFor, RESIDENT, TENANTS } from './profiles.mjs';
import { CLIENT_ID, createProvider, makeAuthority, Unattested } from './provider.mjs';
import { issueSdJwt, verifySdJwt } from './sdjwt.mjs';
import { makeStatusList } from './status.mjs';
import { verifyChain } from './x509.mjs';

const PRE_AUTHORIZED = 'urn:ietf:params:oauth:grant-type:pre-authorized_code';
const MDOC_SIGNER = '1.0.18013.5.1.2';
const LIST_SIZE = 4096;

class Refused extends Error {
  constructor(status, error, description, headers = {}) {
    super(description ?? error);
    this.status = status;
    this.error = error;
    this.headers = headers;
  }
}

const refuse = (status, error, description, headers) => {
  throw new Refused(status, error, description, headers);
};

const json = (status, body, headers = {}) => ({ status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers }, body: JSON.stringify(body) });

const escape = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function form(request) {
  const type = request.headers['content-type'] ?? '';
  if (type.includes('application/json')) {
    try {
      return JSON.parse(request.body || '{}');
    } catch {
      refuse(400, 'invalid_request', 'The body is not JSON');
    }
  }
  return Object.fromEntries(new URLSearchParams(request.body ?? ''));
}

export async function createService({ origin, now = () => new Date(), demo = true, records = { [RESIDENT.id]: RESIDENT }, authorities = {}, provider, adminToken } = {}) {
  const base = origin.replace(/\/+$/, '');
  const walletProvider = provider ?? (await createProvider({ now }));
  const walletRoots = [walletProvider.root];
  const acceptedStorage = demo ? [DEMO_KEY_STORAGE, ...HARDWARE_KEY_STORAGE] : HARDWARE_KEY_STORAGE;
  const seconds = () => Math.floor(now().getTime() / 1000);

  const tenants = {};
  for (const [id, profile] of Object.entries(TENANTS)) {
    const mdoc = Object.values(profile.configurations).some((c) => c.format === MSO_MDOC);
    const authority =
      authorities[id] ??
      (await makeAuthority({ organization: `${profile.organization}. Demo key that no real verifier trusts`, root: `${profile.name} demo issuing root`, leaf: `${profile.name} demo credential signer`, now: now(), usage: mdoc ? MDOC_SIGNER : undefined, uri: `${base}/${id}` }));
    tenants[id] = { id, profile, issuer: `${base}/${id}`, authority, revoked: new Set(), documents: new Map(), next: Math.floor(Math.random() * 64), issuedCount: 0 };
  }

  const recordOf = (tenant, id = RESIDENT.id) => records[`${tenant.id}:${id}`] ?? records[id];

  const offers = new Map();
  const pushed = new Map();
  const codes = new Map();
  const preAuthorized = new Map();
  const tokens = new Map();
  const nonces = new Map();
  const seen = new Map();
  const dpopNonces = [token(12)];

  const live = (map, key) => {
    const value = map.get(key);
    if (!value) return undefined;
    if (value.expires < now().getTime()) {
      map.delete(key);
      return undefined;
    }
    return value;
  };
  const once = (jti, ttl = 600_000) => {
    const at = now().getTime();
    for (const [k, v] of seen) if (v < at) seen.delete(k);
    if (seen.has(jti)) return false;
    seen.set(jti, at + ttl);
    return true;
  };

  async function client(request, tenant) {
    const attestation = request.headers['oauth-client-attestation'];
    const pop = request.headers['oauth-client-attestation-pop'];
    if (!attestation || !pop) refuse(401, 'invalid_client', 'A wallet attestation is required');
    try {
      const { header, payload } = readJwt(attestation);
      if (header.typ !== 'oauth-client-attestation+jwt') throw new Error('Wrong attestation type');
      const trust = await verifyChain((header.x5c ?? []).map(unb64), walletRoots, now());
      await verifyJwt(attestation, trust.jwk);
      if (payload.exp < seconds()) throw new Error('The wallet attestation has expired');
      if (!demo && payload.app_integrity !== 'verified') throw new Error('The wallet provider did not verify this app');
      const proof = await verifyJwt(pop, payload.cnf.jwk, { typ: 'oauth-client-attestation-pop+jwt' });
      if (proof.payload.iss !== payload.sub) throw new Error('The proof names another wallet');
      if (![].concat(proof.payload.aud).includes(tenant.issuer)) throw new Error('The proof was made for another issuer');
      if (Math.abs(seconds() - (proof.payload.iat ?? proof.payload.exp - 60)) > 300 || proof.payload.exp < seconds()) throw new Error('The proof is not fresh');
      if (!proof.payload.jti || !once(`pop:${proof.payload.jti}`)) throw new Error('The proof was used before');
      return { clientId: payload.sub, key: await thumbprint(payload.cnf.jwk), name: payload.wallet_name };
    } catch (error) {
      if (error instanceof Refused) throw error;
      refuse(401, 'invalid_client', error.message);
    }
  }

  async function dpop(request, { accessToken } = {}) {
    const proof = request.headers.dpop;
    const nonceHeader = { 'dpop-nonce': dpopNonces[0] };
    if (!proof) refuse(400, 'invalid_dpop_proof', 'A DPoP proof is required', nonceHeader);
    let read;
    try {
      const { header } = readJwt(proof);
      if (header.typ !== 'dpop+jwt' || !header.jwk) throw new Error('Not a DPoP proof');
      read = await verifyJwt(proof, header.jwk);
      const { htm, htu, iat, jti, ath } = read.payload;
      if (htm !== request.method) throw new Error('The proof is for another method');
      if (htu !== request.url.split('?')[0]) throw new Error('The proof is for another address');
      if (Math.abs(seconds() - iat) > 300) throw new Error('The proof is not fresh');
      if (!jti || !once(`dpop:${jti}`)) throw new Error('The proof was used before');
      if (accessToken && ath !== b64u(await sha256(utf8(accessToken)))) throw new Error('The proof does not cover this access token');
    } catch (error) {
      refuse(400, 'invalid_dpop_proof', error.message, nonceHeader);
    }
    if (!dpopNonces.includes(read.payload.nonce)) refuse(accessToken ? 401 : 400, 'use_dpop_nonce', 'Use the nonce in the DPoP-Nonce header', accessToken ? { ...nonceHeader, 'www-authenticate': 'DPoP error="use_dpop_nonce"' } : nonceHeader);
    return thumbprint(read.header.jwk);
  }

  const configured = (tenant, scope) => Object.entries(tenant.profile.configurations).filter(([, c]) => String(scope ?? '').split(' ').includes(c.scope)).map(([id]) => id);

  function issuerMetadata(tenant) {
    return {
      credential_issuer: tenant.issuer,
      credential_endpoint: `${tenant.issuer}/credential`,
      nonce_endpoint: `${tenant.issuer}/nonce`,
      display: [{ name: tenant.profile.organization, locale: 'en-US' }],
      credential_configurations_supported: Object.fromEntries(Object.keys(tenant.profile.configurations).map((id) => [id, metadataFor(tenant.id, id, tenant.issuer, acceptedStorage)])),
    };
  }

  function serverMetadata(tenant) {
    return {
      issuer: tenant.issuer,
      authorization_endpoint: `${tenant.issuer}/authorize`,
      token_endpoint: `${tenant.issuer}/token`,
      pushed_authorization_request_endpoint: `${tenant.issuer}/par`,
      require_pushed_authorization_requests: true,
      response_types_supported: ['code'],
      grant_types_supported: tenant.profile.grants.map((g) => (g === 'pre-authorized_code' ? PRE_AUTHORIZED : g)),
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['attest_jwt_client_auth'],
      dpop_signing_alg_values_supported: ['ES256'],
      authorization_response_iss_parameter_supported: true,
      scopes_supported: Object.values(tenant.profile.configurations).map((c) => c.scope),
      'pre-authorized_grant_anonymous_access_supported': false,
      ...(tenant.profile.proofing ? { proofing_endpoint: `${tenant.issuer}/proofing` } : {}),
    };
  }

  function newOffer(tenant, query) {
    const configuration = query.get('configuration') ?? Object.keys(tenant.profile.configurations)[0];
    if (!tenant.profile.configurations[configuration]) refuse(400, 'invalid_request', 'Unknown credential configuration');
    const id = token(12);
    let grants;
    let txCode;
    if (query.get('grant') === 'pre-authorized') {
      if (!tenant.profile.grants.includes('pre-authorized_code')) refuse(400, 'invalid_request', 'This issuer asks every resident to sign in');
      const code = token(24);
      txCode = query.has('tx') ? String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0') : undefined;
      preAuthorized.set(code, { tenant: tenant.id, configuration, subject: RESIDENT.id, txCode, expires: now().getTime() + 300_000 });
      grants = { [PRE_AUTHORIZED]: { 'pre-authorized_code': code, ...(txCode ? { tx_code: { length: 6, input_mode: 'numeric', description: 'The six digits the issuer gave you' } } : {}) } };
    } else {
      grants = { authorization_code: { issuer_state: id } };
    }
    const offer = { credential_issuer: tenant.issuer, credential_configuration_ids: [configuration], grants };
    offers.set(id, { offer, expires: now().getTime() + 600_000 });
    const uri = `${tenant.issuer}/offers/${id}`;
    return json(200, { credential_offer: offer, credential_offer_uri: uri, link: `openid-credential-offer://?credential_offer_uri=${encodeURIComponent(uri)}`, ...(txCode ? { tx_code: txCode } : {}) });
  }

  async function par(request, tenant) {
    const who = await client(request, tenant);
    const body = form(request);
    if (body.client_id !== who.clientId) refuse(400, 'invalid_request', 'client_id must be the wallet named in the attestation');
    if (body.response_type !== 'code') refuse(400, 'unsupported_response_type');
    if (body.code_challenge_method !== 'S256' || !/^[A-Za-z0-9_-]{43}$/.test(body.code_challenge ?? '')) refuse(400, 'invalid_request', 'PKCE with S256 is required');
    let redirect;
    try {
      redirect = new URL(body.redirect_uri);
    } catch {
      refuse(400, 'invalid_request', 'redirect_uri is required');
    }
    if (redirect.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(redirect.hostname)) refuse(400, 'invalid_request', 'redirect_uri must be https');
    const configurations = configured(tenant, body.scope);
    if (!configurations.length) refuse(400, 'invalid_scope', 'Ask for one of the scopes in the issuer metadata');
    const uri = `urn:ietf:params:oauth:request_uri:${token(24)}`;
    pushed.set(uri, { tenant: tenant.id, client: who, redirect: body.redirect_uri, challenge: body.code_challenge, state: body.state, configurations, expires: now().getTime() + 300_000 });
    return json(201, { request_uri: uri, expires_in: 300 }, { 'dpop-nonce': dpopNonces[0] });
  }

  const requestFor = (tenant, uri) => {
    const found = live(pushed, uri);
    if (!found || found.tenant !== tenant.id) refuse(400, 'invalid_request', 'The request is unknown or has expired');
    return found;
  };

  async function proofing(request, tenant) {
    const needs = tenant.profile.proofing;
    if (!needs) refuse(404, 'not_found');
    const who = await client(request, tenant);
    const body = form(request);
    const asked = requestFor(tenant, body.request_uri);
    if (asked.client.key !== who.key) refuse(400, 'invalid_request', 'Another wallet made this request');
    const responseUri = `${tenant.issuer}/proofing`;
    if (!body.vp_token) {
      asked.proofNonce = token(18);
      return json(200, {
        presentation: {
          client_id: tenant.issuer,
          nonce: asked.proofNonce,
          response_uri: responseUri,
          purpose: `${tenant.profile.name} checks who you are before it issues.`,
          credentials: needs.credentials.map(({ tenant: from, ...rest }) => ({ ...rest, issuer: tenants[from].issuer })),
        },
      });
    }
    if (!asked.proofNonce) refuse(400, 'invalid_request', 'Ask what to present first');
    const nonce = asked.proofNonce;
    asked.proofNonce = undefined;
    try {
      const [previous, person] = needs.credentials;
      const card = await verifyPresentation(mdocFromString(body.vp_token[previous.id]), { roots: [tenants[previous.tenant].authority.root], transcript: await handover({ clientId: tenant.issuer, nonce, responseUri }), now: now() });
      if (card.docType !== previous.doctype) throw new Error('That is not the document that was asked for');
      const source = tenants[previous.tenant];
      if (card.status && source.revoked.has(card.status.idx)) throw new Error('The previous state has canceled that ID');
      const login = await verifySdJwt(body.vp_token[person.id], { roots: [tenants[person.tenant].authority.root], audience: tenant.issuer, nonce, requireBinding: true, now: now() });
      if (login.claims.vct !== person.vct) throw new Error('That is not the credential that was asked for');
      if (login.claims.status?.status_list && tenants[person.tenant].revoked.has(login.claims.status.status_list.idx)) throw new Error('That credential has been revoked');
      const id = card.namespaces[MDL_NS];
      const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
      if (!same(id.family_name, login.claims.family_name) || !same(id.given_name, login.claims.given_name) || id.birth_date !== login.claims.birthdate) throw new Error('The two credentials name different people');
      if (login.claims.address?.region !== 'UT') throw new Error('The verified address is not in Utah');
      asked.proofed = {
        record: { given_name: id.given_name, family_name: id.family_name, birth_date: id.birth_date, address: login.claims.address },
        previous: { tenant: previous.tenant, document_number: id.document_number, jurisdiction: id.issuing_jurisdiction },
      };
      return json(200, { proofed: true, checked: [`${source.profile.name} ID, signed by its issuer and shown from the phone it was issued to`, 'Login.gov verified person, shown from this wallet', 'Name and date of birth agree'] });
    } catch (error) {
      if (error instanceof Refused) throw error;
      refuse(400, 'proofing_failed', error.message);
    }
  }

  function page(tenant, asked, uri) {
    const config = tenant.profile.configurations[asked.configurations[0]];
    const person = asked.proofed?.record ?? recordOf(tenant);
    const blocked = tenant.profile.proofing && !asked.proofed;
    return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(tenant.profile.name)} stand-in</title>
<style>body{font:17px/1.45 system-ui,sans-serif;margin:0;background:#f3f5f8;color:#14233b}main{max-width:26rem;margin:0 auto;padding:1.5rem}h1{font-size:1.4rem;margin:.5rem 0}p{margin:.6rem 0}.note{background:#fff4d6;border-radius:.6rem;padding:.7rem .9rem;font-size:.92rem}button{font:inherit;font-weight:600;border:0;border-radius:.8rem;padding:.9rem 1rem;width:100%;margin-top:.7rem;background:#0a5fb4;color:#fff}button.quiet{background:#fff;color:#0a5fb4;border:2px solid #0a5fb4}</style>
<main><p class="note">This page is part of a design concept. It stands in for ${escape(tenant.profile.name)} and is not run by that agency. The person and the record are invented.</p>
<h1>${escape(config.display)}</h1>
${blocked ? '<p>Open this page from a wallet that has shown your previous ID and your Login.gov verified person.</p>' : `<p>${escape(asked.client.name ?? 'A wallet')} is asking to hold this for <strong>${escape(person.given_name)} ${escape(person.family_name)}</strong>.</p>
<form method="post" action="${escape(tenant.issuer)}/authorize/decision"><input type="hidden" name="request_uri" value="${escape(uri)}">
<button name="approve" value="yes">Continue as ${escape(person.given_name)} ${escape(person.family_name)}</button><button class="quiet" name="approve" value="no">Cancel</button></form>`}</main></html>`;
  }

  function authorize(request, tenant, query) {
    const uri = query.get('request_uri');
    const asked = requestFor(tenant, uri);
    if (query.get('client_id') !== asked.client.clientId) refuse(400, 'invalid_request', 'client_id does not match the pushed request');
    if ((request.headers.accept ?? '').includes('application/json')) {
      const config = tenant.profile.configurations[asked.configurations[0]];
      const person = asked.proofed?.record ?? recordOf(tenant);
      return json(200, { issuer: tenant.profile.name, organization: tenant.profile.organization, credential: config.display, wallet: asked.client.name, resident: `${person.given_name} ${person.family_name}`, needs_proofing: Boolean(tenant.profile.proofing) && !asked.proofed, decision_endpoint: `${tenant.issuer}/authorize/decision` });
    }
    return { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; form-action *" }, body: page(tenant, asked, uri) };
  }

  function decide(request, tenant) {
    const body = form(request);
    const asked = requestFor(tenant, body.request_uri);
    pushed.delete(body.request_uri);
    const back = new URL(asked.redirect);
    if (asked.state) back.searchParams.set('state', asked.state);
    back.searchParams.set('iss', tenant.issuer);
    if (body.approve !== 'yes') back.searchParams.set('error', 'access_denied');
    else if (tenant.profile.proofing && !asked.proofed) back.searchParams.set('error', 'interaction_required');
    else {
      const code = token(24);
      codes.set(code, { ...asked, record: asked.proofed?.record ?? recordOf(tenant), previous: asked.proofed?.previous, expires: now().getTime() + 60_000 });
      back.searchParams.set('code', code);
    }
    if ((request.headers.accept ?? '').includes('application/json')) return json(200, { redirect: back.href });
    return { status: 303, headers: { location: back.href, 'cache-control': 'no-store' }, body: '' };
  }

  async function tokenEndpoint(request, tenant) {
    const who = await client(request, tenant);
    const jkt = await dpop(request);
    const body = form(request);
    let grant;
    if (body.grant_type === 'authorization_code') {
      grant = live(codes, body.code);
      codes.delete(body.code);
      if (!grant || grant.tenant !== tenant.id) refuse(400, 'invalid_grant', 'The code is unknown, used or expired');
      if (grant.client.key !== who.key || grant.redirect !== body.redirect_uri) refuse(400, 'invalid_grant', 'The code was given to another wallet');
      if (b64u(await sha256(utf8(body.code_verifier ?? ''))) !== grant.challenge) refuse(400, 'invalid_grant', 'The code verifier does not match');
    } else if (body.grant_type === PRE_AUTHORIZED) {
      const found = live(preAuthorized, body['pre-authorized_code']);
      if (!found || found.tenant !== tenant.id) refuse(400, 'invalid_grant', 'The code is unknown, used or expired');
      if (found.txCode && !body.tx_code) refuse(400, 'invalid_request', 'A transaction code is required');
      if (!found.txCode && body.tx_code) refuse(400, 'invalid_request', 'No transaction code was expected');
      if (found.txCode && body.tx_code !== found.txCode) {
        found.tries = (found.tries ?? 0) + 1;
        if (found.tries >= 3) preAuthorized.delete(body['pre-authorized_code']);
        refuse(400, 'invalid_grant', 'The transaction code is wrong');
      }
      preAuthorized.delete(body['pre-authorized_code']);
      grant = { tenant: tenant.id, configurations: [found.configuration], record: recordOf(tenant, found.subject), client: who };
    } else refuse(400, 'unsupported_grant_type');
    const access = token(32);
    tokens.set(access, { tenant: tenant.id, jkt, configurations: grant.configurations, record: grant.record, previous: grant.previous, client: who, expires: now().getTime() + 300_000 });
    return json(200, { access_token: access, token_type: 'DPoP', expires_in: 300 }, { 'dpop-nonce': dpopNonces[0] });
  }

  function nonceEndpoint() {
    const value = token(18);
    nonces.set(value, { expires: now().getTime() + 300_000 });
    return json(200, { c_nonce: value }, { 'dpop-nonce': dpopNonces[0] });
  }

  async function keyProof(jwt, tenant, grant) {
    let read;
    let attested;
    try {
      const { header } = readJwt(jwt);
      if (header.typ !== 'openid4vci-proof+jwt' || !header.jwk || header.kid || header.x5c) throw new Error('The proof must be typed and carry one key');
      if (header.jwk.d) throw new Error('The proof carries a private key');
      read = await verifyJwt(jwt, header.jwk);
      if (read.payload.aud !== tenant.issuer) throw new Error('The proof was made for another issuer');
      if (read.payload.iss !== grant.client.clientId) throw new Error('The proof names another wallet');
      if (Math.abs(seconds() - read.payload.iat) > 300) throw new Error('The proof is not fresh');
      if (!header.key_attestation) throw new Error('A key attestation is required');
      const attestation = readJwt(header.key_attestation);
      if (attestation.header.typ !== 'key-attestation+jwt') throw new Error('Wrong key attestation type');
      const trust = await verifyChain((attestation.header.x5c ?? []).map(unb64), walletRoots, now());
      attested = (await verifyJwt(header.key_attestation, trust.jwk)).payload;
      if (!attested.exp || attested.exp < seconds()) throw new Error('The key attestation has expired');
      const mine = await thumbprint(header.jwk);
      const listed = await Promise.all((attested.attested_keys ?? []).map(thumbprint));
      if (!listed.includes(mine)) throw new Error('The key attestation does not cover this key');
      if (!(attested.key_storage ?? []).some((s) => acceptedStorage.includes(s))) throw new Error('This issuer does not accept how the key is stored');
    } catch (error) {
      refuse(400, 'invalid_proof', error.message);
    }
    const known = live(nonces, read.payload.nonce);
    if (!known || attested.nonce !== read.payload.nonce) refuse(400, 'invalid_nonce', 'Fetch a new nonce');
    nonces.delete(read.payload.nonce);
    return { jwk: read.header.jwk, storage: attested.key_storage };
  }

  async function credential(request, tenant) {
    const [scheme, access] = (request.headers.authorization ?? '').split(' ');
    const grant = scheme === 'DPoP' ? live(tokens, access) : undefined;
    if (!grant || grant.tenant !== tenant.id) refuse(401, 'invalid_token', 'The access token is missing, unknown or expired', { 'www-authenticate': 'DPoP error="invalid_token"', 'dpop-nonce': dpopNonces[0] });
    if ((await dpop(request, { accessToken: access })) !== grant.jkt) refuse(401, 'invalid_token', 'The access token belongs to another key', { 'www-authenticate': 'DPoP error="invalid_token"' });
    let body;
    try {
      body = JSON.parse(request.body ?? '');
    } catch {
      refuse(400, 'invalid_credential_request', 'The body is not JSON');
    }
    const id = body.credential_configuration_id;
    const config = tenant.profile.configurations[id];
    if (!config) refuse(400, 'unknown_credential_configuration');
    if (!grant.configurations.includes(id)) refuse(400, 'credential_request_denied', 'The access token does not cover that credential');
    const proofs = body.proofs?.jwt;
    if (!Array.isArray(proofs) || proofs.length !== 1) refuse(400, 'invalid_proof', 'Send one jwt proof');
    const holder = await keyProof(proofs[0], tenant, grant);
    tokens.delete(access);

    const at = now();
    const until = new Date(at.getTime() + config.days * 86_400_000);
    const idx = tenant.next++ % LIST_SIZE;
    const status = { idx, uri: `${tenant.issuer}/status/1` };
    const signer = { privateKey: tenant.authority.privateKey, chain: tenant.authority.chain };
    const built = config.build(grant.record, at);
    let out;
    if (config.format === MSO_MDOC) {
      out = mdocToString(await issueMdoc({ docType: config.doctype, namespaces: built.namespaces, deviceJwk: holder.jwk, signer, signed: at, until, status }));
      const number = built.namespaces[MDL_NS]?.document_number;
      if (number) tenant.documents.set(number, [...(tenant.documents.get(number) ?? []), idx]);
    } else {
      out = await issueSdJwt({ claims: { ...built.claims, iss: tenant.issuer, iat: seconds(), exp: Math.floor(until.getTime() / 1000), status: { status_list: status } }, selective: built.selective, holderJwk: holder.jwk, signer });
    }
    tenant.issuedCount++;
    let surrendered;
    if (grant.previous) {
      const source = tenants[grant.previous.tenant];
      const held = source.documents.get(grant.previous.document_number) ?? [];
      held.forEach((i) => source.revoked.add(i));
      surrendered = { issuer: source.issuer, document_number: grant.previous.document_number, canceled: held.length };
    }
    return json(200, { credentials: [{ credential: out }], ...(surrendered ? { previous_state: surrendered } : {}) }, { 'dpop-nonce': dpopNonces[0] });
  }

  async function statusList(tenant) {
    const jwt = await makeStatusList({ uri: `${tenant.issuer}/status/1`, revoked: tenant.revoked, size: LIST_SIZE, signer: { privateKey: tenant.authority.privateKey, chain: tenant.authority.chain }, now: now() });
    return { status: 200, headers: { 'content-type': 'application/statuslist+jwt', 'cache-control': 'max-age=60' }, body: jwt };
  }

  function admin(request, tenant) {
    if (!demo && (!adminToken || request.headers.authorization !== `Bearer ${adminToken}`)) refuse(401, 'invalid_token', 'The administrator token is required');
    const body = form(request);
    const held = tenant.documents.get(body.document_number) ?? [];
    held.forEach((i) => tenant.revoked.add(i));
    return json(200, { canceled: held.length });
  }

  const trust = () => ({
    issuers: Object.fromEntries(Object.values(tenants).map((t) => [t.issuer, { name: t.profile.name, organization: t.profile.organization, root: b64(t.authority.root) }])),
    client_id: CLIENT_ID, wallet_providers: walletRoots.map(b64),
  });

  async function route(request) {
    const url = new URL(request.url);
    if (!request.url.startsWith(`${base}/`)) refuse(404, 'not_found');
    const path = url.pathname.slice(new URL(base).pathname.replace(/\/$/, '').length);
    const parts = path.split('/').filter(Boolean);
    const { method } = request;
    if (parts[0] === '.well-known') {
      const tenant = tenants[parts[2]];
      if (method !== 'GET' || !tenant) refuse(404, 'not_found');
      if (parts[1] === 'openid-credential-issuer') return json(200, issuerMetadata(tenant), { 'cache-control': 'max-age=60' });
      if (parts[1] === 'oauth-authorization-server') return json(200, serverMetadata(tenant), { 'cache-control': 'max-age=60' });
      refuse(404, 'not_found');
    }
    if (path === '/trust' && method === 'GET') return json(200, trust());
    if (parts[0] === 'wallet-provider' && method === 'POST') {
      try {
        if (parts[1] === 'challenge') return json(200, walletProvider.challenge());
        if (parts[1] === 'wallet-attestation') return json(200, await walletProvider.attestWallet(form(request)));
        if (parts[1] === 'key-attestation') return json(200, await walletProvider.attestKeys(form(request)));
      } catch (error) {
        if (error instanceof Unattested) refuse(403, 'attestation_refused', error.message);
        refuse(400, 'invalid_request', error.message);
      }
      refuse(404, 'not_found');
    }
    const tenant = tenants[parts[0]];
    if (!tenant) refuse(404, 'not_found');
    const rest = parts.slice(1).join('/');
    if (method === 'GET' && rest === 'offers/new') {
      if (!demo && (!adminToken || request.headers.authorization !== `Bearer ${adminToken}`)) refuse(401, 'invalid_token', 'The administrator token is required');
      return newOffer(tenant, url.searchParams);
    }
    if (method === 'GET' && parts[1] === 'offers' && parts.length === 3) {
      const found = live(offers, parts[2]);
      if (!found) refuse(404, 'not_found', 'The offer is unknown or has expired');
      return json(200, found.offer);
    }
    if (method === 'POST' && rest === 'par') return par(request, tenant);
    if (method === 'POST' && rest === 'proofing') return proofing(request, tenant);
    if (method === 'GET' && rest === 'authorize') return authorize(request, tenant, url.searchParams);
    if (method === 'POST' && rest === 'authorize/decision') return decide(request, tenant);
    if (method === 'POST' && rest === 'token') return tokenEndpoint(request, tenant);
    if (method === 'POST' && rest === 'nonce') return nonceEndpoint();
    if (method === 'POST' && rest === 'credential') return credential(request, tenant);
    if (method === 'GET' && rest === 'status/1') return statusList(tenant);
    if (method === 'POST' && rest === 'admin/revoke') return admin(request, tenant);
    refuse(404, 'not_found');
  }

  return {
    origin: base,
    demo,
    clientId: CLIENT_ID,
    tenants: Object.fromEntries(Object.values(tenants).map((t) => [t.id, { issuer: t.issuer, name: t.profile.name, root: t.authority.root }])),
    walletRoots,
    trust,
    counts: () => Object.fromEntries(Object.values(tenants).map((t) => [t.id, { issued: t.issuedCount, revoked: t.revoked.size }])),
    rotateDpopNonce() {
      dpopNonces.unshift(token(12));
      dpopNonces.length = Math.min(dpopNonces.length, 2);
    },
    async handle(request) {
      try {
        return await route({ ...request, headers: Object.fromEntries(Object.entries(request.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v])) });
      } catch (error) {
        if (error instanceof Refused) return json(error.status, { error: error.error, ...(error.message && error.message !== error.error ? { error_description: error.message } : {}) }, error.headers);
        return json(500, { error: 'server_error' });
      }
    },
  };
}
