import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createPrivateKey, generateKeyPairSync, X509Certificate } from 'node:crypto';
import { mkdtempSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { AUTH_ONLY, b64u, ConfigError, configFrom, createGateway, finish, HEADERS, levelFor, parseRules, safePath, unb64u, verifyAssertion } from './core.mjs';
import { makeKeys } from './keys.mjs';
import { MockLogin, PEOPLE } from './mock-login.mjs';
import { handler } from './server.mjs';
import worker from './worker.mjs';

const ISSUER = 'https://idp.mock.example';
const SITE = 'https://www.anytown.example';
const CLIENT = 'urn:gov:gsa:openidconnect.profiles:sp:sso:anytown:permits';
const RULES = '/=public, /about/*=public, /permits/*=signed-in, /records/*=verified';
const VERIFIED = 'urn:acr.login.gov:verified';
const START = Date.parse('2026-12-01T15:00:00Z');
const KEYS = await makeKeys({ now: new Date(START) });
const enc = new TextEncoder();

const env = (extra = {}) => ({ GATEWAY_PUBLIC_ORIGIN: SITE, GATEWAY_ISSUER: ISSUER, GATEWAY_CLIENT_ID: CLIENT, GATEWAY_CLIENT_KEY: KEYS.clientKey, GATEWAY_ASSERTION_KEY: KEYS.assertionKey, GATEWAY_SECRET: KEYS.secret, GATEWAY_RULES: RULES, ...extra });

class Browser {
  constructor(w, site = SITE) {
    this.w = w;
    this.site = site;
    this.jar = new Map();
  }
  keep(lines) {
    for (const line of lines) {
      const [pair, ...attributes] = line.split(';');
      const name = pair.slice(0, pair.indexOf('=')).trim();
      const value = pair.slice(pair.indexOf('=') + 1).trim();
      if (!value || attributes.some((a) => a.trim().toLowerCase() === 'max-age=0')) this.jar.delete(name);
      else this.jar.set(name, value);
    }
  }
  cookies() {
    return [...this.jar].map(([k, v]) => `${k}=${v}`).join('; ');
  }
  async request(path, { method = 'GET', headers = {} } = {}) {
    const h = new Headers({ accept: 'text/html', ...headers });
    if (this.jar.size) h.set('cookie', [h.get('cookie'), this.cookies()].filter(Boolean).join('; '));
    const decision = await this.w.gateway.decide(new Request(this.site + path, { method, headers: h }));
    this.keep(decision.response ? decision.response.headers.getSetCookie() : decision.forward.after.cookies);
    return decision;
  }
  // Follows a sign-in the way a browser would: out to Login.gov, back to the gateway, and on to the page.
  async open(path, options) {
    let decision = await this.request(path, options);
    for (let hops = 0; decision.response && [302, 303].includes(decision.response.status) && hops < 8; hops++) {
      const to = new URL(decision.response.headers.get('location'), this.site);
      if (to.origin === ISSUER) {
        const answer = await this.w.mock.handle(new Request(to));
        if (answer.status !== 302) return { idp: answer };
        const back = new URL(answer.headers.get('location'));
        decision = await this.request(back.pathname + back.search);
      } else decision = await this.request(to.pathname + to.search);
    }
    return decision;
  }
}

async function world({ extra = {}, tamper, client = {} } = {}) {
  const clock = { at: START };
  const mock = new MockLogin({ issuer: ISSUER, now: () => clock.at, clients: { [CLIENT]: { certificate: KEYS.certificate, redirectUris: [`${SITE}/_login/callback`], logoutUris: [`${SITE}/_login/signed-out`], verification: true, ...client } } });
  await mock.ready();
  const asked = [];
  const fetcher = async (input, init) => {
    const request = new Request(input, init);
    asked.push({ method: request.method, url: request.url, body: request.method === 'POST' ? await request.clone().text() : '' });
    const answer = await mock.handle(request);
    return tamper ? tamper(request, answer, mock) : answer;
  };
  const config = configFrom(env(extra));
  const gateway = await createGateway(config, { fetcher, now: () => clock.at });
  const w = { clock, mock, gateway, config, asked };
  w.browser = new Browser(w);
  return w;
}

async function claimsOf(w, decision) {
  return verifyAssertion(decision.forward.headers.get(HEADERS.assertion), { keys: w.gateway.jwks.keys, issuer: SITE, audience: SITE, now: w.clock.at });
}

async function forge(mock, claims, { alg = 'RS256', key = mock.key.privateKey, kid = mock.jwk.kid } = {}) {
  const input = `${b64u(enc.encode(JSON.stringify({ alg, typ: 'JWT', kid })))}.${b64u(enc.encode(JSON.stringify(claims)))}`;
  const signature = alg === 'none' ? '' : b64u(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(input)));
  return `${input}.${signature}`;
}

const text = async (response) => (await response.text()).replace(/<[^>]+>/g, ' ');

// Setting it up

