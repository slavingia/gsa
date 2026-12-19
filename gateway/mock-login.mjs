// A stand-in for the parts of Login.gov a gateway talks to, for tests and for a demo on one computer. It is not
// Login.gov and shares no code with it. It follows the rules Login.gov publishes at developers.login.gov/oidc/ and
// refuses what those pages say Login.gov refuses, so a gateway that passes here has at least read the manual.
import { createHash, X509Certificate } from 'node:crypto';

import { AUTH_ONLY, b64u, SCOPES, unb64u, VERIFIED_ACRS } from './core.mjs';

const ACRS = [AUTH_ONLY, ...VERIFIED_ACRS];
const ALL_SCOPES = [...SCOPES, 'social_security_number'];
const enc = new TextEncoder();
const dec = new TextDecoder();
const token = (n = 24) => b64u(crypto.getRandomValues(new Uint8Array(n)));
const half = (s) => b64u(createHash('sha256').update(s).digest().subarray(0, 16));
const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Invented people. The names are the sample people used across this repository.
export const PEOPLE = {
  jordan: { name: ['Jordan', 'Rivera'], email: 'jordan.rivera@example.com', verifiedAt: 1764547200 },
  casey: { name: ['Casey', 'Morgan'], email: 'casey.morgan@example.com', verifiedAt: null },
};

export class MockLogin {
  // clients: { [client_id]: { certificate, redirectUris, logoutUris, verification } }, as a configuration in the
  // Partner Portal would hold them. verification is the portal's "Identity verification permitted".
  constructor({ issuer, clients, now = () => Date.now(), interactive = false }) {
    this.issuer = issuer;
    this.clients = clients;
    this.now = now;
    this.interactive = interactive;
    // What the next sign-in does when nobody is there to choose: who signs in, whether they cancel, and whether
    // this mock misbehaves by answering at a lower level than it was asked for.
    this.next = { person: 'jordan', decline: false, downgrade: false };
    this.codes = new Map();
    this.tokens = new Map();
    this.jtis = new Set();
    this.seen = [];
  }

  async ready() {
    if (this.key) return this;
    this.key = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
    const jwk = await crypto.subtle.exportKey('jwk', this.key.publicKey);
    this.jwk = { kty: 'RSA', n: jwk.n, e: jwk.e, kid: half(jwk.n), use: 'sig', alg: 'RS256' };
    return this;
  }

  // Login.gov replaces its signing key at least once a year.
  async rotate() {
    this.key = undefined;
    return this.ready();
  }

  // Lets a test or a demo hand this object to anything that takes fetch.
  get fetch() {
    return async (input, init) => this.handle(input instanceof Request ? input : new Request(input, init));
  }

  json(status, body) {
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
  }

  sub(clientId, person) {
    const h = createHash('sha256').update(`${clientId}|${person}`).digest('hex');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
  }

  async handle(request) {
    await this.ready();
    const url = new URL(request.url);
    if (url.origin !== this.issuer) return this.json(404, { error: 'not_found' });
    this.seen.push(`${request.method} ${url.pathname}`);
    if (request.method === 'GET' && url.pathname === '/.well-known/openid-configuration') {
      return this.json(200, {
        issuer: this.issuer,
        authorization_endpoint: `${this.issuer}/openid_connect/authorize`,
        token_endpoint: `${this.issuer}/api/openid_connect/token`,
        userinfo_endpoint: `${this.issuer}/api/openid_connect/userinfo`,
        jwks_uri: `${this.issuer}/api/openid_connect/certs`,
        end_session_endpoint: `${this.issuer}/openid_connect/logout`,
        response_types_supported: ['code'],
        token_endpoint_auth_methods_supported: ['private_key_jwt'],
        id_token_signing_alg_values_supported: ['RS256'],
        acr_values_supported: ACRS,
        scopes_supported: ALL_SCOPES,
      });
    }
    if (request.method === 'GET' && url.pathname === '/api/openid_connect/certs') return this.json(200, { keys: [this.jwk] });
    if (request.method === 'GET' && url.pathname === '/openid_connect/authorize') return this.authorize(url);
    if (request.method === 'POST' && url.pathname === '/api/openid_connect/token') return this.token(request);
    if (request.method === 'GET' && url.pathname === '/api/openid_connect/userinfo') return this.userinfo(request);
    if (request.method === 'GET' && url.pathname === '/openid_connect/logout') return this.logout(url);
    return this.json(404, { error: 'not_found' });
  }

