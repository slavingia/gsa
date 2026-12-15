import assert from 'node:assert/strict';
import { createPublicKey, verify as nodeVerify, X509Certificate } from 'node:crypto';
import { test } from 'node:test';

import { b64u, sha256, token, unb64, unb64u, utf8 } from './bytes.mjs';
import { decode } from './cbor.mjs';
import { createService } from './core.mjs';
import { makeKey, readJwt, signJwt, thumbprint } from './jose.mjs';
import { AAMVA_NS, MDL, MDL_NS, mdocFromString } from './mdoc.mjs';
import { DEMO_KEY_STORAGE, RESIDENT, VCT } from './profiles.mjs';
import { createProvider, makeAuthority } from './provider.mjs';
import { issueSdJwt, presentSdJwt, splitSdJwt, verifySdJwt } from './sdjwt.mjs';
import { start } from './server.mjs';
import { readStatus } from './status.mjs';
import { createWallet, DEMO_EVIDENCE, IssuanceError, trustFrom } from './wallet.mjs';
import { makeCertificate, verifyChain } from './x509.mjs';

const ORIGIN = 'https://issuer.example';
const REDIRECT = 'https://wallet.example/cb';
const PROVIDER = `${ORIGIN}/wallet-provider`;

async function local(options = {}) {
  const service = await createService({ origin: ORIGIN, ...options });
  const steps = [];
  const wallet = await createWallet({ transport: (r) => service.handle(r), provider: PROVIDER, redirectUri: REDIRECT, clientId: service.clientId, trust: trustFrom(service.trust()), onStep: (s) => steps.push(s), now: options.now });
  const offer = async (tenant, configuration, extra = '') => JSON.parse((await service.handle({ method: 'GET', url: `${ORIGIN}/${tenant}/offers/new?configuration=${configuration}${extra}`, headers: {} })).body);
  const receive = async (tenant, configuration, held = []) => {
    const read = await wallet.readOffer((await offer(tenant, configuration)).link);
    const session = await wallet.begin(read);
    if (read.proofing) await wallet.present(session, await wallet.askProofing(session), held);
    return wallet.finish(session, { redirect: await wallet.decide(session, true) });
  };
  return { service, wallet, steps, offer, receive };
}