test('refuses a set-up that would be unsafe or cannot work, and says which setting', async () => {
  const bad = (extra, pattern) => assert.throws(() => configFrom(env(extra)), (e) => e instanceof ConfigError && pattern.test(e.message), JSON.stringify(extra));
  bad({ GATEWAY_PUBLIC_ORIGIN: 'http://www.anytown.example' }, /GATEWAY_PUBLIC_ORIGIN must use https/);
  bad({ GATEWAY_PUBLIC_ORIGIN: 'https://www.anytown.example/permits' }, /no path/);
  bad({ GATEWAY_PUBLIC_ORIGIN: '' }, /Set GATEWAY_PUBLIC_ORIGIN/);
  bad({ GATEWAY_ISSUER: 'http://idp.mock.example' }, /GATEWAY_ISSUER must use https/);
  bad({ GATEWAY_CLIENT_ID: '' }, /Set GATEWAY_CLIENT_ID/);
  bad({ GATEWAY_SECRET: 'c2hvcnQ' }, /at least 32 bytes/);
  bad({ GATEWAY_SCOPES: 'openid email social_security_number' }, /does not ask for Social Security numbers/);
  bad({ GATEWAY_SCOPES: 'openid everything' }, /does not document: everything/);
  bad({ GATEWAY_SCOPES: 'email' }, /must include openid/);
  bad({ GATEWAY_DEFAULT: 'open' }, /GATEWAY_DEFAULT must be one of/);
  bad({ GATEWAY_RULES: 'permits=signed-in' }, /needs a path/);
  bad({ GATEWAY_RULES: '/permits=members' }, /needs one of/);
  bad({ GATEWAY_RULES: '/_login/*=public' }, /belongs to the gateway/);
  bad({ GATEWAY_VERIFIED_ACR: AUTH_ONLY }, /GATEWAY_VERIFIED_ACR must be one of/);
  bad({ GATEWAY_ORIGIN: SITE }, /cannot be the public address/);
  bad({ GATEWAY_IDLE_MINUTES: '0' }, /GATEWAY_IDLE_MINUTES must be between/);

  const small = generateKeyPairSync('rsa', { modulusLength: 1024 }).privateKey.export({ type: 'pkcs8', format: 'pem' });
  await assert.rejects(createGateway(configFrom(env({ GATEWAY_CLIENT_KEY: small }))), /at least 2048 bits/);
  await assert.rejects(createGateway(configFrom(env({ GATEWAY_CLIENT_KEY: KEYS.assertionKey }))), /must be an RSA private key/);
  await assert.rejects(createGateway(configFrom(env({ GATEWAY_ASSERTION_KEY: KEYS.clientKey }))), /must be a P-256 private key/);
});

test('reads a key from a file when the setting names one, and uses the sandbox unless told otherwise', () => {
  const dir = mkdtempSync(join(tmpdir(), 'gateway-'));
  writeFileSync(join(dir, 'secret.txt'), `${KEYS.secret}\n`);
  const { GATEWAY_SECRET, GATEWAY_ISSUER, ...rest } = env();
  const config = configFrom({ ...rest, GATEWAY_SECRET_FILE: join(dir, 'secret.txt') }, (path) => String(execFileSync('cat', [path])));
  assert.equal(config.secret.length, 32);
  assert.equal(config.issuer, 'https://idp.int.identitysandbox.gov');
  assert.equal(config.defaultLevel, 'signed-in');
  assert.equal(config.scopes, 'openid email');
});

test('the longest rule wins, an exact rule beats a prefix, and a path with no rule needs a sign-in', () => {
  const config = { rules: parseRules('/=public, /permits/*=signed-in, /permits/fees=public, /records/*=verified, /Records/Help=public'), defaultLevel: 'signed-in' };
  const level = (path) => levelFor(config, safePath(path));
  assert.equal(level('/'), 'public');
  assert.equal(level('/permits'), 'signed-in');
  assert.equal(level('/permits/apply'), 'signed-in');
  assert.equal(level('/permits/fees'), 'public');
  assert.equal(level('/permits/fees/2027'), 'signed-in');
  assert.equal(level('/permitsandmore'), 'signed-in', 'falls to the default, which is closed');
  assert.equal(level('/records/birth'), 'verified');
  assert.equal(level('/records/help'), 'public');
  assert.equal(level('/anything-else'), 'signed-in');
  assert.equal(levelFor({ rules: parseRules('/*=public, /staff/*=signed-in'), defaultLevel: 'verified' }, '/news'), 'public');
});

test('an address is matched the way the most forgiving web server would read it, or refused', () => {
  const config = { rules: parseRules('/records/*=verified'), defaultLevel: 'public' };
  for (const path of ['/Records/birth', '/records;v=1/birth', '/records./birth', '/records%20/birth', '//records//birth', '/RECORDS/'])
    assert.equal(levelFor(config, safePath(path)), 'verified', path);
  for (const path of ['/records%2fbirth', '/a/%2e%2e/records', '/records%5cbirth', '/records\\birth', '/%E0%A4%A', '/a%00b']) assert.equal(safePath(path), null, path);
});

// Passing a request on

test('a public page goes through untouched, told nothing about who is looking', async () => {
  const w = await world();
  await w.browser.open('/permits/apply');
  const d = await w.browser.request('/about/hours?day=mon', { headers: { 'login-gateway-assertion': 'forged', 'Login-Gateway-User': 'someone-else', 'login-gateway-origin-token': 'guess', cookie: 'theme=dark', 'x-other': 'kept' } });
  assert.ok(d.forward);
  const h = d.forward.headers;
  for (const name of Object.values(HEADERS)) assert.equal(h.get(name), null, name);
  assert.equal(h.get('cookie'), 'theme=dark', 'the site sees its own cookies and never the gateway\'s');
  assert.equal(h.get('x-other'), 'kept');
  assert.deepEqual(d.forward.after, { cookies: [], private: false });
});

test('a page that needs a sign-in sends a browser to Login.gov with exactly the request Login.gov documents', async () => {
  const w = await world();
  const d = await w.browser.request('/permits/apply?type=parking');
  assert.equal(d.response.status, 302);
  assert.equal(d.response.headers.get('cache-control'), 'no-store');
  const to = new URL(d.response.headers.get('location'));
  assert.equal(to.origin + to.pathname, `${ISSUER}/openid_connect/authorize`);
  const q = Object.fromEntries(to.searchParams);
  assert.deepEqual(Object.keys(q).sort(), ['acr_values', 'client_id', 'nonce', 'prompt', 'redirect_uri', 'response_type', 'scope', 'state']);
  assert.equal(q.acr_values, AUTH_ONLY);
  assert.equal(q.client_id, CLIENT);
  assert.equal(q.prompt, 'select_account');
  assert.equal(q.response_type, 'code');
  assert.equal(q.redirect_uri, `${SITE}/_login/callback`);
  assert.equal(q.scope, 'openid email');
  assert.ok(q.state.length >= 22 && q.nonce.length >= 22 && q.state !== q.nonce);
  assert.match(to.search, /scope=openid\+email/, 'a space in the scope is written as +');
  const [cookie] = d.response.headers.getSetCookie();
  assert.match(cookie, /^__Host-login-gateway-tx=[\w-]+; Path=\/; Max-Age=600; HttpOnly; SameSite=Lax; Secure$/);
  assert.ok(!cookie.includes(q.state) && !cookie.includes(q.nonce), 'the cookie is sealed');
});