  authorize(url) {
    const q = url.searchParams;
    const client = this.clients[q.get('client_id')];
    // With no client or return address to trust, there is nowhere safe to send an error, so it is shown here.
    if (!client) return this.json(400, { error: 'invalid_request', error_description: 'client_id is not registered' });
    const redirectUri = q.get('redirect_uri');
    if (!client.redirectUris.includes(redirectUri)) return this.json(400, { error: 'invalid_request', error_description: 'redirect_uri is not registered for this client' });
    const back = (params) => {
      const to = new URL(redirectUri);
      for (const [k, v] of Object.entries(params)) if (v !== null && v !== undefined) to.searchParams.set(k, v);
      return new Response(null, { status: 302, headers: { location: to.toString(), 'cache-control': 'no-store' } });
    };
    const state = q.get('state');
    const bad = (why) => back({ error: 'invalid_request', error_description: why, state });
    if (q.get('response_type') !== 'code') return bad('response_type must be code');
    if (q.get('prompt') !== 'select_account') return bad('prompt must be select_account');
    if (!state || state.length < 22) return bad('state must be at least 22 characters');
    const nonce = q.get('nonce');
    if (!nonce || nonce.length < 22) return bad('nonce must be at least 22 characters');
    const acrs = (q.get('acr_values') ?? '').split(' ').filter(Boolean);
    const level = acrs.find((a) => ACRS.includes(a));
    if (!level) return bad('acr_values must name a type of service level');
    if (level !== AUTH_ONLY && !client.verification) return bad('this configuration is not permitted to use identity verification');
    const scope = (q.get('scope') ?? '').split(' ').filter(Boolean);
    if (!scope.includes('openid')) return bad('scope must include openid');
    if (scope.some((s) => !ALL_SCOPES.includes(s))) return bad('scope has a value Login.gov does not support');
    if (q.get('client_secret')) return bad('client_secret is not supported');

    const chosen = q.get('mock_person');
    if (this.interactive && !chosen) {
      const link = (person, label) => {
        const to = new URL(url);
        to.searchParams.set('mock_person', person);
        return `<p><a href="${escapeHtml(to.pathname + to.search)}">${escapeHtml(label)}</a></p>`;
      };
      const people = Object.entries(PEOPLE).map(([id, p]) => link(id, `Continue as ${p.name.join(' ')}${p.verifiedAt ? ', identity verified' : ', identity not verified'}`)).join('');
      const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Mock of Login.gov</title><style>body{font:1.06rem/1.5 system-ui,sans-serif;max-width:34rem;margin:12vh auto;padding:0 1.25rem;overflow-wrap:anywhere}a{color:#005ea2}.note{background:#faf3d1;padding:.75rem 1rem}</style></head><body><main><p class="note">This is a mock of Login.gov running on this computer for testing. It is not Login.gov. The people are invented, and nothing is typed.</p><h1>Sign in</h1><p>${escapeHtml(q.get('client_id'))} is asking for: ${escapeHtml(scope.filter((s) => s !== 'openid').join(', ') || 'nothing else')}, at ${escapeHtml(level === AUTH_ONLY ? 'sign-in only' : 'verified identity')}.</p>${people}${link('decline', 'Cancel and go back')}</main></body></html>`;
      return new Response(html, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
    }
    const person = chosen ?? this.next.person;
    if (person === 'decline' || (!chosen && this.next.decline) || !PEOPLE[person]) return back({ error: 'access_denied', state });
    const code = token();
    // A person who is not verified would be walked through verification here. The mock acts that step out.
    this.codes.set(code, { clientId: q.get('client_id'), person, nonce, scope, acr: this.next.downgrade ? AUTH_ONLY : level, proofed: level !== AUTH_ONLY, exp: this.now() + 600_000 });
    return back({ code, state });
  }

  async assertion(text, form) {
    if (form.get('client_assertion_type') !== 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer') return 'client_assertion_type must be urn:ietf:params:oauth:client-assertion-type:jwt-bearer';
    const parts = String(text ?? '').split('.');
    if (parts.length !== 3) return 'client_assertion must be a JWT';
    let header;
    let claims;
    try {
      header = JSON.parse(dec.decode(unb64u(parts[0])));
      claims = JSON.parse(dec.decode(unb64u(parts[1])));
    } catch {
      return 'client_assertion must be a JWT';
    }
    if (header.alg !== 'RS256') return 'client_assertion must use RS256';
    const client = this.clients[claims.iss];
    if (!client || claims.sub !== claims.iss) return 'iss and sub must both be the client_id';
    // The Partner Portal holds a certificate, so the mock reads the public key out of one the same way.
    const spki = new X509Certificate(client.certificate).publicKey.export({ type: 'spki', format: 'der' });
    const key = await crypto.subtle.importKey('spki', spki, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    if (key.algorithm.modulusLength < 2048) return 'the key must be at least 2048 bits';
    if (!(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, unb64u(parts[2]), enc.encode(`${parts[0]}.${parts[1]}`)))) return 'client_assertion signature does not match the certificate';
    const endpoint = `${this.issuer}/api/openid_connect/token`;
    if (!(Array.isArray(claims.aud) ? claims.aud : [claims.aud]).includes(endpoint)) return 'aud must be the token endpoint';
    const at = Math.floor(this.now() / 1000);
    if (typeof claims.exp !== 'number' || claims.exp <= at) return 'client_assertion has expired';
    if (claims.exp > at + 300) return 'exp must be no more than 5 minutes away';
    if (typeof claims.jti !== 'string' || !claims.jti) return 'jti is required';
    if (this.jtis.has(claims.jti)) return 'client_assertion was already used';
    this.jtis.add(claims.jti);
    return { clientId: claims.iss };
  }

  async token(request) {
    const form = new URLSearchParams(await request.text());
    if (form.get('client_secret')) return this.json(400, { error: 'invalid_client', error_description: 'client_secret is not supported' });
    if (form.get('grant_type') !== 'authorization_code') return this.json(400, { error: 'unsupported_grant_type' });
    const checked = await this.assertion(form.get('client_assertion'), form);
    if (typeof checked === 'string') return this.json(400, { error: 'invalid_client', error_description: checked });
    const code = form.get('code');
    const grant = this.codes.get(code);
    this.codes.delete(code);
    if (!grant || grant.clientId !== checked.clientId || grant.exp < this.now()) return this.json(400, { error: 'invalid_grant' });
    const accessToken = token();
    const at = Math.floor(this.now() / 1000);
    const sub = this.sub(grant.clientId, grant.person);
    this.tokens.set(accessToken, { ...grant, sub, at, exp: this.now() + 900_000 });
    const head = b64u(enc.encode(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: this.jwk.kid })));
    const body = b64u(enc.encode(JSON.stringify({ iss: this.issuer, sub, aud: grant.clientId, acr: grant.acr, nonce: grant.nonce, at_hash: half(accessToken), c_hash: half(code), jti: token(), iat: at, exp: at + 900 })));
    const signature = b64u(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', this.key.privateKey, enc.encode(`${head}.${body}`)));
    return this.json(200, { access_token: accessToken, token_type: 'Bearer', expires_in: 900, id_token: `${head}.${body}.${signature}` });
  }

  userinfo(request) {
    const grant = this.tokens.get((request.headers.get('authorization') ?? '').replace(/^Bearer /, ''));
    if (!grant || grant.exp < this.now()) return this.json(401, { error: 'invalid_token' });
    const person = PEOPLE[grant.person];
    const has = (s) => grant.scope.includes(s);
    const verified = VERIFIED_ACRS.includes(grant.acr);
    const info = { sub: grant.sub, iss: this.issuer, auth_time: grant.at };
    if (has('email')) Object.assign(info, { email: person.email, email_verified: true });
    if (has('all_emails')) info.all_emails = [person.email];
    // Attributes that come from identity verification are released only at a verified level.
    if (has('profile:verified_at') || has('profile')) info.verified_at = verified ? (person.verifiedAt ?? grant.at) : null;
    if (verified && (has('profile:name') || has('profile'))) Object.assign(info, { given_name: person.name[0], family_name: person.name[1] });
    return this.json(200, info);
  }

  logout(url) {
    const client = this.clients[url.searchParams.get('client_id')];
    const to = url.searchParams.get('post_logout_redirect_uri');
    if (!client || !client.logoutUris.includes(to)) return this.json(400, { error: 'invalid_request', error_description: 'post_logout_redirect_uri is not registered for this client' });
    // Login.gov shows a page that asks the person to confirm. The mock says yes for them.
    const back = new URL(to);
    if (url.searchParams.get('state')) back.searchParams.set('state', url.searchParams.get('state'));
    return new Response(null, { status: 302, headers: { location: back.toString(), 'cache-control': 'no-store' } });
  }
}