async function byHand(service, tenant = 'ca') {
  const issuer = `${ORIGIN}/${tenant}`;
  const instance = await makeKey();
  const send = (method, path, { headers = {}, body, fields } = {}) =>
    service.handle({ method, url: path.startsWith('http') ? path : `${ORIGIN}${path}`, headers: { ...(fields ? { 'content-type': 'application/x-www-form-urlencoded' } : body ? { 'content-type': 'application/json' } : {}), ...headers }, body: fields ? new URLSearchParams(fields).toString() : body ? JSON.stringify(body) : undefined });
  const json = async (...args) => {
    const response = await send(...args);
    return { status: response.status, headers: response.headers, body: response.body ? JSON.parse(response.body) : {} };
  };
  const evidence = async () => ({ platform: 'demo', evidence: DEMO_EVIDENCE, challenge: (await json('POST', '/wallet-provider/challenge', { body: {} })).body.challenge });
  const attestation = (await json('POST', '/wallet-provider/wallet-attestation', { body: { ...(await evidence()), instance_key: instance.jwk } })).body.attestation;
  const now = () => Math.floor(Date.now() / 1000);
  const clientHeaders = async (change = {}) => ({
    'oauth-client-attestation': attestation,
    'oauth-client-attestation-pop': await signJwt({ typ: 'oauth-client-attestation-pop+jwt' }, { iss: service.clientId, aud: issuer, iat: now(), exp: now() + 60, jti: token(8), ...change }, instance.privateKey),
  });
  const verifier = token(48);
  const parFields = async (change = {}) => ({ response_type: 'code', client_id: service.clientId, redirect_uri: REDIRECT, scope: tenant === 'ca' ? 'ca_id_card' : tenant === 'login' ? 'verified_person' : 'ut_state_identity', state: 's', code_challenge: b64u(await sha256(utf8(verifier))), code_challenge_method: 'S256', ...change });
  const code = async () => {
    const pushed = await json('POST', `/${tenant}/par`, { fields: await parFields(), headers: await clientHeaders() });
    const decided = await json('POST', `/${tenant}/authorize/decision`, { body: { request_uri: pushed.body.request_uri, approve: 'yes' }, headers: { accept: 'application/json' } });
    return new URL(decided.body.redirect).searchParams.get('code');
  };
  const dpopKey = await makeKey();
  const dpop = async (method, url, { nonce, access, key = dpopKey, change = {} } = {}) =>
    signJwt({ typ: 'dpop+jwt', jwk: key.jwk }, { htm: method, htu: url, iat: now(), jti: token(8), ...(nonce ? { nonce } : {}), ...(access ? { ath: b64u(await sha256(utf8(access))) } : {}), ...change }, key.privateKey);
  const dpopNonce = async () => (await json('POST', `/${tenant}/nonce`)).headers['dpop-nonce'];
  const accessToken = async () => {
    const granted = await json('POST', `/${tenant}/token`, { fields: { grant_type: 'authorization_code', code: await code(), code_verifier: verifier, redirect_uri: REDIRECT }, headers: { ...(await clientHeaders()), dpop: await dpop('POST', `${issuer}/token`, { nonce: await dpopNonce() }) } });
    assert.equal(granted.status, 200, JSON.stringify(granted.body));
    return granted.body.access_token;
  };
  const cNonce = async () => (await json('POST', `/${tenant}/nonce`)).body.c_nonce;
  const keyAttestation = async (keys, nonce) => {
    const request = await signJwt({ typ: 'key-attestation-request+jwt' }, { nonce, keys: await Promise.all(keys.map(thumbprint)), iat: now() }, instance.privateKey);
    return json('POST', '/wallet-provider/key-attestation', { body: { ...(await evidence()), keys, nonce, wallet_attestation: attestation, proof: request } });
  };
  const proof = async (key, nonce, { attestationJwt, change = {}, header = {} } = {}) =>
    signJwt({ typ: 'openid4vci-proof+jwt', jwk: key.jwk, ...(attestationJwt === null ? {} : { key_attestation: attestationJwt ?? (await keyAttestation([key.jwk], nonce)).body.attestation }), ...header }, { iss: service.clientId, aud: issuer, iat: now(), nonce, ...change }, key.privateKey);
  const ask = async (access, jwt, { configuration = tenant === 'ca' ? 'id_card' : 'verified_person', key = dpopKey } = {}) =>
    json('POST', `/${tenant}/credential`, { body: { credential_configuration_id: configuration, proofs: { jwt: [jwt] } }, headers: { authorization: `DPoP ${access}`, dpop: await dpop('POST', `${issuer}/credential`, { nonce: await dpopNonce(), access, key }) } });
  return { issuer, instance, attestation, send, json, clientHeaders, parFields, code, verifier, dpop, dpopNonce, dpopKey, accessToken, cNonce, keyAttestation, proof, ask };
}

test('the metadata is where OpenID4VCI says it is and describes an ID card and a license apart', async () => {
  const { service } = await local();
  const response = await service.handle({ method: 'GET', url: `${ORIGIN}/.well-known/openid-credential-issuer/ca`, headers: {} });
  const metadata = JSON.parse(response.body);
  assert.equal(response.status, 200);
  assert.equal(metadata.credential_issuer, `${ORIGIN}/ca`);
  assert.equal(metadata.nonce_endpoint, `${ORIGIN}/ca/nonce`);
  assert.deepEqual(Object.keys(metadata.credential_configurations_supported), ['id_card', 'driver_license']);
  const card = metadata.credential_configurations_supported.id_card;
  assert.equal(card.format, 'mso_mdoc');
  assert.equal(card.doctype, MDL);
  assert.equal(card.scope, 'ca_id_card');
  assert.deepEqual(card.cryptographic_binding_methods_supported, ['cose_key']);
  assert.ok(card.proof_types_supported.jwt.key_attestations_required.key_storage.includes('iso_18045_moderate'));
  const server = JSON.parse((await service.handle({ method: 'GET', url: `${ORIGIN}/.well-known/oauth-authorization-server/ca`, headers: {} })).body);
  assert.equal(server.issuer, `${ORIGIN}/ca`);
  assert.equal(server.require_pushed_authorization_requests, true);
  assert.deepEqual(server.code_challenge_methods_supported, ['S256']);
  assert.deepEqual(server.grant_types_supported, ['authorization_code']);
  assert.equal(server['pre-authorized_grant_anonymous_access_supported'], false);
});