test('a form post or a script is told to sign in instead of being redirected, which would drop what it carried', async () => {
  const w = await world();
  for (const options of [{ method: 'POST' }, { headers: { accept: 'application/json' } }, { headers: { accept: '*/*' } }]) {
    const d = await w.browser.request('/permits/apply', options);
    assert.equal(d.response.status, 401, JSON.stringify(options));
    assert.equal(d.response.headers.get('location'), null);
    assert.match(await d.response.text(), /href="\/_login\/start\?to=%2Fpermits%2Fapply"/);
  }
});

test('signing in returns to the page that was asked for, with a sealed session and a signed header for the site', async () => {
  const w = await world();
  const first = await w.browser.request('/permits/apply?type=parking');
  const to = new URL(first.response.headers.get('location'));
  const back = new URL((await w.mock.handle(new Request(to))).headers.get('location'));
  const landed = await w.browser.request(back.pathname + back.search);
  assert.equal(landed.response.status, 303);
  assert.equal(landed.response.headers.get('location'), '/permits/apply?type=parking');
  const cookies = landed.response.headers.getSetCookie();
  assert.match(cookies[0], /^__Host-login-gateway=[\w-]+; Path=\/; Max-Age=1800; HttpOnly; SameSite=Lax; Secure$/);
  assert.match(cookies[1], /^__Host-login-gateway-tx=; Path=\/; Max-Age=0;/);
  assert.ok(!cookies[0].includes('jordan'), 'nothing about the person is readable in the cookie');

  const d = await w.browser.request('/permits/apply?type=parking', { headers: { cookie: 'theme=dark' } });
  assert.ok(d.forward);
  assert.equal(d.forward.headers.get('cookie'), 'theme=dark');
  assert.deepEqual([d.forward.headers.get(HEADERS.user), d.forward.headers.get(HEADERS.email)], [null, null], 'plain headers are off unless asked for');
  const claims = await claimsOf(w, d);
  assert.equal(claims.sub, w.mock.sub(CLIENT, 'jordan'));
  assert.equal(claims.email, PEOPLE.jordan.email);
  assert.equal(claims.email_verified, true);
  assert.equal(claims.verified, false, 'a sign-in is not a verified identity, whoever the person is');
  assert.equal(claims.acr, AUTH_ONLY);
  assert.equal(claims.exp - claims.iat, 60);
  assert.equal(claims.attributes, undefined);
  assert.equal(d.forward.after.private, true);
});

test('the gateway proves who it is to Login.gov with its key, never a shared secret', async () => {
  const w = await world();
  await w.browser.open('/permits/apply');
  const post = w.asked.find((a) => a.method === 'POST');
  assert.equal(post.url, `${ISSUER}/api/openid_connect/token`);
  const form = new URLSearchParams(post.body);
  assert.deepEqual([...form.keys()].sort(), ['client_assertion', 'client_assertion_type', 'code', 'grant_type']);
  assert.equal(form.get('grant_type'), 'authorization_code');
  const [head, body] = form.get('client_assertion').split('.').slice(0, 2).map((p) => JSON.parse(new TextDecoder().decode(unb64u(p))));
  assert.equal(head.alg, 'RS256');
  assert.deepEqual([body.iss, body.sub, body.aud], [CLIENT, CLIENT, `${ISSUER}/api/openid_connect/token`]);
  assert.ok(body.exp - Math.floor(START / 1000) <= 300 && body.jti.length >= 22);
  assert.deepEqual(w.mock.seen.filter((s) => s.startsWith('GET /api')), ['GET /api/openid_connect/certs', 'GET /api/openid_connect/userinfo']);
});

// Refusing a sign-in that is not what it claims to be

test('a return from Login.gov that this browser did not start is refused', async () => {
  const w = await world();
  const victim = new Browser(w);
  const attacker = new Browser(w);
  const begun = await attacker.request('/permits/apply');
  const back = new URL((await w.mock.handle(new Request(new URL(begun.response.headers.get('location'))))).headers.get('location'));

  const stranger = await victim.request(back.pathname + back.search);
  assert.equal(stranger.response.status, 400, 'a sign-in link sent to someone else does not sign them in as the sender');
  assert.match(await text(stranger.response), /took too long/);

  await victim.request('/permits/apply');
  const mixed = await victim.request(back.pathname + back.search);
  assert.equal(mixed.response.status, 400);
  assert.match(await text(mixed.response), /did not start here/);
  assert.ok(!victim.jar.has('__Host-login-gateway'));
  assert.ok(!victim.jar.has('__Host-login-gateway-tx'), 'a failed return ends the attempt');
});

test('a sign-in must finish within ten minutes, and its code works once', async () => {
  const w = await world();
  const begun = await w.browser.request('/permits/apply');
  const back = new URL((await w.mock.handle(new Request(new URL(begun.response.headers.get('location'))))).headers.get('location'));
  w.clock.at += 11 * 60_000;
  assert.equal((await w.browser.request(back.pathname + back.search)).response.status, 400);

  const again = await world();
  const d = await again.browser.open('/permits/apply');
  assert.ok(d.forward);
  const replay = again.asked.filter((a) => a.url.includes('/token')).length;
  assert.equal(replay, 1);
});

test('choosing not to share, or leaving Login.gov, lands on a page that says so', async () => {
  const w = await world();
  w.mock.next.decline = true;
  const d = await w.browser.open('/permits/apply');
  assert.equal(d.response.status, 403);
  const words = await text(d.response);
  assert.match(words, /You were not signed in/);
  assert.match(words, /Sign in again/);
  assert.equal(w.browser.jar.size, 0);
});

