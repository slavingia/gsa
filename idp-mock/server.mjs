import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createAttestation } from '../attest/header.mjs';
import { ApiError, createIdp } from './core.mjs';
import { createForms } from './forms.mjs';
import { createRails } from './rails.mjs';
import { configure, createFaceCheck, stubFaceCheck } from './rekognition.mjs';
import { ROSTER } from './verifier.mjs';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json' };

const AGENCY_ONLY = [/^\/api\/openid_connect\/(token|userinfo|certs)$/, /^\/\.well-known\//, /^\/api\/v1\/authorizations\//];
// Public keys. A checker's page reads them from any origin, and sends nothing about anyone to do it.
const OPEN = [/^\/api\/sealed_facts\/keys$/];

export function createApp(options = {}) {
  const agencyOrigins = options.agencyOrigins ?? ['http://127.0.0.1:4190', 'http://localhost:4190'];
  const idp = options.idp ?? createIdp(options);
  const attestation = options.attestation ?? createAttestation(options.attest ?? {});
  const forms = options.forms === false ? null : options.forms?.handle ? options.forms : createForms({ idp, issuer: idp.issuer, ...options.forms });
  const rails = createRails({ forms, idp, attestation, cold: options.cold ?? true, ial2: options.ial2 ?? true, recaptcha: options.recaptcha ?? false, origins: [...idp.allowedOrigins], app: options.app, portrait: options.portrait, fixtures: options.fixtures ?? false, selfie: options.selfie, selfieOutcome: options.selfieOutcome, selfieVendor: options.selfieVendor, faceCheck: options.faceCheck, livenessJudged: options.livenessJudged, passkey: options.passkey, passkeyUnlock: options.passkeyUnlock, digitalId: options.digitalId, appGate: options.appGate, withoutCopyCheck: options.withoutCopyCheck, refuseChip: options.refuseChip, verifierAgents: options.verifierAgents ?? true, issuer: idp.issuer });

  async function body(request) {
    const chunks = [];
    let size = 0;
    for await (const chunk of request) {
      size += chunk.length;
      if (size > 64 * 1024) throw new ApiError(413, 'body_too_large', 'That request was too large.');
      chunks.push(chunk);
    }
    const text = Buffer.concat(chunks).toString('utf8');
    if (!text) return {};
    if ((request.headers['content-type'] ?? '').includes('application/x-www-form-urlencoded')) return Object.fromEntries(new URLSearchParams(text));
    try {
      return JSON.parse(text);
    } catch {
      throw new ApiError(400, 'json_invalid', 'The request body was not JSON.');
    }
  }

  const bearer = (request) => (request.headers.authorization ?? '').replace(/^Bearer\s+/i, '') || null;

  async function route(request, url) {
    const { pathname } = url;
    const method = request.method;
    const flow = pathname.match(/^\/api\/v1\/flows\/([^/]+)(?:\/steps\/([a-z_]+))?$/);
    const ip = request.socket.remoteAddress ?? 'local';

    if (method === 'GET' && pathname === '/api/health') return { ok: true, mock: true };
    if (method === 'GET' && pathname === '/.well-known/openid-configuration') return idp.configuration();
    if (method === 'GET' && pathname === '/api/openid_connect/certs') return { keys: [...idp.jwks().keys, ...(forms ? [forms.jwk()] : [])] };
    if (method === 'GET' && pathname === '/openid_connect/authorize') return idp.authorize(Object.fromEntries(url.searchParams));
    if (method === 'POST' && pathname === '/api/openid_connect/token') return idp.exchange(await body(request));
    if (method === 'GET' && pathname === '/api/openid_connect/userinfo') return idp.userinfo(bearer(request));
    if (method === 'GET' && pathname === '/openid_connect/logout') {
      const back = url.searchParams.get('post_logout_redirect_uri');
      return { redirect: back && [...agencyOrigins].some((o) => back.startsWith(o)) ? back : idp.frontend };
    }
    if (method === 'GET' && pathname.startsWith('/api/v1/authorizations/')) return idp.authorization(pathname.split('/').pop());

    if (method === 'POST' && pathname === '/api/v1/flows') {
      const input = await body(request);
      return { status: 201, json: idp.createFlow({ kind: input.kind, authorization: input.authorization ?? null, ip }) };
    }
    if (flow && !flow[2] && method === 'GET') return idp.getFlow(flow[1], bearer(request));
    if (flow && !flow[2] && method === 'DELETE') return idp.cancelFlow(flow[1], bearer(request)) ?? { status: 204 };
    if (flow && flow[2] && method === 'POST') return idp.submit(flow[1], bearer(request), flow[2], await body(request));

    if (pathname === '/api/v1/session' && method === 'GET') return idp.session(bearer(request));
    if (pathname === '/api/v1/session' && method === 'DELETE') return idp.signOut(bearer(request)) ?? { status: 204 };
    if (pathname === '/api/v1/account' && method === 'GET') return idp.account(bearer(request));
    if (pathname === '/api/v1/account/email' && method === 'POST') return idp.changeEmail(bearer(request), await body(request));
    if (pathname === '/api/v1/account/email/confirm' && method === 'POST') return idp.confirmEmail(bearer(request), await body(request));
    if (pathname === '/api/v1/account/password' && method === 'POST') return idp.changePassword(bearer(request), await body(request));
    if (pathname === '/api/v1/account/authenticators' && method === 'POST') return { status: 201, json: idp.addAuthenticator(bearer(request)) };
    if (pathname === '/api/v1/account/authenticators/backup_codes' && method === 'POST') return idp.regenerateBackupCodes(bearer(request));
    if (pathname.startsWith('/api/v1/account/authenticators/') && method === 'DELETE') return idp.removeAuthenticator(bearer(request), decodeURIComponent(pathname.split('/').pop()));
    if (pathname.startsWith('/api/v1/account/connected_services/') && method === 'DELETE') return idp.revokeService(bearer(request), decodeURIComponent(pathname.split('/').pop()));
    if (pathname === '/api/v1/account/remembered_devices' && method === 'DELETE') return idp.forgetDevices(bearer(request));

    if (method === 'POST' && pathname === '/api/v1/app/approvals/pending') return idp.pendingApprovals(await body(request));
    if (method === 'POST' && pathname.startsWith('/api/v1/app/approvals/')) return idp.answerApproval(decodeURIComponent(pathname.split('/').pop()), await body(request));
    if (method === 'GET' && pathname === '/api/sealed_facts/keys') return idp.sealKeys();
    if (method === 'POST' && pathname === '/api/sealed_facts/seals') return idp.seal(bearer(request), await body(request));
    if (method === 'POST' && pathname === '/mock/sealing_token') return idp.mockSealingToken((await body(request))?.fact);

    if (method === 'GET' && pathname === '/mock/inbox') return idp.mockInbox();
    if (method === 'GET' && pathname === '/mock/events') return { notice: 'Mock only. Stands in for the analytics events the server logs.', events: idp.events.slice(-100) };

    throw new ApiError(404, 'not_found', 'No such endpoint.');
  }

  return async function handle(request, response) {
    const url = new URL(request.url, idp.issuer);
    if (!url.pathname.startsWith('/api/v1/') && (await rails(request, response, url))) return;
    const origin = request.headers.origin;
    const front = origin && idp.allowedOrigins.has(origin);
    const agency = origin && agencyOrigins.includes(origin) && AGENCY_ONLY.some((p) => p.test(url.pathname));
    const open = OPEN.some((p) => p.test(url.pathname));
    const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };
    if (front || agency) {
      headers['Access-Control-Allow-Origin'] = origin;
      headers.Vary = 'Origin';
      headers['Access-Control-Allow-Headers'] = 'Authorization, Content-Type';
      headers['Access-Control-Allow-Methods'] = 'GET, POST, DELETE, OPTIONS';
      headers['Access-Control-Max-Age'] = '600';
    } else if (open) {
      headers['Access-Control-Allow-Origin'] = '*';
    }
    const send = (status, json) => {
      response.writeHead(status, json === undefined ? headers : { ...headers, 'Content-Type': 'application/json; charset=utf-8' });
      response.end(json === undefined ? undefined : JSON.stringify(json));
    };
    if (request.method === 'OPTIONS') return send(front || agency || open ? 204 : 403);
    try {
      if (origin && !front && !agency && !open && url.pathname.startsWith('/api/')) {
        throw new ApiError(403, 'origin_not_allowed', 'This API answers Login.gov’s own pages. An agency’s page can use only the token, userinfo and key endpoints.');
      }
      const result = await route(request, url);
      if (result?.redirect) {
        response.writeHead(302, { ...headers, Location: result.redirect });
        return response.end();
      }
      if (result?.status) return send(result.status, result.json);
      return send(200, result);
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.extra.retry_after) headers['Retry-After'] = String(error.extra.retry_after);
        const oauth = url.pathname === '/api/openid_connect/token';
        return send(error.status, oauth ? { error: error.code, error_description: error.message } : { error: { code: error.code, message: error.message, ...error.extra } });
      }
      console.error(error);
      return send(500, { error: { code: 'server_error', message: 'Something went wrong on our side.' } });
    }
  };
}