test('an ID card arrives over the authorization code flow, bound to the wallet’s key, with no driving privileges', async () => {
  const { service, wallet, steps, receive } = await local();
  const card = await receive('ca', 'id_card');
  assert.deepEqual(steps, ['offer', 'metadata', 'par', 'attest', 'token', 'nonce', 'key', 'credential', 'verify']);
  assert.equal(card.format, 'mso_mdoc');
  assert.equal(card.type, MDL);
  assert.equal(card.claims[MDL_NS].given_name, 'Riley');
  assert.equal(card.claims[MDL_NS].birth_date, '1994-04-12');
  assert.deepEqual(card.claims[MDL_NS].driving_privileges, []);
  assert.deepEqual(card.claims[AAMVA_NS].domestic_driving_privileges, []);
  assert.equal(card.claims[AAMVA_NS].DHS_compliance, 'F');
  assert.equal(card.claims[MDL_NS].issuing_authority, 'Stand-in for California DMV');
  assert.equal(await thumbprint(card.holderJwk), await thumbprint(card.key.jwk));
  assert.equal(await wallet.status(card), 'valid');

  const issuerSigned = decode(mdocFromString(card.raw));
  const [protectedBytes, unprotected, payload, signature] = issuerSigned.get('issuerAuth');
  const leaf = new X509Certificate(Buffer.from(unprotected.get(33)));
  const root = new X509Certificate(Buffer.from(service.tenants.ca.root));
  assert.ok(leaf.verify(root.publicKey));
  assert.ok(root.ca);
  assert.match(leaf.subject, /Demo key that no real verifier trusts/);
  const { encode } = await import('./cbor.mjs');
  assert.ok(nodeVerify('sha256', encode(['Signature1', protectedBytes, new Uint8Array(0), payload]), { key: leaf.publicKey, dsaEncoding: 'ieee-p1363' }, signature));
});

test('a driver’s license is the same document type with privileges filled in', async () => {
  const { receive } = await local();
  const license = await receive('ca', 'driver_license');
  assert.equal(license.type, MDL);
  assert.equal(license.claims[MDL_NS].driving_privileges.length, 1);
  assert.equal(license.claims[AAMVA_NS].domestic_driving_privileges.length, 1);
});

test('Login.gov issues its own credential as an SD-JWT, also with a pre-authorized code and a transaction code', async () => {
  const { service, wallet, offer, receive } = await local();
  const person = await receive('login', 'verified_person');
  assert.equal(person.format, 'dc+sd-jwt');
  assert.equal(person.type, VCT.person);
  assert.equal(person.claims.address.region, 'UT');
  const { jwt } = splitSdJwt(person.raw);
  const { header, payload, input, signature } = readJwt(jwt);
  assert.equal(header.typ, 'dc+sd-jwt');
  assert.equal(payload.iss, `${ORIGIN}/login`);
  assert.equal(payload.given_name, undefined);
  assert.equal(payload._sd.length, 5);
  assert.ok(payload.status.status_list.uri.endsWith('/login/status/1'));
  const leaf = new X509Certificate(Buffer.from(unb64(header.x5c[0])));
  assert.ok(leaf.verify(new X509Certificate(Buffer.from(service.tenants.login.root)).publicKey));
  assert.ok(nodeVerify('sha256', input, { key: leaf.publicKey, dsaEncoding: 'ieee-p1363' }, signature));
  assert.deepEqual(payload.cnf.jwk, person.key.jwk);

  const made = await offer('login', 'verified_person', '&grant=pre-authorized&tx=1');
  assert.match(made.tx_code, /^\d{6}$/);
  const read = await wallet.readOffer(made.link);
  assert.equal(read.grant, 'pre-authorized');
  assert.equal(read.txCode.length, 6);
  await assert.rejects(wallet.finish({ read }, { txCode: made.tx_code === '000000' ? '000001' : '000000' }), /transaction code is wrong/);
  await assert.rejects(wallet.finish({ read }, {}), /transaction code is required/);
  const again = await wallet.finish({ read }, { txCode: made.tx_code });
  assert.equal(again.claims.family_name, 'Okafor');
  await assert.rejects(wallet.finish({ read }, { txCode: made.tx_code }), /unknown, used or expired/);

  const refused = await service.handle({ method: 'GET', url: `${ORIGIN}/ca/offers/new?configuration=id_card&grant=pre-authorized`, headers: {} });
  assert.equal(refused.status, 400);
});