test('an ID token is believed only if Login.gov signed it, for this site, for this sign-in, and it has not expired', async () => {
  const other = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const cases = {
    'signed by another key': (c) => [c, { key: other.privateKey }],
    'not signed at all': (c) => [c, { alg: 'none' }],
    'from another issuer': (c) => [{ ...c, iss: 'https://evil.example' }],
    'for another client': (c) => [{ ...c, aud: 'urn:gov:gsa:openidconnect.profiles:sp:sso:other:app' }],
    'for another sign-in': (c) => [{ ...c, nonce: 'n'.repeat(43) }],
    'with no nonce': ({ nonce, ...c }) => [c],
    expired: (c) => [{ ...c, exp: c.iat - 600 }],
    'dated in the future': (c) => [{ ...c, iat: c.iat + 3600, exp: c.exp + 3600 }],
    'for another code': (c) => [{ ...c, c_hash: 'AAAAAAAAAAAAAAAAAAAAAA' }],
    'for another access token': (c) => [{ ...c, at_hash: 'AAAAAAAAAAAAAAAAAAAAAA' }],
    'naming no one': ({ sub, ...c }) => [c],
  };
  for (const [name, change] of Object.entries(cases)) {
    const w = await world({
      tamper: async (request, answer, mock) => {
        if (!request.url.endsWith('/token')) return answer;
        const tokens = await answer.json();
        const claims = JSON.parse(new TextDecoder().decode(unb64u(tokens.id_token.split('.')[1])));
        const [changed, options] = change(claims);
        return Response.json({ ...tokens, id_token: await forge(mock, changed, options) });
      },
    });
    const d = await w.browser.open('/permits/apply');
    assert.equal(d.response?.status, 502, name);
    assert.match(await text(d.response), /You have not been signed in/, name);
    assert.ok(!w.browser.jar.has('__Host-login-gateway'), name);
  }
});

test('user info about someone else, or an answer that is not a token, signs no one in', async () => {
  const swapped = await world({ tamper: async (request, answer) => (request.url.endsWith('/userinfo') ? Response.json({ ...(await answer.json()), sub: 'someone-else' }) : answer) });
  assert.equal((await swapped.browser.open('/permits/apply')).response.status, 502);
  const empty = await world({ tamper: async (request, answer) => (request.url.endsWith('/token') ? Response.json({ token_type: 'Bearer' }) : answer) });
  assert.equal((await empty.browser.open('/permits/apply')).response.status, 502);
  const moved = await world({ tamper: async (request, answer) => (request.url.endsWith('/token') ? new Response(null, { status: 302, headers: { location: 'https://evil.example/token' } }) : answer) });
  assert.equal((await moved.browser.open('/permits/apply')).response.status, 502, 'a redirect from the token endpoint is not followed');
});

test('a discovery document that points somewhere else is not trusted', async () => {
  const w = await world({ tamper: async (request, answer) => (request.url.endsWith('/openid-configuration') ? Response.json({ ...(await answer.json()), token_endpoint: 'https://evil.example/token' }) : answer) });
  const d = await w.browser.request('/permits/apply');
  assert.equal(d.response.status, 502);
  assert.match(await text(d.response), /Nothing was sent/);
});

test('when Login.gov is not answering, people are told so and Login.gov is not asked again for every visitor', async () => {
  let down = true;
  const w = await world({ tamper: async (request, answer) => (down ? new Response('unavailable', { status: 503 }) : answer) });
  for (let i = 0; i < 5; i++) {
    const d = await new Browser(w).request('/permits/apply');
    assert.equal(d.response.status, 502);
    assert.match(await text(d.response), /Sign-in is not available right now/);
  }
  assert.equal(w.asked.length, 1, 'five visitors, one question');
  assert.ok((await w.browser.request('/about/hours')).forward, 'public pages stay up');
  down = false;
  w.clock.at += 6_000;
  assert.ok((await w.browser.open('/permits/apply')).forward, 'and it recovers by itself');
});

test('when Login.gov replaces its signing key, the next sign-in finds the new one', async () => {
  const w = await world();
  assert.ok((await w.browser.open('/permits/apply')).forward);
  await w.mock.rotate();
  w.clock.at += 5 * 60_000;
  const second = new Browser(w);
  assert.ok((await second.open('/permits/apply')).forward);
  assert.equal(w.mock.seen.filter((s) => s === 'GET /api/openid_connect/certs').length, 2);
});

// Verified identity

test('a page that needs a verified identity asks Login.gov for one, even of someone already signed in', async () => {
  const w = await world();
  w.mock.next.person = 'casey';
  await w.browser.open('/permits/apply');
  const stepped = await w.browser.request('/records/birth');
  assert.equal(stepped.response.status, 302);
  const q = new URL(stepped.response.headers.get('location')).searchParams;
  assert.equal(q.get('acr_values'), VERIFIED);
  assert.equal(q.get('scope'), 'openid email profile:verified_at');

  const d = await w.browser.open('/records/birth');
  assert.ok(d.forward);
  const claims = await claimsOf(w, d);
  assert.equal(claims.verified, true);
  assert.equal(claims.acr, VERIFIED);
  assert.equal(typeof claims.verified_at, 'number');
  assert.equal(claims.email, PEOPLE.casey.email);
  assert.ok((await w.browser.request('/permits/apply')).forward, 'a verified session also opens pages that need only a sign-in');
});

test('if Login.gov answers at a lower level than was asked for, the page stays shut', async () => {
  const w = await world();
  w.mock.next.downgrade = true;
  const d = await w.browser.open('/records/birth');
  assert.equal(d.response.status, 403);
  assert.match(await text(d.response), /needs a verified identity/);
  assert.ok(!w.browser.jar.has('__Host-login-gateway'));
});

