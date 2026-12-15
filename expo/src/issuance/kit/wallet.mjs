import { b64u, sha256, token, unb64, utf8 } from './bytes.mjs';
import { makeKey, signJwt, thumbprint } from './jose.mjs';
import { handover, MDL_NS, MSO_MDOC, mdocFromString, mdocToString, presentMdoc, verifyMdoc } from './mdoc.mjs';
import { presentSdJwt, SD_JWT, verifySdJwt } from './sdjwt.mjs';
import { readStatus } from './status.mjs';

const PRE_AUTHORIZED = 'urn:ietf:params:oauth:grant-type:pre-authorized_code';
export const DEMO_EVIDENCE = { statement: 'This is a browser. No operating system vouches for this app or its keys.' };

export class IssuanceError extends Error {
  constructor(step, message, code) {
    super(message);
    this.step = step;
    this.code = code;
  }
}

const wellKnown = (issuer, name) => {
  const url = new URL(issuer);
  return `${url.origin}/.well-known/${name}${url.pathname === '/' ? '' : url.pathname}`;
};

export async function createWallet({ transport, provider, redirectUri, clientId, trust = {}, now = () => new Date(), platform = 'demo', evidence = DEMO_EVIDENCE, onStep = () => {} }) {
  const instance = await makeKey();
  const seconds = () => Math.floor(now().getTime() / 1000);
  let attestation;

  async function call(step, request) {
    let response;
    try {
      response = await transport({ method: 'GET', headers: {}, ...request });
    } catch {
      throw new IssuanceError(step, 'The issuer is not answering', 'unreachable');
    }
    return response;
  }

  async function sendJson(step, request) {
    const response = await call(step, request);
    let body = {};
    try {
      body = response.body ? JSON.parse(response.body) : {};
    } catch {}
    if (response.status >= 400) throw new IssuanceError(step, body.error_description ?? body.error ?? `The issuer answered ${response.status}`, body.error);
    return { body, headers: response.headers ?? {} };
  }

  const post = (step, url, body, headers = {}) => sendJson(step, { method: 'POST', url, headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  const postForm = (step, url, fields, headers = {}) => sendJson(step, { method: 'POST', url, headers: { 'content-type': 'application/x-www-form-urlencoded', ...headers }, body: new URLSearchParams(fields).toString() });

  async function evidenceFor(step) {
    const { body } = await post(step, `${provider}/challenge`, {});
    return { platform, evidence, challenge: body.challenge };
  }

  async function attest() {
    if (attestation && attestation.expires > seconds() + 60) return attestation.jwt;
    onStep('attest');
    const { body } = await post('attest', `${provider}/wallet-attestation`, { ...(await evidenceFor('attest')), instance_key: instance.jwk });
    attestation = { jwt: body.attestation, expires: seconds() + 3000 };
    return attestation.jwt;
  }

  async function clientHeaders(audience) {
    const jwt = await attest();
    const iat = seconds();
    const pop = await signJwt({ typ: 'oauth-client-attestation-pop+jwt' }, { iss: clientId, aud: audience, iat, exp: iat + 120, jti: token(16) }, instance.privateKey);
    return { 'oauth-client-attestation': jwt, 'oauth-client-attestation-pop': pop };
  }

  async function dpopProof(key, method, url, nonce, accessToken) {
    const payload = { htm: method, htu: url.split('?')[0], iat: seconds(), jti: token(16), ...(nonce ? { nonce } : {}), ...(accessToken ? { ath: b64u(await sha256(utf8(accessToken))) } : {}) };
    return signJwt({ typ: 'dpop+jwt', jwk: key.jwk }, payload, key.privateKey);
  }

  async function readOffer(input) {
    onStep('offer');
    let offer = input;
    if (typeof input === 'string') {
      const query = new URLSearchParams(input.slice(input.indexOf('?') + 1));
      if (query.has('credential_offer')) offer = JSON.parse(query.get('credential_offer'));
      else if (query.has('credential_offer_uri')) offer = (await sendJson('offer', { url: query.get('credential_offer_uri') })).body;
      else throw new IssuanceError('offer', 'That is not a credential offer');
    }
    const issuer = offer?.credential_issuer;
    if (typeof issuer !== 'string' || !Array.isArray(offer.credential_configuration_ids) || !offer.credential_configuration_ids.length) throw new IssuanceError('offer', 'The offer is incomplete');
    if (!trust[issuer]) throw new IssuanceError('offer', 'This wallet does not know that issuer', 'untrusted_issuer');
    onStep('metadata');
    const metadata = (await sendJson('metadata', { url: wellKnown(issuer, 'openid-credential-issuer') })).body;
    if (metadata.credential_issuer !== issuer) throw new IssuanceError('metadata', 'The issuer’s metadata names someone else');
    const authority = metadata.authorization_servers?.[0] ?? issuer;
    const server = (await sendJson('metadata', { url: wellKnown(authority, 'oauth-authorization-server') })).body;
    if (server.issuer !== authority) throw new IssuanceError('metadata', 'The authorization server’s metadata names someone else');
    const configurationId = offer.credential_configuration_ids[0];
    const configuration = metadata.credential_configurations_supported?.[configurationId];
    if (!configuration) throw new IssuanceError('metadata', 'The issuer does not describe the credential it offered');
    if (![SD_JWT, MSO_MDOC].includes(configuration.format)) throw new IssuanceError('metadata', 'This wallet cannot hold that kind of credential');
    return {
      offer,
      issuer,
      metadata,
      server,
      configurationId,
      configuration,
      name: configuration.credential_metadata?.display?.[0]?.name ?? configurationId,
      issuerName: trust[issuer].name ?? metadata.display?.[0]?.name ?? issuer,
      claims: (configuration.credential_metadata?.claims ?? []).map((c) => c.display?.[0]?.name).filter(Boolean),
      grant: offer.grants?.[PRE_AUTHORIZED] ? 'pre-authorized' : 'authorization_code',
      txCode: offer.grants?.[PRE_AUTHORIZED]?.tx_code,
      proofing: Boolean(server.proofing_endpoint),
    };
  }

  async function begin(read) {
    onStep('par');
    const verifier = token(48);
    const state = token(16);
    const fields = {
      response_type: 'code',
      client_id: clientId,
      redirect_uri: redirectUri,
      scope: read.configuration.scope,
      state,
      code_challenge: b64u(await sha256(utf8(verifier))),
      code_challenge_method: 'S256',
      ...(read.offer.grants?.authorization_code?.issuer_state ? { issuer_state: read.offer.grants.authorization_code.issuer_state } : {}),
    };
    const { body, headers } = await postForm('par', read.server.pushed_authorization_request_endpoint, fields, await clientHeaders(read.server.issuer));
    const authorizeUrl = `${read.server.authorization_endpoint}?${new URLSearchParams({ client_id: clientId, request_uri: body.request_uri })}`;
    return { read, verifier, state, requestUri: body.request_uri, authorizeUrl, dpopNonce: headers['dpop-nonce'] };
  }

  async function askProofing(session) {
    onStep('proofing');
    const { body } = await post('proofing', session.read.server.proofing_endpoint, { request_uri: session.requestUri }, await clientHeaders(session.read.server.issuer));
    return body.presentation;
  }

  async function present(session, request, held) {
    onStep('present');
    const vp = {};
    for (const wanted of request.credentials) {
      const credential = held.find((c) => c.issuer === wanted.issuer && c.format === wanted.format && (wanted.format === MSO_MDOC ? c.type === wanted.doctype : c.type === wanted.vct));
      if (!credential) throw new IssuanceError('present', `This wallet does not hold what ${session.read.issuerName} asked for`, 'missing_credential');
      if (wanted.format === MSO_MDOC) {
        const transcript = await handover({ clientId: request.client_id, nonce: request.nonce, responseUri: request.response_uri });
        vp[wanted.id] = mdocToString(await presentMdoc(mdocFromString(credential.raw), wanted.claims, { transcript, privateKey: credential.key.privateKey }));
      } else {
        vp[wanted.id] = await presentSdJwt(credential.raw, wanted.claims, { audience: request.client_id, nonce: request.nonce, privateKey: credential.key.privateKey, now: now() });
      }
    }
    const { body } = await post('present', request.response_uri, { request_uri: session.requestUri, vp_token: vp }, await clientHeaders(session.read.server.issuer));
    return body;
  }

  async function page(session) {
    return (await sendJson('authorize', { url: session.authorizeUrl, headers: { accept: 'application/json' } })).body;
  }

  async function decide(session, approve) {
    const info = await page(session);
    const { body } = await sendJson('authorize', { method: 'POST', url: info.decision_endpoint, headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ request_uri: session.requestUri, approve: approve ? 'yes' : 'no' }) });
    return body.redirect;
  }

  async function withDpop(step, key, method, url, send, accessToken) {
    let nonce = key.nonce;
    for (let attempt = 0; ; attempt++) {
      try {
        const out = await send(await dpopProof(key, method, url, nonce, accessToken), attempt);
        key.nonce = out.headers['dpop-nonce'] ?? nonce;
        return out;
      } catch (error) {
        if (!(error instanceof IssuanceError) || error.code !== 'use_dpop_nonce' || attempt > 0) throw error;
        nonce = error.nonce;
      }
    }
  }

  async function dpopCall(step, key, build, accessToken) {
    const first = await build();
    return withDpop(step, key, first.method, first.url, async (proof, attempt) => {
      const request = attempt ? await build() : first;
      const response = await call(step, { ...request, headers: { ...request.headers, dpop: proof } });
      let body = {};
      try {
        body = response.body ? JSON.parse(response.body) : {};
      } catch {}
      if (response.status >= 400) {
        const error = new IssuanceError(step, body.error_description ?? body.error ?? `The issuer answered ${response.status}`, body.error);
        error.nonce = response.headers?.['dpop-nonce'];
        throw error;
      }
      return { body, headers: response.headers ?? {} };
    }, accessToken);
  }

  async function finish(session, answer) {
    const { read } = session;
    const dpopKey = await makeKey();
    dpopKey.nonce = session.dpopNonce;
    let fields;
    if (read.grant === 'pre-authorized') {
      fields = { grant_type: PRE_AUTHORIZED, 'pre-authorized_code': read.offer.grants[PRE_AUTHORIZED]['pre-authorized_code'], ...(answer?.txCode ? { tx_code: answer.txCode } : {}) };
    } else {
      const back = new URL(answer.redirect).searchParams;
      if (back.get('error')) throw new IssuanceError('authorize', back.get('error') === 'access_denied' ? 'The issuer did not approve' : 'The issuer could not finish', back.get('error'));
      if (back.get('state') !== session.state) throw new IssuanceError('authorize', 'The answer belongs to another request');
      if (back.get('iss') !== read.server.issuer) throw new IssuanceError('authorize', 'The answer came from someone else');
      fields = { grant_type: 'authorization_code', code: back.get('code'), code_verifier: session.verifier, redirect_uri: redirectUri, client_id: clientId };
    }
    onStep('token');
    const tokenUrl = read.server.token_endpoint;
    const granted = await dpopCall('token', dpopKey, async () => ({ method: 'POST', url: tokenUrl, headers: { 'content-type': 'application/x-www-form-urlencoded', ...(await clientHeaders(read.server.issuer)) }, body: new URLSearchParams(fields).toString() }));
    if (granted.body.token_type !== 'DPoP') throw new IssuanceError('token', 'The access token is not bound to this wallet');

    onStep('nonce');
    const { body: fresh } = await post('nonce', read.metadata.nonce_endpoint, {});

    onStep('key');
    const key = await makeKey();
    const jkt = await thumbprint(key.jwk);
    const request = await signJwt({ typ: 'key-attestation-request+jwt' }, { nonce: fresh.c_nonce, keys: [jkt], iat: seconds() }, instance.privateKey);
    const { body: attested } = await post('key', `${provider}/key-attestation`, { ...(await evidenceFor('key')), keys: [key.jwk], nonce: fresh.c_nonce, wallet_attestation: await attest(), proof: request });

    onStep('credential');
    const proof = await signJwt({ typ: 'openid4vci-proof+jwt', jwk: key.jwk, key_attestation: attested.attestation }, { iss: clientId, aud: read.issuer, iat: seconds(), nonce: fresh.c_nonce }, key.privateKey);
    const url = read.metadata.credential_endpoint;
    const issued = await dpopCall(
      'credential',
      dpopKey,
      async () => ({ method: 'POST', url, headers: { 'content-type': 'application/json', authorization: `DPoP ${granted.body.access_token}` }, body: JSON.stringify({ credential_configuration_id: read.configurationId, proofs: { jwt: [proof] } }) }),
      granted.body.access_token,
    );
    const raw = issued.body.credentials?.[0]?.credential;
    if (typeof raw !== 'string') throw new IssuanceError('credential', 'The issuer sent no credential');

    onStep('verify');
    const credential = await check({ raw, format: read.configuration.format, issuer: read.issuer, key });
    if ((await thumbprint(credential.holderJwk)) !== jkt) throw new IssuanceError('verify', 'The credential is bound to another key');
    return { ...credential, id: token(9), configurationId: read.configurationId, name: read.name, issuerName: read.issuerName, receivedAt: now().getTime(), previous: issued.body.previous_state };
  }

  async function check({ raw, format, issuer, key }) {
    const roots = trust[issuer] ? [trust[issuer].root] : [];
    try {
      if (format === MSO_MDOC) {
        const read = await verifyMdoc(mdocFromString(raw), { roots, now: now() });
        return { raw, format, issuer, key, type: read.docType, claims: read.namespaces, holderJwk: read.deviceJwk, status: read.status, expires: read.until.getTime(), signedBy: read.issuer };
      }
      const read = await verifySdJwt(raw, { roots, now: now() });
      if (read.claims.iss !== issuer) throw new Error('The credential names another issuer');
      const { cnf, status, iss, iat, exp, vct, ...claims } = read.claims;
      return { raw, format, issuer, key, type: vct, claims, holderJwk: cnf?.jwk, status: status?.status_list, expires: exp * 1000, signedBy: read.issuer };
    } catch (error) {
      throw new IssuanceError('verify', error.message, 'untrusted_credential');
    }
  }

  async function status(credential) {
    if (!credential.status) return 'valid';
    const response = await call('status', { url: credential.status.uri, headers: { accept: 'application/statuslist+jwt' } });
    if (response.status !== 200) throw new IssuanceError('status', 'The issuer’s status list is not answering', 'unreachable');
    return readStatus(response.body, { uri: credential.status.uri, idx: credential.status.idx, roots: [trust[credential.issuer].root], now: now() });
  }

  return { instanceKey: instance.jwk, attest, readOffer, begin, askProofing, present, page, decide, finish, status };
}

export const trustFrom = (document) => Object.fromEntries(Object.entries(document.issuers).map(([issuer, entry]) => [issuer, { name: entry.name, organization: entry.organization, root: unb64(entry.root) }]));

export const cardNumber = (credential) => credential.claims?.[MDL_NS]?.document_number;