test('moving state: Utah issues after the wallet shows the California ID and the verified person, and California’s is canceled', async () => {
  const { service, wallet, receive } = await local();
  const card = await receive('ca', 'id_card');
  const person = await receive('login', 'verified_person');
  await assert.rejects(receive('ut', 'state_identity', [person]), (e) => e instanceof IssuanceError && e.code === 'missing_credential');
  const utah = await receive('ut', 'state_identity', [card, person]);
  assert.equal(utah.type, VCT.sedi);
  assert.equal(utah.claims.given_name, 'Riley');
  assert.equal(utah.claims.address.locality, 'Lehi');
  assert.equal(utah.claims.age_over_21, true);
  assert.deepEqual(utah.previous, { issuer: `${ORIGIN}/ca`, document_number: 'I7284519', canceled: 1 });
  assert.equal(await wallet.status(card), 'revoked');
  assert.equal(await wallet.status(utah), 'valid');
  assert.equal(await wallet.status(person), 'valid');
  await assert.rejects(receive('ut', 'state_identity', [card, person]), /canceled that ID/);
  assert.deepEqual(service.counts(), { login: { issued: 1, revoked: 0 }, ca: { issued: 1, revoked: 1 }, ut: { issued: 1, revoked: 0 } });
});

test('Utah refuses when it has not seen the two credentials, or when they name different people', async () => {
  const { service, wallet, offer, receive } = await local();
  const session = await wallet.begin(await wallet.readOffer((await offer('ut', 'state_identity')).link));
  assert.equal((await wallet.page(session)).needs_proofing, true);
  await assert.rejects(async () => wallet.finish(session, { redirect: await wallet.decide(session, true) }), /could not finish/);

  const differ = await local({ records: { riley: RESIDENT, 'login:riley': { ...RESIDENT, family_name: 'Okonkwo' } } });
  const theirs = [await differ.receive('ca', 'id_card'), await differ.receive('login', 'verified_person')];
  await assert.rejects(differ.receive('ut', 'state_identity', theirs), /name different people/);

  const card = await receive('ca', 'id_card');
  const person = await receive('login', 'verified_person');
  const again = await wallet.begin(await wallet.readOffer((await offer('ut', 'state_identity')).link));
  const request = await wallet.askProofing(again);
  assert.equal(request.client_id, `${ORIGIN}/ut`);
  assert.deepEqual(request.credentials.map((c) => c.id), ['previous_state', 'verified_person']);
  const stale = { ...request, nonce: 'another-nonce' };
  await assert.rejects(wallet.present(again, stale, [card, person]), /does not verify|different request/);
  await assert.rejects(wallet.present(again, request, [card, person]), /Ask what to present first/);
  assert.equal(service.counts().ut.issued, 0);
});