test('a configuration that may not verify identity gets Login.gov\'s refusal, shown plainly', async () => {
  const w = await world({ client: { verification: false } });
  const d = await w.browser.open('/records/birth');
  assert.equal(d.response.status, 400);
  assert.match(await text(d.response), /Login.gov could not complete the sign-in/);
});

test('extra attributes are passed only when asked for, and the facial-match level can be required', async () => {
  const w = await world({ extra: { GATEWAY_VERIFIED_SCOPES: 'openid email profile:name profile:verified_at', GATEWAY_VERIFIED_ACR: 'urn:acr.login.gov:verified-facial-match-required' } });
  const begun = await w.browser.request('/records/birth');
  assert.equal(new URL(begun.response.headers.get('location')).searchParams.get('acr_values'), 'urn:acr.login.gov:verified-facial-match-required');
  const claims = await claimsOf(w, await w.browser.open('/records/birth'));
  assert.deepEqual(claims.attributes, { given_name: 'Jordan', family_name: 'Rivera' });
  assert.equal(claims.verified_at, PEOPLE.jordan.verifiedAt);
});

// The session

test('a session ends after thirty idle minutes or twelve hours, and is renewed while it is used', async () => {
  const w = await world();
  await w.browser.open('/permits/apply');
  assert.deepEqual((await w.browser.request('/permits/apply')).forward.after.cookies, [], 'not re-sealed on every request');
  w.clock.at += 2 * 60_000;
  const renewed = await w.browser.request('/permits/apply');
  assert.equal(renewed.forward.after.cookies.length, 1);
  assert.match(renewed.forward.after.cookies[0], /^__Host-login-gateway=[\w-]+; Path=\/; Max-Age=1800;/);

  w.clock.at += 31 * 60_000;
  assert.equal((await w.browser.request('/permits/apply')).response.status, 302, 'idle for longer than thirty minutes');

  const long = await world();
  await long.browser.open('/permits/apply');
  let last;
  for (let minutes = 20; minutes <= 11 * 60 + 40; minutes += 20) {
    long.clock.at += 20 * 60_000;
    last = await long.browser.request('/permits/apply');
    assert.ok(last.forward, `still signed in after ${minutes} minutes`);
  }
  assert.match(last.forward.after.cookies[0], /Max-Age=1200;/, 'the cookie is never kept past the twelve hours');
  long.clock.at += 21 * 60_000;
  assert.equal((await long.browser.request('/permits/apply')).response.status, 302, 'twelve hours after signing in, however active');
});

test('a cookie that was changed, made with another secret, or borrowed from a sign-in attempt is not a session', async () => {
  const w = await world();
  await w.browser.open('/permits/apply');
  const good = w.browser.jar.get('__Host-login-gateway');
  const flipped = good.slice(0, 30) + (good[30] === 'A' ? 'B' : 'A') + good.slice(31);
  const elsewhere = await world({ extra: { GATEWAY_SECRET: b64u(crypto.getRandomValues(new Uint8Array(32))) } });
  await elsewhere.browser.open('/permits/apply');
  const fresh = new Browser(w);
  await fresh.request('/permits/apply');
  for (const [name, value] of Object.entries({ flipped, 'another secret': elsewhere.browser.jar.get('__Host-login-gateway'), 'a sign-in attempt': fresh.jar.get('__Host-login-gateway-tx'), empty: '', junk: '!!!' })) {
    const b = new Browser(w);
    b.jar.set('__Host-login-gateway', value);
    assert.equal((await b.request('/permits/apply')).response?.status, 302, name);
  }
});

test('signing out clears the session and offers to sign out of Login.gov too', async () => {
  const w = await world();
  await w.browser.open('/permits/apply');
  const d = await w.browser.request('/_login/logout');
  assert.equal(d.response.status, 303);
  const to = new URL(d.response.headers.get('location'));
  assert.equal(to.origin + to.pathname, `${ISSUER}/openid_connect/logout`);
  assert.equal(to.searchParams.get('client_id'), CLIENT);
  assert.equal(to.searchParams.get('post_logout_redirect_uri'), `${SITE}/_login/signed-out`);
  assert.ok(to.searchParams.get('state').length >= 22);
  assert.equal(w.browser.jar.size, 0);
  const back = new URL((await w.mock.handle(new Request(to))).headers.get('location'));
  const page = await w.browser.request(back.pathname + back.search);
  assert.equal(page.response.status, 200);
  assert.match(await text(page.response), /You are signed out of www\.anytown\.example/);
  assert.equal((await w.browser.request('/permits/apply')).response.status, 302);
});

// The gateway's own addresses

test('/_login/session tells the page whether someone is signed in, for sites that cannot read a header', async () => {
  const w = await world();
  const out = await w.browser.request('/_login/session');
  assert.equal(out.response.status, 401);
  assert.deepEqual(await out.response.json(), { signed_in: false });
  await w.browser.open('/permits/apply');
  const d = await w.browser.request('/_login/session');
  assert.equal(d.response.headers.get('cache-control'), 'no-store');
  assert.equal(d.response.headers.get('access-control-allow-origin'), null, 'no other site may read it');
  assert.deepEqual(await d.response.json(), { signed_in: true, email: PEOPLE.jordan.email, verified: false, expires_at: Math.floor(START / 1000) + 1800 });
});

test('/_login/start signs in and comes back to a path on this site, and nowhere else', async () => {
  const w = await world();
  const where = async (to) => {
    const d = await new Browser(w).open(`/_login/start?to=${encodeURIComponent(to)}`);
    return d.forward ? 'forwarded' : d.response.headers.get('location');
  };
  for (const to of ['https://evil.example/', '//evil.example/', '/\\evil.example', 'javascript:alert(1)', '/_login/logout', '/_login/start?to=/']) {
    const b = new Browser(w);
    const begun = await b.request(`/_login/start?to=${encodeURIComponent(to)}`);
    const back = new URL((await w.mock.handle(new Request(new URL(begun.response.headers.get('location'))))).headers.get('location'));
    assert.equal((await b.request(back.pathname + back.search)).response.headers.get('location'), '/', to);
  }
  assert.equal(await where('/permits/apply?type=parking'), 'forwarded');
  const begun = await w.browser.request('/_login/start?to=%2Frecords%2Fbirth');
  assert.equal(new URL(begun.response.headers.get('location')).searchParams.get('acr_values'), VERIFIED, 'it asks for what the page it returns to needs');
  await w.browser.open('/permits/apply');
  const already = await w.browser.request('/_login/start?to=%2Fpermits%2Fapply');
  assert.deepEqual([already.response.status, already.response.headers.get('location')], [303, '/permits/apply']);
});