export function serveStatic(root) {
  const base = resolve(root);
  return (request, response) => {
    const path = normalize(decodeURIComponent(new URL(request.url, 'http://x').pathname));
    let file = join(base, path);
    if (!file.startsWith(base)) {
      response.writeHead(403);
      return response.end();
    }
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!existsSync(file)) {
      response.writeHead(404, { 'Content-Type': 'text/plain' });
      return response.end('Not found');
    }
    response.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
    createReadStream(file).pipe(response);
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.IDP_PORT ?? 4180);
  const agencyPort = Number(process.env.AGENCY_PORT ?? 4190);
  const frontend = process.env.IDP_FRONTEND ?? 'http://localhost:8081/';
  const origins = (process.env.IDP_ORIGINS ?? 'http://127.0.0.1:8081').split(',').filter(Boolean);
  const issuer = process.env.IDP_ISSUER ?? `http://127.0.0.1:${port}`;
  const file = (name) => (process.env[name] ? [readFileSync(process.env[name], 'utf8')] : []);
  const attest = {
    apple: process.env.ATTEST_APPLE_APP_ID ? { appId: process.env.ATTEST_APPLE_APP_ID, roots: file('ATTEST_APPLE_ROOT'), allowDevelopment: process.env.ATTEST_APPLE_DEVELOPMENT === '1' } : null,
    android: process.env.ATTEST_ANDROID_PACKAGE ? { packageName: process.env.ATTEST_ANDROID_PACKAGE, signingDigests: (process.env.ATTEST_ANDROID_DIGESTS ?? '').split(',').filter(Boolean), roots: file('ATTEST_ANDROID_ROOTS') } : null,
  };
  const face = configure(process.env);
  const faceCheck = face ? createFaceCheck(face) : process.env.MOCK_FACE_STUB === '1' ? stubFaceCheck() : null;
  if (face) console.log(`Face check: Amazon Rekognition, ${face.mode}, ${face.region}${face.mode === 'live' ? '. Pictures leave this machine for that AWS account.' : '. Nothing is sent.'}`);
  else if (faceCheck) console.log('Face check: a stub that answers in the shapes of Amazon Rekognition. Nothing is sent.');
  // The sample agent as an agent whose yearly test lapsed, or whose agency requires a phone it manages.
  const verifierAgents = {
    ...(process.env.MOCK_VERIFIER_TRAINED_ON ? { roster: ROSTER.map((entry) => ({ ...entry, trained_on: process.env.MOCK_VERIFIER_TRAINED_ON })) } : {}),
    ...(process.env.MOCK_VERIFIER_DEVICE_TOKEN ? { managedDevice: process.env.MOCK_VERIFIER_DEVICE_TOKEN } : {}),
  };
  // The sample agency leaves forms alone with MOCK_FORMS_DESK=0. MOCK_FORMS_REFUSE=password_needed, say, turns every start away.
  const forms = { desk: process.env.MOCK_FORMS_DESK !== '0', refuse: /^[a-z_]{3,40}$/.test(process.env.MOCK_FORMS_REFUSE ?? '') ? process.env.MOCK_FORMS_REFUSE : null };
  createServer(createApp({ verifierAgents, forms, issuer, frontend, origins, sms: ['on', 'existing', 'off'].includes(process.env.MOCK_SMS) ? process.env.MOCK_SMS : 'on', attest, faceCheck, androidAttestation: attest.android, recaptcha: process.env.MOCK_RECAPTCHA === '1', app: process.env.LOGIN_APP_URL, digitalId: process.env.MOCK_DIGITAL_ID === '1', fixtures: process.env.MOCK_FIXTURES === '1', portrait: process.env.MOCK_CHIP_PORTRAIT === '1', selfie: process.env.MOCK_SELFIE === '1' || !!faceCheck, selfieOutcome: process.env.MOCK_SELFIE_OUTCOME || 'match', passkey: process.env.MOCK_PASSKEY === '1', passkeyUnlock: process.env.MOCK_PASSKEY_UNLOCK === '1', cold: process.env.MOCK_COLD !== '0', ial2: process.env.MOCK_DIGITAL_IAL2 !== '0', appGate: { available: process.env.MOCK_APP_AVAILABLE !== '0', minimumVersion: process.env.MOCK_APP_MINIMUM || null, storeUrl: process.env.MOCK_APP_STORE_URL || null }, withoutCopyCheck: process.env.MOCK_WITHOUT_COPY_CHECK === '1', refuseChip: /^[a-z_]{3,40}$/.test(process.env.MOCK_CHIP_REFUSE ?? '') ? process.env.MOCK_CHIP_REFUSE : null })).listen(port, '127.0.0.1', () => {
    console.log(`Mock identity provider API on ${issuer} (invented accounts, nothing real)`);
    console.log(`Login.gov front end expected at ${frontend}`);
    console.log(`Messages and codes: ${issuer}/mock/inbox`);
  });
  const agency = join(dirname(fileURLToPath(import.meta.url)), '..', 'examples', 'agency-ui');
  if (existsSync(agency)) {
    createServer(serveStatic(agency)).listen(agencyPort, '127.0.0.1', () => console.log(`Example agency page on http://127.0.0.1:${agencyPort}`));
  }
}