test('a wallet with no attestation, a stranger’s attestation or a replayed proof is refused', async () => {
  const { service } = await local();
  const hand = await byHand(service);
  const fields = await hand.parFields();
  assert.equal((await hand.json('POST', '/ca/par', { fields })).body.error, 'invalid_client');

  const stranger = await createProvider();
  const strangerKey = await makeKey();
  const challenge = stranger.challenge().challenge;
  const forged = (await stranger.attestWallet({ platform: 'demo', evidence: DEMO_EVIDENCE, challenge, instance_key: strangerKey.jwk })).attestation;
  const now = Math.floor(Date.now() / 1000);
  const pop = await signJwt({ typ: 'oauth-client-attestation-pop+jwt' }, { iss: service.clientId, aud: hand.issuer, iat: now, exp: now + 60, jti: 'a' }, strangerKey.privateKey);
  const refused = await hand.json('POST', '/ca/par', { fields, headers: { 'oauth-client-attestation': forged, 'oauth-client-attestation-pop': pop } });
  assert.equal(refused.status, 401);
  assert.match(refused.body.error_description, /trusted root/);

  const headers = await hand.clientHeaders();
  assert.equal((await hand.json('POST', '/ca/par', { fields, headers })).status, 201);
  assert.match((await hand.json('POST', '/ca/par', { fields, headers })).body.error_description, /used before/);
  assert.match((await hand.json('POST', '/ca/par', { fields, headers: await hand.clientHeaders({ aud: `${ORIGIN}/ut` }) })).body.error_description, /another issuer/);
  assert.equal((await hand.json('POST', '/ca/par', { fields: await hand.parFields({ code_challenge_method: 'plain' }), headers: await hand.clientHeaders() })).body.error, 'invalid_request');
  assert.equal((await hand.json('POST', '/ca/par', { fields: await hand.parFields({ scope: 'everything' }), headers: await hand.clientHeaders() })).body.error, 'invalid_scope');
  assert.equal((await hand.json('POST', '/ca/par', { fields: await hand.parFields({ client_id: 'someone-else' }), headers: await hand.clientHeaders() })).body.error, 'invalid_request');
  assert.equal((await hand.json('GET', '/ca/authorize?client_id=x&request_uri=urn:ietf:params:oauth:request_uri:nope')).status, 400);
});

test('the token endpoint wants PKCE, a one-time code, the same wallet and a DPoP proof with the server’s nonce', async () => {
  const { service } = await local();
  const hand = await byHand(service);
  const url = `${hand.issuer}/token`;
  const fields = async (change = {}) => ({ grant_type: 'authorization_code', code: await hand.code(), code_verifier: hand.verifier, redirect_uri: REDIRECT, ...change });

  const none = await hand.json('POST', '/ca/token', { fields: await fields(), headers: await hand.clientHeaders() });
  assert.equal(none.body.error, 'invalid_dpop_proof');
  const first = await hand.json('POST', '/ca/token', { fields: await fields(), headers: { ...(await hand.clientHeaders()), dpop: await hand.dpop('POST', url) } });
  assert.equal(first.body.error, 'use_dpop_nonce');
  const nonce = first.headers['dpop-nonce'];
  assert.ok(nonce);

  const send = async (f, d = {}) => hand.json('POST', '/ca/token', { fields: f, headers: { ...(await hand.clientHeaders()), dpop: await hand.dpop('POST', url, { nonce, ...d }) } });
  assert.match((await send(await fields({ code_verifier: token(48) }))).body.error_description, /verifier/);
  assert.match((await send(await fields({ redirect_uri: 'https://elsewhere.example/cb' }))).body.error_description, /another wallet/);
  assert.equal((await hand.json('POST', '/ca/token', { fields: await fields(), headers: { ...(await hand.clientHeaders()), dpop: await hand.dpop('GET', url, { nonce }) } })).body.error, 'invalid_dpop_proof');

  const good = await fields();
  const granted = await send(good);
  assert.equal(granted.status, 200);
  assert.equal(granted.body.token_type, 'DPoP');
  assert.equal((await send(good)).body.error, 'invalid_grant');
  assert.equal((await send({ grant_type: 'password' })).body.error, 'unsupported_grant_type');
});