test('/_login/keys publishes the key a site checks the header with, and nothing else answers under /_login', async () => {
  const w = await world();
  const keys = await (await w.browser.request('/_login/keys')).response.json();
  assert.deepEqual(Object.keys(keys.keys[0]).sort(), ['alg', 'crv', 'kid', 'kty', 'use', 'x', 'y'], 'the public half only');
  const d = await w.browser.open('/permits/apply');
  const header = d.forward.headers.get(HEADERS.assertion);
  const check = (options) => verifyAssertion(header, { keys: keys.keys, issuer: SITE, audience: SITE, now: w.clock.at, ...options });
  assert.equal((await check()).email, PEOPLE.jordan.email);
  assert.equal(await check({ now: w.clock.at + 61_000 }), null, 'good for one minute');
  assert.equal(await check({ audience: 'https://other.example' }), null);
  assert.equal(await check({ issuer: 'https://other.example' }), null);
  assert.equal(await verifyAssertion(`${header.slice(0, -4)}AAAA`, { keys: keys.keys, issuer: SITE, audience: SITE, now: w.clock.at }), null);
  assert.equal(await verifyAssertion('not a token', { keys: keys.keys, issuer: SITE, audience: SITE }), null);
  for (const path of ['/_login', '/_login/', '/_login/admin', '/_LOGIN/callback/extra']) assert.equal((await w.browser.request(path)).response.status, 404, path);
  assert.equal((await w.browser.request('/_login/callback', { method: 'POST' })).response.status, 404);
});

test('another hostname is sent to the right one, and an address that could be read two ways is refused', async () => {
  const w = await world();
  const moved = await w.gateway.decide(new Request('https://anytown.example/permits/apply?x=1'));
  assert.deepEqual([moved.response.status, moved.response.headers.get('location')], [308, `${SITE}/permits/apply?x=1`]);
  assert.equal((await w.gateway.decide(new Request('https://anytown.example/permits/apply', { method: 'POST' }))).response.status, 421);
  assert.equal((await w.browser.request('/about%2f..%2frecords/birth')).response.status, 400);
});

test('plain headers and an origin token are there for a site that cannot check a signature, when asked for', async () => {
  const w = await world({ extra: { GATEWAY_PLAIN_HEADERS: '1', GATEWAY_ORIGIN_TOKEN: 'between-gateway-and-site' } });
  const d = await w.browser.open('/permits/apply', { headers: { 'login-gateway-origin-token': 'guess', 'login-gateway-email': 'mayor@anytown.example' } });
  assert.equal(d.forward.headers.get(HEADERS.user), w.mock.sub(CLIENT, 'jordan'));
  assert.equal(d.forward.headers.get(HEADERS.email), PEOPLE.jordan.email);
  assert.equal(d.forward.headers.get(HEADERS.verified), 'false');
  assert.equal(d.forward.headers.get(HEADERS.origin), 'between-gateway-and-site');
  const open = await w.browser.request('/about/hours', { headers: { 'login-gateway-email': 'mayor@anytown.example' } });
  assert.equal(open.forward.headers.get(HEADERS.email), null);
  assert.equal(open.forward.headers.get(HEADERS.origin), 'between-gateway-and-site', 'the site can still tell the request came through the gateway');
});

test('a page drawn for one person is never left for a shared cache to hand to the next', () => {
  const personal = { cookies: ['a=1; Path=/'], private: true };
  const bare = finish(new Headers({ 'content-type': 'text/html' }), personal);
  assert.equal(bare.get('cache-control'), 'private, no-store');
  assert.equal(bare.get('vary'), 'Cookie');
  assert.deepEqual(bare.getSetCookie(), ['a=1; Path=/']);
  assert.equal(finish(new Headers({ 'cache-control': 'public, max-age=3600', vary: 'Accept-Encoding' }), personal).get('cache-control'), 'private, no-store');
  assert.equal(finish(new Headers({ 'cache-control': 'public, max-age=3600', vary: 'Accept-Encoding' }), personal).get('vary'), 'Accept-Encoding, Cookie');
  assert.equal(finish(new Headers({ 'cache-control': 'private, max-age=60' }), personal).get('cache-control'), 'private, max-age=60', 'the site\'s own private rule is kept');
  const open = finish(new Headers({ 'cache-control': 'public, max-age=3600' }), { cookies: [], private: false });
  assert.deepEqual([open.get('cache-control'), open.get('vary')], ['public, max-age=3600', null]);
});

// The keys

test('the certificate it makes is one the Partner Portal\'s own tools can read', () => {
  const cert = new X509Certificate(KEYS.certificate);
  assert.equal(cert.subject, 'CN=Login.gov gateway');
  assert.equal(cert.issuer, cert.subject);
  assert.ok(cert.verify(cert.publicKey), 'signed by its own key');
  assert.ok(cert.checkPrivateKey(createPrivateKey(KEYS.clientKey)), 'matches the private key');
  assert.deepEqual([cert.publicKey.asymmetricKeyType, cert.publicKey.asymmetricKeyDetails.modulusLength], ['rsa', 2048]);
  assert.equal(Math.round((Date.parse(cert.validTo) - Date.parse(cert.validFrom)) / 86_400_000), 365);
  assert.ok(Date.parse(cert.validFrom) < START && START < Date.parse(cert.validTo));
  assert.equal(createPrivateKey(KEYS.assertionKey).asymmetricKeyDetails.namedCurve, 'prime256v1');
  assert.equal(unb64u(KEYS.secret).length, 32);

  let openssl;
  try {
    openssl = execFileSync('openssl', ['version'], { encoding: 'utf8' });
  } catch {
    return;
  }
  const dir = mkdtempSync(join(tmpdir(), 'gateway-'));
  writeFileSync(join(dir, 'certificate.pem'), KEYS.certificate);
  const shown = execFileSync('openssl', ['x509', '-in', join(dir, 'certificate.pem'), '-noout', '-subject', '-text'], { encoding: 'utf8' });
  assert.match(shown, /sha256WithRSAEncryption/, openssl);
  assert.match(shown, /Public-Key: \(2048 bit\)/);
  assert.match(shown, /Version: 3/);
});

test('a certificate dated past 2049 uses the four-digit year X.509 requires', async () => {
  const far = await makeKeys({ now: new Date('2049-06-01T00:00:00Z') });
  const cert = new X509Certificate(far.certificate);
  assert.equal(new Date(cert.validTo).getUTCFullYear(), 2050);
  assert.ok(cert.verify(cert.publicKey));
});

// The stand-in for Login.gov holds a gateway to the published rules

test('the mock refuses what Login.gov says it refuses', async () => {
  const w = await world();
  const ask = async (change) => {
    const q = new URLSearchParams({ acr_values: AUTH_ONLY, client_id: CLIENT, nonce: 'n'.repeat(22), prompt: 'select_account', redirect_uri: `${SITE}/_login/callback`, response_type: 'code', scope: 'openid email', state: 's'.repeat(22) });
    change(q);
    const answer = await w.mock.handle(new Request(`${ISSUER}/openid_connect/authorize?${q}`));
    return answer.status === 302 ? Object.fromEntries(new URL(answer.headers.get('location')).searchParams) : { status: answer.status, ...(await answer.json()) };
  };
  assert.ok((await ask(() => {})).code);
  assert.equal((await ask((q) => q.set('state', 'short'))).error_description, 'state must be at least 22 characters');
  assert.equal((await ask((q) => q.set('nonce', 'short'))).error_description, 'nonce must be at least 22 characters');
  assert.equal((await ask((q) => q.set('prompt', 'login'))).error_description, 'prompt must be select_account');
  assert.equal((await ask((q) => q.set('response_type', 'token'))).error_description, 'response_type must be code');
  assert.equal((await ask((q) => q.delete('acr_values'))).error_description, 'acr_values must name a type of service level');
  assert.equal((await ask((q) => q.set('scope', 'email'))).error_description, 'scope must include openid');
  assert.equal((await ask((q) => q.set('redirect_uri', 'https://evil.example/cb'))).status, 400, 'no redirect to an address that is not registered');
  assert.equal((await ask((q) => q.set('client_id', 'unknown'))).status, 400);

  const post = async (form) => (await w.mock.handle(new Request(`${ISSUER}/api/openid_connect/token`, { method: 'POST', body: new URLSearchParams(form) }))).json();
  assert.equal((await post({ grant_type: 'authorization_code', code: 'x', client_id: CLIENT, client_secret: 'hunter2' })).error_description, 'client_secret is not supported');
  await w.browser.open('/permits/apply');
  const used = new URLSearchParams(w.asked.find((a) => a.method === 'POST').body);
  assert.equal((await post(Object.fromEntries(used))).error_description, 'client_assertion was already used');
});

// Over HTTP, in front of a real server

function listen(server) {
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
}