test('the credential endpoint checks the token’s key, the nonce, the audience and the key attestation', async () => {
  const { service } = await local();
  const hand = await byHand(service);
  const key = await makeKey();

  const access = await hand.accessToken();
  assert.equal((await hand.json('POST', '/ca/credential', { body: {}, headers: { authorization: `Bearer ${access}` } })).status, 401);
  assert.equal((await hand.ask(access, await hand.proof(key, await hand.cNonce()), { key: await makeKey() })).status, 401);
  assert.equal((await hand.ask(access, await hand.proof(key, await hand.cNonce()), { configuration: 'passport' })).body.error, 'unknown_credential_configuration');
  assert.equal((await hand.ask(access, await hand.proof(key, await hand.cNonce()), { configuration: 'driver_license' })).body.error, 'credential_request_denied');
  assert.match((await hand.ask(access, await hand.proof(key, await hand.cNonce(), { change: { aud: `${ORIGIN}/ut` } }))).body.error_description, /another issuer/);
  assert.match((await hand.ask(access, await hand.proof(key, await hand.cNonce(), { attestationJwt: null }))).body.error_description, /key attestation is required/);
  const nonce = await hand.cNonce();
  const forOther = (await hand.keyAttestation([(await makeKey()).jwk], nonce)).body.attestation;
  assert.match((await hand.ask(access, await hand.proof(key, nonce, { attestationJwt: forOther }))).body.error_description, /does not cover this key/);
  const mismatched = (await hand.keyAttestation([key.jwk], await hand.cNonce())).body.attestation;
  assert.equal((await hand.ask(access, await hand.proof(key, await hand.cNonce(), { attestationJwt: mismatched }))).body.error, 'invalid_nonce');
  assert.equal((await hand.ask(access, await hand.proof(key, 'made-up', { attestationJwt: (await hand.keyAttestation([key.jwk], 'made-up')).body.attestation }))).body.error, 'invalid_nonce');

  const last = await hand.cNonce();
  const proof = await hand.proof(key, last);
  const issued = await hand.ask(access, proof);
  assert.equal(issued.status, 200);
  assert.equal(issued.body.credentials.length, 1);
  assert.equal((await hand.ask(access, proof)).status, 401);
});

test('a strict issuer refuses a browser wallet, and the wallet provider refuses evidence it cannot check', async () => {
  const strict = await createService({ origin: ORIGIN, demo: false, adminToken: 'secret' });
  assert.equal((await strict.handle({ method: 'GET', url: `${ORIGIN}/ca/offers/new`, headers: {} })).status, 401);
  assert.equal((await strict.handle({ method: 'POST', url: `${ORIGIN}/ca/admin/revoke`, headers: { 'content-type': 'application/json' }, body: '{}' })).status, 401);
  const storage = JSON.parse((await strict.handle({ method: 'GET', url: `${ORIGIN}/.well-known/openid-credential-issuer/ca`, headers: {} })).body).credential_configurations_supported.id_card.proof_types_supported.jwt.key_attestations_required.key_storage;
  assert.ok(!storage.includes(DEMO_KEY_STORAGE));
  const hand = await byHand(strict);
  const refused = await hand.json('POST', '/ca/par', { fields: await hand.parFields(), headers: await hand.clientHeaders() });
  assert.equal(refused.status, 401);
  assert.match(refused.body.error_description, /did not verify this app/);

  const { service } = await local();
  const send = (body) => service.handle({ method: 'POST', url: `${PROVIDER}/wallet-attestation`, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const key = await makeKey();
  const challenge = async () => JSON.parse((await service.handle({ method: 'POST', url: `${PROVIDER}/challenge`, headers: {} })).body).challenge;
  assert.equal((await send({ platform: 'ios-app-attest', evidence: {}, challenge: await challenge(), instance_key: key.jwk })).status, 403);
  assert.equal((await send({ platform: 'demo', evidence: {}, challenge: await challenge(), instance_key: key.jwk })).status, 403);
  assert.equal((await send({ platform: 'demo', evidence: DEMO_EVIDENCE, challenge: 'made-up', instance_key: key.jwk })).status, 403);
  const used = await challenge();
  assert.equal((await send({ platform: 'demo', evidence: DEMO_EVIDENCE, challenge: used, instance_key: key.jwk })).status, 200);
  assert.equal((await send({ platform: 'demo', evidence: DEMO_EVIDENCE, challenge: used, instance_key: key.jwk })).status, 403);
});

test('the wallet refuses an issuer it does not know and a credential signed by a key it does not trust', async () => {
  const { service, offer } = await local();
  const elsewhere = await createService({ origin: ORIGIN });
  const made = await offer('ca', 'id_card');
  const blind = await createWallet({ transport: (r) => service.handle(r), provider: PROVIDER, redirectUri: REDIRECT, clientId: service.clientId, trust: {} });
  await assert.rejects(blind.readOffer(made.link), (e) => e.code === 'untrusted_issuer');
  const misled = await createWallet({ transport: (r) => service.handle(r), provider: PROVIDER, redirectUri: REDIRECT, clientId: service.clientId, trust: trustFrom(elsewhere.trust()) });
  const session = await misled.begin(await misled.readOffer(made.link));
  await assert.rejects(async () => misled.finish(session, { redirect: await misled.decide(session, true) }), (e) => e.code === 'untrusted_credential');
  await assert.rejects(blind.readOffer('https://example.com/?nothing=here'), /not a credential offer/);
});

test('a status list is signed, names its own address, and an administrator can cancel a card', async () => {
  const { service, wallet, receive } = await local();
  const card = await receive('ca', 'id_card');
  const list = await service.handle({ method: 'GET', url: card.status.uri, headers: {} });
  assert.equal(list.headers['content-type'], 'application/statuslist+jwt');
  assert.equal(readJwt(list.body).header.typ, 'statuslist+jwt');
  await assert.rejects(readStatus(list.body, { uri: `${ORIGIN}/ut/status/1`, idx: card.status.idx, roots: [service.tenants.ca.root] }), /another address/);
  await assert.rejects(readStatus(list.body, { uri: card.status.uri, idx: card.status.idx, roots: [service.tenants.ut.root] }), /trusted root/);
  const canceled = JSON.parse((await service.handle({ method: 'POST', url: `${ORIGIN}/ca/admin/revoke`, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ document_number: 'I7284519' }) })).body);
  assert.deepEqual(canceled, { canceled: 1 });
  assert.equal(await wallet.status(card), 'revoked');
});

test('an SD-JWT shows only what was chosen and is tied to one verifier and one request', async () => {
  const authority = await makeAuthority({ organization: 'Test', root: 'Test root', leaf: 'Test signer' });
  const holder = await makeKey();
  const sdjwt = await issueSdJwt({ claims: { iss: 'https://i.example', vct: 'v' }, selective: { given_name: 'Riley', birthdate: '1994-04-12', age_over_21: true }, holderJwk: holder.jwk, signer: authority });
  const shown = await presentSdJwt(sdjwt, ['age_over_21'], { audience: 'https://v.example', nonce: 'n1', privateKey: holder.privateKey });
  const read = await verifySdJwt(shown, { roots: [authority.root], audience: 'https://v.example', nonce: 'n1', requireBinding: true });
  assert.equal(read.claims.age_over_21, true);
  assert.equal(read.claims.birthdate, undefined);
  assert.equal(read.hidden, 2);
  assert.ok(!shown.includes(b64u(utf8('1994-04-12'))));
  await assert.rejects(verifySdJwt(shown, { roots: [authority.root], audience: 'https://other.example', nonce: 'n1' }), /someone else/);
  await assert.rejects(verifySdJwt(shown, { roots: [authority.root], audience: 'https://v.example', nonce: 'n2' }), /different request/);
  await assert.rejects(verifySdJwt(sdjwt, { roots: [authority.root], requireBinding: true }), /not bound/);
  const thief = await makeKey();
  await assert.rejects(async () => verifySdJwt(await presentSdJwt(sdjwt, [], { audience: 'a', nonce: 'n', privateKey: thief.privateKey }), { roots: [authority.root] }), /does not verify/);
  const parts = sdjwt.split('~');
  const [, name] = JSON.parse(Buffer.from(unb64u(parts[1])).toString());
  assert.ok(['given_name', 'birthdate', 'age_over_21'].includes(name));
  await assert.rejects(verifySdJwt(`${parts[0]}~${b64u(utf8(JSON.stringify(['salt', 'given_name', 'Someone'])))}~`, { roots: [authority.root] }), /does not belong/);
});