test('as a reverse proxy: the site receives the request whole, with the header, and answers through the gateway', async (t) => {
  const site = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      res.writeHead(req.url === '/permits/missing' ? 404 : 200, { 'content-type': 'application/json', 'set-cookie': ['site_a=1; Path=/', 'site_b=2; Path=/'], 'cache-control': 'public, max-age=600', connection: 'close', 'x-site': 'anytown' });
      res.end(JSON.stringify({ method: req.method, url: req.url, headers: req.headers, body: Buffer.concat(chunks).toString('utf8') }));
    });
  });
  const front = http.createServer();
  const [sitePort, frontPort] = [await listen(site), await listen(front)];
  t.after(() => Promise.all([new Promise((r) => site.close(r)), new Promise((r) => front.close(r))]));
  const origin = `http://127.0.0.1:${frontPort}`;
  const mock = new MockLogin({ issuer: ISSUER, clients: { [CLIENT]: { certificate: KEYS.certificate, redirectUris: [`${origin}/_login/callback`], logoutUris: [`${origin}/_login/signed-out`], verification: true } } });
  const gateway = await createGateway(configFrom(env({ GATEWAY_PUBLIC_ORIGIN: origin, GATEWAY_ORIGIN: `http://127.0.0.1:${sitePort}`, GATEWAY_RULES: '/=public, /permits/*=signed-in' })), { fetcher: mock.fetch });
  const lines = [];
  front.on('request', handler(gateway, { log: (line) => lines.push(line) }));

  const jar = new Map();
  const call = async (path, init = {}) => {
    const headers = { accept: 'text/html', ...init.headers };
    if (jar.size) headers.cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
    const answer = await fetch(origin + path, { redirect: 'manual', ...init, headers });
    for (const line of answer.headers.getSetCookie()) {
      const [pair, ...attributes] = line.split(';');
      const [name, value] = [pair.slice(0, pair.indexOf('=')), pair.slice(pair.indexOf('=') + 1)];
      if (!value || attributes.some((a) => a.trim() === 'Max-Age=0')) jar.delete(name);
      else jar.set(name, value);
    }
    return answer;
  };

  const home = await call('/');
  assert.equal(home.status, 200);
  assert.equal(home.headers.get('cache-control'), 'public, max-age=600', 'a public page keeps the site\'s caching');
  assert.equal((await home.json()).headers[HEADERS.assertion], undefined);

  const begun = await call('/permits/apply?type=parking');
  assert.equal(begun.status, 302);
  assert.match(begun.headers.getSetCookie()[0], /^login-gateway-tx=[\w-]+; Path=\/; Max-Age=600; HttpOnly; SameSite=Lax$/, 'on this computer, over http, the cookie has no __Host- prefix and no Secure');
  const back = new URL((await mock.handle(new Request(begun.headers.get('location')))).headers.get('location'));
  const landed = await call(back.pathname + back.search);
  assert.deepEqual([landed.status, landed.headers.get('location')], [303, '/permits/apply?type=parking']);

  const body = 'plate=ABC+123&note=' + 'x'.repeat(70_000);
  const posted = await call('/permits/apply?type=parking', { method: 'POST', body, headers: { 'content-type': 'application/x-www-form-urlencoded', 'login-gateway-user': 'forged', 'x-forwarded-for': '203.0.113.9', cookie: 'ignored=1' } });
  assert.equal(posted.status, 200);
  assert.equal(posted.headers.get('cache-control'), 'private, no-store');
  assert.equal(posted.headers.get('x-site'), 'anytown');
  assert.deepEqual(posted.headers.getSetCookie(), ['site_a=1; Path=/', 'site_b=2; Path=/'], 'each of the site\'s cookies arrives as its own header');
  const seen = await posted.json();
  assert.deepEqual([seen.method, seen.url, seen.body.length], ['POST', '/permits/apply?type=parking', body.length]);
  assert.equal(seen.headers['login-gateway-user'], undefined);
  assert.equal(seen.headers.host, `127.0.0.1:${sitePort}`);
  assert.equal(seen.headers['x-forwarded-host'], `127.0.0.1:${frontPort}`);
  assert.equal(seen.headers['x-forwarded-proto'], 'http');
  assert.match(seen.headers['x-forwarded-for'], /^203\.0\.113\.9, /);
  assert.ok(!String(seen.headers.cookie).includes('login-gateway'), 'the sealed session never reaches the site');
  const claims = await verifyAssertion(seen.headers[HEADERS.assertion], { keys: gateway.jwks.keys, issuer: origin, audience: origin });
  assert.equal(claims.email, PEOPLE.jordan.email);

  assert.equal((await call('/permits/missing')).status, 404, 'the site\'s own errors pass through');
  const head = await call('/_login/signed-out', { method: 'HEAD' });
  assert.deepEqual([head.status, await head.text()], [200, '']);
  assert.ok(jar.has('login-gateway'), 'only /_login/logout signs anyone out');

  assert.ok(lines.includes('GET /_login/callback 303'));
  assert.ok(lines.every((line) => !line.includes('?') && !line.includes('code=') && !line.includes('@')), 'the log holds a method, a path and a status, never a code or a person');

  await new Promise((r) => site.close(r));
  site.closeAllConnections?.();
  assert.equal((await call('/permits/apply')).status, 502);
});

// As a Worker

test('as a Worker: the same decision, with fetch reaching the site', async (t) => {
  const mock = new MockLogin({ issuer: ISSUER, clients: { [CLIENT]: { certificate: KEYS.certificate, redirectUris: [`${SITE}/_login/callback`], logoutUris: [`${SITE}/_login/signed-out`], verification: true } } });
  const real = globalThis.fetch;
  const reached = [];
  globalThis.fetch = async (input, init) => {
    const request = input instanceof Request ? input : new Request(input, init);
    if (new URL(request.url).origin === ISSUER) return mock.handle(request);
    reached.push({ url: request.url, method: request.method, assertion: request.headers.get(HEADERS.assertion), forged: request.headers.get('login-gateway-user'), body: request.body ? await request.text() : null });
    return new Response('<h1>Permits</h1>', { status: 200, headers: { 'content-type': 'text/html', 'cache-control': 'public, max-age=600' } });
  };
  t.after(() => {
    globalThis.fetch = real;
  });
  const settings = env({ GATEWAY_RULES: '/=public, /permits/*=signed-in' });

  const home = await worker.fetch(new Request(`${SITE}/`, { headers: { accept: 'text/html' } }), settings);
  assert.deepEqual([home.status, home.headers.get('cache-control')], [200, 'public, max-age=600']);
  const begun = await worker.fetch(new Request(`${SITE}/permits/apply`, { headers: { accept: 'text/html' } }), settings);
  assert.equal(begun.status, 302);
  const tx = begun.headers.getSetCookie()[0].split(';')[0];
  const back = (await mock.handle(new Request(begun.headers.get('location')))).headers.get('location');
  const landed = await worker.fetch(new Request(back, { headers: { accept: 'text/html', cookie: tx } }), settings);
  assert.equal(landed.status, 303);
  const session = landed.headers.getSetCookie()[0].split(';')[0];

  const posted = await worker.fetch(new Request(`${SITE}/permits/apply`, { method: 'POST', body: 'plate=ABC123', headers: { cookie: session, 'login-gateway-user': 'forged', 'content-type': 'application/x-www-form-urlencoded' } }), settings);
  assert.equal(posted.status, 200);
  assert.equal(posted.headers.get('cache-control'), 'private, no-store');
  assert.equal(await posted.text(), '<h1>Permits</h1>');
  const last = reached.at(-1);
  assert.deepEqual([last.url, last.method, last.body, last.forged], [`${SITE}/permits/apply`, 'POST', 'plate=ABC123', null]);
  assert.ok(last.assertion);

  const elsewhere = await worker.fetch(new Request(`${SITE}/permits/apply?x=1`, { headers: { cookie: session } }), { ...settings });
  assert.equal(elsewhere.status, 200);

  const { default: unset } = await import('./worker.mjs?not-set-up');
  const broken = await unset.fetch(new Request(`${SITE}/`), { GATEWAY_PUBLIC_ORIGIN: SITE });
  assert.equal(broken.status, 500);
  assert.equal(await broken.text(), 'This site is not available right now.', 'a visitor is not shown which setting is missing');
});