test('a certificate chain must lead to a trusted root, stay inside its dates and leave the root out', async () => {
  const authority = await makeAuthority({ organization: 'Test', root: 'Test root', leaf: 'Test signer' });
  const other = await makeAuthority({ organization: 'Test', root: 'Test root', leaf: 'Test signer' });
  assert.equal((await verifyChain(authority.chain, [authority.root])).subject.cn, 'Test signer');
  await assert.rejects(verifyChain(authority.chain, [other.root]), /trusted root/);
  await assert.rejects(verifyChain([...authority.chain, authority.root], [authority.root]), /must not be sent/);
  await assert.rejects(verifyChain(authority.chain, [authority.root], new Date(Date.now() + 400 * 86_400_000)), /outside its dates/);
  const key = await makeKey();
  const leafSigned = await makeCertificate({ serial: Uint8Array.of(9), subject: { o: 'Test', cn: 'Below a leaf' }, issuer: { o: 'Test', cn: 'Test signer' }, publicKey: key.publicKey, signer: authority.privateKey, from: new Date(Date.now() - 1000), to: new Date(Date.now() + 86_400_000) });
  await assert.rejects(verifyChain([leafSigned, ...authority.chain], [authority.root]), /does not verify|may not sign others/);
  assert.equal(createPublicKey({ key: Buffer.from(new X509Certificate(Buffer.from(authority.root)).publicKey.export({ type: 'spki', format: 'der' })), type: 'spki', format: 'der' }).asymmetricKeyType, 'ec');
});

test('over HTTP: a wallet fetches the offer, a person approves on the issuer’s page, and the credential arrives', async () => {
  const running = await start({ port: 0, quiet: true });
  try {
    const transport = async (request) => {
      const response = await fetch(request.url, { method: request.method, headers: request.headers, body: request.body, redirect: 'manual' });
      return { status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() };
    };
    const trust = trustFrom(await (await fetch(`${running.origin}/trust`)).json());
    const wallet = await createWallet({ transport, provider: `${running.origin}/wallet-provider`, redirectUri: 'http://127.0.0.1:4391/issued.html', clientId: running.service.clientId, trust });
    const made = await (await fetch(`${running.origin}/ca/offers/new?configuration=id_card`)).json();
    const session = await wallet.begin(await wallet.readOffer(made.link));

    const page = await fetch(session.authorizeUrl);
    const html = await page.text();
    assert.equal(page.status, 200);
    assert.match(page.headers.get('content-type'), /text\/html/);
    assert.match(html, /stands in for California DMV and is not run by that agency/);
    assert.match(html, /Continue as Riley Okafor/);
    const action = html.match(/action="([^"]+)"/)[1];
    const decided = await fetch(action, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ request_uri: session.requestUri, approve: 'yes' }), redirect: 'manual' });
    assert.equal(decided.status, 303);
    const card = await wallet.finish(session, { redirect: decided.headers.get('location') });
    assert.equal(card.claims[MDL_NS].family_name, 'Okafor');
    assert.equal(await wallet.status(card), 'valid');

    const preflight = await fetch(`${running.origin}/ca/token`, { method: 'OPTIONS', headers: { origin: 'https://wallet.example', 'access-control-request-method': 'POST' } });
    assert.equal(preflight.status, 204);
    assert.match(preflight.headers.get('access-control-allow-headers'), /oauth-client-attestation-pop/);
    const denied = await wallet.begin(await wallet.readOffer((await (await fetch(`${running.origin}/ca/offers/new`)).json()).link));
    const no = await fetch(action, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ request_uri: denied.requestUri, approve: 'no' }), redirect: 'manual' });
    await assert.rejects(wallet.finish(denied, { redirect: no.headers.get('location') }), /did not approve/);
  } finally {
    await running.close();
  }
});

test('the app’s copy of this code is the same code', async () => {
  const { drifted } = await import('./sync.mjs');
  assert.deepEqual(drifted(), [], 'Run node issuer/sync.mjs');
});
