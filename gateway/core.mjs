// Puts Login.gov sign-in in front of a site without changing the site. This file is the whole decision: given a
// request, either answer it (a redirect to Login.gov, the return from it, a small page) or say how to pass it on.
// It uses only fetch and Web Crypto, so the same file runs in Node and in a Workers-style runtime.

export const PREFIX = '/_login';
export const HEADERS = { assertion: 'login-gateway-assertion', user: 'login-gateway-user', email: 'login-gateway-email', verified: 'login-gateway-verified', origin: 'login-gateway-origin-token' };
export const LEVELS = ['public', 'signed-in', 'verified'];
export const AUTH_ONLY = 'urn:acr.login.gov:auth-only';
export const VERIFIED_ACRS = ['urn:acr.login.gov:verified', 'urn:acr.login.gov:verified-facial-match-required', 'urn:acr.login.gov:verified-facial-match-preferred'];
// Every scope Login.gov documents except the Social Security number. A number that rides in a header on every
// request to a site is one log line away from a breach, so the gateway will not ask for it.
export const SCOPES = ['openid', 'address', 'email', 'all_emails', 'locale', 'phone', 'profile:birthdate', 'profile:name', 'profile:verified_at', 'profile', 'x509', 'x509:issuer', 'x509:presented', 'x509:subject'];
const EXTRAS = ['all_emails', 'locale', 'given_name', 'family_name', 'birthdate', 'address', 'phone', 'phone_verified'];
const SESSION = 'login-gateway';
const TX = 'login-gateway-tx';
const TX_SECONDS = 600;
const ASSERTION_SECONDS = 60;

export class ConfigError extends Error {}

const enc = new TextEncoder();
const dec = new TextDecoder();
const seconds = (ms) => Math.floor(ms / 1000);

export function b64u(bytes) {
  let s = '';
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function unb64u(text) {
  const s = atob(String(text).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

const random = (n) => b64u(crypto.getRandomValues(new Uint8Array(n)));
const sha256 = async (text) => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(text)));
const json = (text) => JSON.parse(dec.decode(unb64u(text)));
const pemBody = (pem) => unb64u(String(pem).replace(/-----[^-]+-----/g, '').replace(/\s+/g, '').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''));

function same(a, b) {
  const x = enc.encode(String(a));
  const y = enc.encode(String(b));
  let diff = x.length ^ y.length;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i % (y.length || 1)];
  return diff === 0;
}

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function local(url) {
  return url.protocol === 'http:' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1');
}

function originOf(value, name) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new ConfigError(`${name} must be a URL such as https://www.example.gov`);
  }
  if (url.protocol !== 'https:' && !local(url)) throw new ConfigError(`${name} must use https`);
  if (url.pathname !== '/' || url.search || url.hash || url.username) throw new ConfigError(`${name} must be an origin with no path`);
  return url.origin;
}

export function parseRules(text = '') {
  const rules = [];
  for (const part of String(text).split(/[,\n]/)) {
    const entry = part.trim();
    if (!entry) continue;
    const at = entry.lastIndexOf('=');
    const pattern = at < 0 ? '' : entry.slice(0, at).trim().toLowerCase();
    const level = at < 0 ? '' : entry.slice(at + 1).trim();
    if (!pattern.startsWith('/') || /[\s?#*]/.test(pattern.replace(/\/\*$/, '/'))) throw new ConfigError(`Rule "${entry}" needs a path such as /apply or /apply/*`);
    if (!LEVELS.includes(level)) throw new ConfigError(`Rule "${entry}" needs one of: ${LEVELS.join(', ')}`);
    const prefix = pattern.endsWith('/*');
    const path = prefix ? pattern.slice(0, -2) : pattern.length > 1 ? pattern.replace(/\/+$/, '') : pattern;
    if (path === PREFIX || path.startsWith(`${PREFIX}/`)) throw new ConfigError(`${PREFIX} belongs to the gateway and cannot have a rule`);
    rules.push({ path, prefix, level });
  }
  return rules;
}

// The path rules are matched on. A gateway and the server behind it can read the same address differently: one
// folds case, another drops ";parameters" or a trailing dot. Each difference is a way to reach a protected page
// through a rule meant for a public one. So matching uses the reading that protects the most, and anything that
// cannot be read one way is refused.
export function safePath(pathname) {
  if (/%2f|%5c|%2e|%00|\\/i.test(pathname)) return null;
  let path;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (/[\\\0]/.test(path) || path.split('/').includes('..')) return null;
  path = path
    .split('/')
    .map((segment) => segment.replace(/;.*$/, '').replace(/[. ]+$/, ''))
    .join('/')
    .replace(/\/{2,}/g, '/')
    .toLowerCase();
  if (!path.startsWith('/')) path = `/${path}`;
  return path.length > 1 ? path.replace(/\/+$/, '') || '/' : path;
}

export function levelFor(config, path) {
  let best = null;
  for (const rule of config.rules) {
    const hit = rule.prefix ? path === rule.path || path.startsWith(`${rule.path}/`) || rule.path === '' : path === rule.path;
    if (!hit) continue;
    if (!best || rule.path.length > best.path.length || (rule.path.length === best.path.length && !rule.prefix)) best = rule;
  }
  return best ? best.level : config.defaultLevel;
}

function scopes(text, name) {
  const list = String(text).split(/\s+/).filter(Boolean);
  if (!list.includes('openid')) throw new ConfigError(`${name} must include openid`);
  for (const s of list) {
    if (s === 'social_security_number') throw new ConfigError('The gateway does not ask for Social Security numbers');
    if (!SCOPES.includes(s)) throw new ConfigError(`${name} has a scope Login.gov does not document: ${s}`);
  }
  return [...new Set(list)].join(' ');
}

export function configFrom(env, read) {
  const value = (name) => {
    if (env[name]) return String(env[name]);
    const file = env[`${name}_FILE`];
    if (file && read) return read(file);
    return undefined;
  };
  const need = (name, why) => {
    const v = value(name);
    if (!v) throw new ConfigError(`Set ${name}: ${why}`);
    return v;
  };
  const publicOrigin = originOf(need('GATEWAY_PUBLIC_ORIGIN', "the site's own address, such as https://www.example.gov"), 'GATEWAY_PUBLIC_ORIGIN');
  const issuer = originOf(env.GATEWAY_ISSUER || 'https://idp.int.identitysandbox.gov', 'GATEWAY_ISSUER');
  let secret;
  try {
    secret = unb64u(need('GATEWAY_SECRET', '32 random bytes, base64url, that seal the session cookie').trim());
  } catch (e) {
    if (e instanceof ConfigError) throw e;
    throw new ConfigError('GATEWAY_SECRET must be base64url');
  }
  if (secret.length < 32) throw new ConfigError('GATEWAY_SECRET must be at least 32 bytes');
  const defaultLevel = env.GATEWAY_DEFAULT || 'signed-in';
  if (!LEVELS.includes(defaultLevel)) throw new ConfigError(`GATEWAY_DEFAULT must be one of: ${LEVELS.join(', ')}`);
  const verifiedAcr = env.GATEWAY_VERIFIED_ACR || VERIFIED_ACRS[0];
  if (!VERIFIED_ACRS.includes(verifiedAcr)) throw new ConfigError(`GATEWAY_VERIFIED_ACR must be one of: ${VERIFIED_ACRS.join(', ')}`);
  const number = (name, fallback, min, max) => {
    const n = env[name] === undefined || env[name] === '' ? fallback : Number(env[name]);
    if (!Number.isFinite(n) || n < min || n > max) throw new ConfigError(`${name} must be between ${min} and ${max}`);
    return n;
  };
  const origin = env.GATEWAY_ORIGIN ? originOf(env.GATEWAY_ORIGIN, 'GATEWAY_ORIGIN') : undefined;
  if (origin === publicOrigin) throw new ConfigError('GATEWAY_ORIGIN is the server behind the gateway and cannot be the public address');
  // The day the site is down, a second server can take its place behind the same gate. A person turns this on: a switch
  // that turned itself on when the site stopped answering would be one an attacker could press.
  const standby = env.GATEWAY_STANDBY === '1';
  const standbyOrigin = env.GATEWAY_STANDBY_ORIGIN ? originOf(env.GATEWAY_STANDBY_ORIGIN, 'GATEWAY_STANDBY_ORIGIN') : undefined;
  if (standby && !standbyOrigin) throw new ConfigError('Set GATEWAY_STANDBY_ORIGIN: the server that takes the place of the site while GATEWAY_STANDBY is on');
  if (standbyOrigin && (standbyOrigin === publicOrigin || standbyOrigin === origin)) throw new ConfigError('GATEWAY_STANDBY_ORIGIN must be a server of its own');
  const standbyRules = parseRules(env.GATEWAY_STANDBY_RULES);
  const after = env.GATEWAY_SESSIONS_AFTER ? Date.parse(env.GATEWAY_SESSIONS_AFTER) : 0;
  if (!Number.isFinite(after)) throw new ConfigError('GATEWAY_SESSIONS_AFTER must be a time such as 2026-12-31T15:00:00Z');
  return {
    publicOrigin,
    issuer,
    clientId: need('GATEWAY_CLIENT_ID', 'the issuer of the configuration in the Login.gov Partner Portal'),
    clientKey: need('GATEWAY_CLIENT_KEY', 'the private key (PKCS#8 PEM) whose certificate is in the Partner Portal'),
    assertionKey: need('GATEWAY_ASSERTION_KEY', 'a P-256 private key (PKCS#8 PEM) that signs what the site is told'),
    secret,
    rules: standby ? standbyRules : parseRules(env.GATEWAY_RULES),
    defaultLevel,
    scopes: scopes(env.GATEWAY_SCOPES || 'openid email', 'GATEWAY_SCOPES'),
    verifiedScopes: scopes(env.GATEWAY_VERIFIED_SCOPES || 'openid email profile:verified_at', 'GATEWAY_VERIFIED_SCOPES'),
    verifiedAcr,
    sessionSeconds: Math.round(number('GATEWAY_SESSION_HOURS', 12, 0.01, 720) * 3600),
    idleSeconds: Math.round(number('GATEWAY_IDLE_MINUTES', 30, 1, 43200) * 60),
    siteName: env.GATEWAY_SITE_NAME || new URL(publicOrigin).host,
    // The backup gets a header of its own and none of the site's secrets, so nothing it is sent opens the site.
    audience: standby ? `${publicOrigin}/standby` : env.GATEWAY_AUDIENCE || publicOrigin,
    plainHeaders: env.GATEWAY_PLAIN_HEADERS === '1',
    originToken: (standby ? env.GATEWAY_STANDBY_ORIGIN_TOKEN : env.GATEWAY_ORIGIN_TOKEN) || undefined,
    origin: standby ? standbyOrigin : origin,
    standby,
    sessionsAfter: Math.ceil(after / 1000),
    preserveHost: env.GATEWAY_PRESERVE_HOST === '1',
  };
}

async function sealer(secret, info) {
  const base = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode(info) }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  return {
    async seal(value) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(info) }, key, enc.encode(JSON.stringify(value))));
      const out = new Uint8Array(12 + sealed.length);
      out.set(iv);
      out.set(sealed, 12);
      return b64u(out);
    },
    async open(text) {
      try {
        const raw = unb64u(text);
        if (raw.length < 29) return null;
        const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.subarray(0, 12), additionalData: enc.encode(info) }, key, raw.subarray(12));
        return JSON.parse(dec.decode(plain));
      } catch {
        return null;
      }
    },
  };
}

function parseCookies(header) {
  const out = {};
  for (const part of String(header ?? '').split(';')) {
    const at = part.indexOf('=');
    if (at < 0) continue;
    const name = part.slice(0, at).trim();
    if (name && !(name in out)) out[name] = part.slice(at + 1).trim();
  }
  return out;
}

async function signJwt(key, algorithm, header, payload) {
  const input = `${b64u(enc.encode(JSON.stringify(header)))}.${b64u(enc.encode(JSON.stringify(payload)))}`;
  return `${input}.${b64u(await crypto.subtle.sign(algorithm, key, enc.encode(input)))}`;
}

async function halfHash(text) {
  return b64u((await sha256(text)).subarray(0, 16));
}

export async function createGateway(config, { fetcher = (...a) => fetch(...a), now = () => Date.now() } = {}) {
  const insecure = local(new URL(config.publicOrigin));
  // __Host- ties a cookie to this exact host over https and keeps a sibling subdomain from setting it. A browser
  // will not accept that prefix over plain http, so the demo on this computer goes without it.
  const names = { session: insecure ? SESSION : `__Host-${SESSION}`, tx: insecure ? TX : `__Host-${TX}` };
  const redirectUri = `${config.publicOrigin}${PREFIX}/callback`;
  const signedOutUri = `${config.publicOrigin}${PREFIX}/signed-out`;

  let clientKey;
  try {
    clientKey = await crypto.subtle.importKey('pkcs8', pemBody(config.clientKey), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  } catch {
    throw new ConfigError('GATEWAY_CLIENT_KEY must be an RSA private key in PKCS#8 PEM');
  }
  if (clientKey.algorithm.modulusLength < 2048) throw new ConfigError('GATEWAY_CLIENT_KEY must be at least 2048 bits, as Login.gov requires');

  let assertionKey;
  let publicJwk;
  try {
    const der = pemBody(config.assertionKey);
    const jwk = await crypto.subtle.exportKey('jwk', await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']));
    assertionKey = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
    const kid = b64u(await sha256(`{"crv":"P-256","kty":"EC","x":"${jwk.x}","y":"${jwk.y}"}`));
    publicJwk = { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y, kid, use: 'sig', alg: 'ES256' };
  } catch {
    throw new ConfigError('GATEWAY_ASSERTION_KEY must be a P-256 private key in PKCS#8 PEM');
  }

  const sessions = await sealer(config.secret, 'login-gateway session v1');
  const transactions = await sealer(config.secret, 'login-gateway sign-in v1');

  const cookie = (name, value, maxAge) => `${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${insecure ? '' : '; Secure'}`;
  const clear = (name) => cookie(name, '', 0);

  async function idp(url, init = {}) {
    const response = await fetcher(url, { redirect: 'manual', signal: AbortSignal.timeout(10_000), ...init });
    if (response.status !== 200) throw new Error(`Login.gov answered ${response.status}`);
    return response.json();
  }

  let metadata;
  let failed;
  async function discovery() {
    if (metadata && now() - metadata.at < 3_600_000) return metadata.value;
    // When Login.gov is not answering, every visitor would otherwise ask it again. Wait a few seconds between tries.
    if (failed && now() - failed.at < 5_000) throw failed.error;
    try {
      const value = await idp(`${config.issuer}/.well-known/openid-configuration`);
      if (value.issuer !== config.issuer) throw new Error('The discovery document names another issuer');
      for (const name of ['authorization_endpoint', 'token_endpoint', 'userinfo_endpoint', 'jwks_uri', 'end_session_endpoint']) {
        if (typeof value[name] !== 'string' || new URL(value[name]).origin !== config.issuer) throw new Error(`The discovery document's ${name} is not at the issuer`);
      }
      metadata = { at: now(), value };
      failed = undefined;
      return value;
    } catch (error) {
      failed = { at: now(), error };
      throw error;
    }
  }

  let keys;
  async function idpKey(kid) {
    const load = async () => {
      const { keys: list } = await idp((await discovery()).jwks_uri);
      keys = { at: now(), list: Array.isArray(list) ? list : [] };
    };
    if (!keys || now() - keys.at > 600_000) await load();
    const find = () => keys.list.filter((k) => k.kty === 'RSA' && (!k.use || k.use === 'sig') && (kid ? k.kid === kid : true));
    let found = find();
    // Login.gov rotates its signing key. An unknown key ID is a reason to look once more, not to fail.
    if (!found.length && now() - keys.at > 60_000) {
      await load();
      found = find();
    }
    if (found.length !== 1) throw new Error('No Login.gov signing key matches the ID token');
    return crypto.subtle.importKey('jwk', { kty: 'RSA', n: found[0].n, e: found[0].e }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  }

  async function verifyIdToken(token, { nonce, code, accessToken }) {
    const parts = String(token).split('.');
    if (parts.length !== 3) throw new Error('The ID token is not a JWT');
    const header = json(parts[0]);
    if (header.alg !== 'RS256') throw new Error('The ID token is not signed with RS256');
    const key = await idpKey(header.kid);
    if (!(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, unb64u(parts[2]), enc.encode(`${parts[0]}.${parts[1]}`)))) throw new Error('The ID token signature does not verify');
    const claims = json(parts[1]);
    const at = seconds(now());
    if (claims.iss !== config.issuer) throw new Error('The ID token is from another issuer');
    if (!(Array.isArray(claims.aud) ? claims.aud : [claims.aud]).includes(config.clientId)) throw new Error('The ID token is for another client');
    if (typeof claims.exp !== 'number' || claims.exp < at - 60) throw new Error('The ID token has expired');
    if (typeof claims.iat === 'number' && claims.iat > at + 300) throw new Error('The ID token is dated in the future');
    if (typeof claims.nonce !== 'string' || !same(claims.nonce, nonce)) throw new Error('The ID token is for another sign-in');
    if (typeof claims.sub !== 'string' || !claims.sub) throw new Error('The ID token names no one');
    if (claims.c_hash !== undefined && !same(claims.c_hash, await halfHash(code))) throw new Error('The ID token does not match the code');
    if (claims.at_hash !== undefined && !same(claims.at_hash, await halfHash(accessToken))) throw new Error('The ID token does not match the access token');
    return claims;
  }

  async function exchange(code) {
    const meta = await discovery();
    const at = seconds(now());
    const assertion = await signJwt(clientKey, 'RSASSA-PKCS1-v1_5', { alg: 'RS256', typ: 'JWT' }, { iss: config.clientId, sub: config.clientId, aud: meta.token_endpoint, jti: random(24), iat: at, exp: at + 120 });
    const body = new URLSearchParams({ client_assertion: assertion, client_assertion_type: 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer', code, grant_type: 'authorization_code' });
    const tokens = await idp(meta.token_endpoint, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' }, body: body.toString() });
    if (typeof tokens.id_token !== 'string' || typeof tokens.access_token !== 'string') throw new Error('Login.gov returned no tokens');
    if (String(tokens.token_type).toLowerCase() !== 'bearer') throw new Error('Login.gov returned a token type the gateway does not know');
    return tokens;
  }

  async function readSession(cookies) {
    const session = cookies[names.session] ? await sessions.open(cookies[names.session]) : null;
    if (!session || typeof session.sub !== 'string') return null;
    const at = seconds(now());
    if (at - session.iat > config.sessionSeconds || at - session.seen > config.idleSeconds || session.iat > at + 60 || session.iat < config.sessionsAfter) return null;
    return session;
  }

  async function sessionCookie(session) {
    const left = Math.min(config.idleSeconds, config.sessionSeconds - (seconds(now()) - session.iat));
    return cookie(names.session, await sessions.seal(session), Math.max(1, left));
  }

  const meets = (session, level) => level === 'public' || (!!session && (level !== 'verified' || session.v === true));

  function page(status, title, lines, actions = [], cookies = []) {
    const links = actions.map(([href, label]) => `<p><a href="${escapeHtml(href)}">${escapeHtml(label)}</a></p>`).join('');
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${escapeHtml(title)}</title><style>body{font:1.06rem/1.5 system-ui,sans-serif;max-width:34rem;margin:15vh auto;padding:0 1.25rem;color:#1b1b1b}h1{font-size:1.6rem;line-height:1.2}a{color:#005ea2}</style></head><body><main><h1>${escapeHtml(title)}</h1>${lines.map((l) => `<p>${escapeHtml(l)}</p>`).join('')}${links}</main></body></html>`;
    const headers = new Headers({ 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'", 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' });
    for (const c of cookies) headers.append('set-cookie', c);
    return new Response(html, { status, headers });
  }

  function redirect(status, location, cookies = []) {
    const headers = new Headers({ location: String(location), 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' });
    for (const c of cookies) headers.append('set-cookie', c);
    return new Response(null, { status, headers });
  }

  const data = (status, body, extra = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'x-content-type-options': 'nosniff', 'cache-control': 'no-store', ...extra } });

  // Where a person goes back to after signing in: a path on this site and nothing else.
  function returnPath(value) {
    const to = String(value ?? '/');
    if (!to.startsWith('/') || to.startsWith('//') || /[\\\r\n\0]/.test(to)) return '/';
    try {
      const url = new URL(to, config.publicOrigin);
      if (url.origin !== config.publicOrigin || url.pathname === PREFIX || url.pathname.startsWith(`${PREFIX}/`)) return '/';
      return `${url.pathname}${url.search}`;
    } catch {
      return '/';
    }
  }

  async function begin(to, level) {
    let meta;
    try {
      meta = await discovery();
    } catch {
      return page(502, 'Sign-in is not available right now', ['Login.gov could not be reached. Nothing was sent. Please try again in a few minutes.'], [[to, 'Try again']]);
    }
    const state = random(32);
    const nonce = random(32);
    const acr = level === 'verified' ? config.verifiedAcr : AUTH_ONLY;
    const location = new URL(meta.authorization_endpoint);
    location.search = new URLSearchParams({ acr_values: acr, client_id: config.clientId, nonce, prompt: 'select_account', redirect_uri: redirectUri, response_type: 'code', scope: level === 'verified' ? config.verifiedScopes : config.scopes, state }).toString();
    return redirect(302, location, [cookie(names.tx, await transactions.seal({ s: state, n: nonce, to, level, iat: seconds(now()) }), TX_SECONDS)]);
  }

  async function callback(url, cookies) {
    const tx = cookies[names.tx] ? await transactions.open(cookies[names.tx]) : null;
    const done = [clear(names.tx)];
    const again = [[`${PREFIX}/start?to=${encodeURIComponent(tx?.to ?? '/')}`, 'Sign in again']];
    if (!tx || seconds(now()) - tx.iat > TX_SECONDS) return page(400, 'That sign-in took too long', ['For your security a sign-in has to finish within ten minutes, in the browser it started in.'], again, done);
    if (!same(url.searchParams.get('state') ?? '', tx.s)) return page(400, 'That sign-in did not start here', ['This page was opened with a sign-in this browser did not begin. Nothing was signed in.'], again, done);
    if (url.searchParams.get('error')) {
      const declined = url.searchParams.get('error') === 'access_denied';
      return page(declined ? 403 : 400, 'You were not signed in', [declined ? 'You left Login.gov before finishing, or chose not to share your information with this site.' : 'Login.gov could not complete the sign-in.'], again, done);
    }
    const code = url.searchParams.get('code');
    if (!code) return page(400, 'You were not signed in', ['Login.gov sent back no sign-in code.'], again, done);
    let claims;
    let info;
    try {
      const tokens = await exchange(code);
      claims = await verifyIdToken(tokens.id_token, { nonce: tx.n, code, accessToken: tokens.access_token });
      info = await idp((await discovery()).userinfo_endpoint, { headers: { authorization: `Bearer ${tokens.access_token}`, accept: 'application/json' } });
      if (info.sub !== claims.sub) throw new Error('The user info is about someone else');
    } catch {
      return page(502, 'Sign-in could not be completed', ['Login.gov and this site could not confirm the sign-in. You have not been signed in.'], again, done);
    }
    const verified = VERIFIED_ACRS.includes(claims.acr);
    if (tx.level === 'verified' && !verified) return page(403, 'This page needs a verified identity', ['You are signed in to Login.gov, but your identity was not verified, so this page cannot open.'], again, done);
    const at = seconds(now());
    const extras = {};
    for (const name of EXTRAS) if (info[name] !== undefined && info[name] !== null) extras[name] = info[name];
    const session = { sub: claims.sub, email: typeof info.email === 'string' ? info.email : null, ev: info.email_verified === true, acr: claims.acr, v: verified, vat: typeof info.verified_at === 'number' ? info.verified_at : null, at: typeof info.auth_time === 'number' ? info.auth_time : at, x: Object.keys(extras).length ? extras : undefined, iat: at, seen: at };
    return redirect(303, returnPath(tx.to), [await sessionCookie(session), ...done]);
  }

  async function assertion(session) {
    const at = seconds(now());
    const claims = { iss: config.publicOrigin, aud: config.audience, sub: session.sub, email: session.email, email_verified: session.ev, verified: session.v, acr: session.acr, auth_time: session.at, iat: at, exp: at + ASSERTION_SECONDS };
    if (session.vat) claims.verified_at = session.vat;
    if (session.x) claims.attributes = session.x;
    return signJwt(assertionKey, { name: 'ECDSA', hash: 'SHA-256' }, { alg: 'ES256', typ: 'JWT', kid: publicJwk.kid }, claims);
  }

  async function own(request, url, path, cookies) {
    const read = request.method === 'GET' || request.method === 'HEAD';
    const route = path.slice(PREFIX.length);
    if (route === '/keys' && read) return data(200, { keys: [publicJwk] }, { 'cache-control': 'public, max-age=300' });
    if (route === '/callback' && read) return callback(url, cookies);
    if (route === '/start' && read) {
      const to = returnPath(url.searchParams.get('to'));
      const level = levelFor(config, safePath(new URL(to, config.publicOrigin).pathname) ?? '/');
      const session = await readSession(cookies);
      if (meets(session, level === 'public' ? 'signed-in' : level)) return redirect(303, to);
      return begin(to, level === 'verified' ? 'verified' : 'signed-in');
    }
    if (route === '/session' && read) {
      const session = await readSession(cookies);
      if (!session) return data(401, { signed_in: false });
      return data(200, { signed_in: true, email: session.email, verified: session.v, expires_at: Math.min(session.iat + config.sessionSeconds, session.seen + config.idleSeconds) });
    }
    if (route === '/logout' && (read || request.method === 'POST')) {
      const gone = [clear(names.session), clear(names.tx)];
      try {
        const location = new URL((await discovery()).end_session_endpoint);
        location.search = new URLSearchParams({ client_id: config.clientId, post_logout_redirect_uri: signedOutUri, state: random(32) }).toString();
        return redirect(303, location, gone);
      } catch {
        return redirect(303, signedOutUri, gone);
      }
    }
    if (route === '/signed-out' && read) {
      const home = levelFor(config, '/') === 'public' ? [['/', 'Go to the home page']] : [];
      return page(200, `You are signed out of ${config.siteName}`, ['If Login.gov asked whether to sign out there too and you said yes, you are signed out of Login.gov as well. Other sites you opened with Login.gov may still be signed in.'], [...home, [`${PREFIX}/start?to=%2F`, 'Sign in again']]);
    }
    return page(404, 'Page not found', ['There is nothing at this address.']);
  }

  // Either { response } or { forward: { headers, after } }, where headers are what the site behind should receive
  // and after says what to add to its answer.
  async function decide(request) {
    const url = new URL(request.url);
    if (url.origin !== config.publicOrigin) {
      if (request.method === 'GET' || request.method === 'HEAD') return { response: redirect(308, `${config.publicOrigin}${url.pathname}${url.search}`) };
      return { response: page(421, 'This address is not served here', [`Use ${config.publicOrigin} instead.`]) };
    }
    const path = safePath(url.pathname);
    if (path === null) return { response: page(400, 'That address cannot be opened', ['It contains characters this site does not accept.']) };
    const cookies = parseCookies(request.headers.get('cookie'));
    if (path === PREFIX || path.startsWith(`${PREFIX}/`)) return { response: await own(request, url, path, cookies) };

    const level = levelFor(config, path);
    const session = await readSession(cookies);
    if (!meets(session, level)) {
      const to = returnPath(`${url.pathname}${url.search}`);
      const navigation = (request.method === 'GET' || request.method === 'HEAD') && (request.headers.get('accept') ?? 'text/html').includes('text/html');
      if (navigation) return { response: await begin(to, level) };
      // Redirecting a form post or a script's request would drop what it carried, so say so instead.
      return { response: page(401, 'Sign in to continue', ['This page needs you to sign in with Login.gov first.'], [[`${PREFIX}/start?to=${encodeURIComponent(to)}`, 'Sign in with Login.gov']]) };
    }

    const headers = new Headers(request.headers);
    // Nothing a visitor sends may look like the gateway's word.
    for (const name of [...headers.keys()]) if (name.toLowerCase().startsWith('login-gateway-')) headers.delete(name);
    const rest = String(request.headers.get('cookie') ?? '').split(';').map((c) => c.trim()).filter((c) => c && ![names.session, names.tx, `__Host-${SESSION}`, `__Host-${TX}`, SESSION, TX].includes(c.split('=')[0].trim()));
    if (rest.length) headers.set('cookie', rest.join('; '));
    else headers.delete('cookie');
    if (config.originToken) headers.set(HEADERS.origin, config.originToken);

    const after = { cookies: [], private: false };
    // A public page is the same for everyone, so it is told nothing about who is looking and can be cached.
    if (session && level !== 'public') {
      headers.set(HEADERS.assertion, await assertion(session));
      if (config.plainHeaders) {
        headers.set(HEADERS.user, session.sub);
        headers.set(HEADERS.verified, session.v ? 'true' : 'false');
        if (session.email && /^[\x21-\x7e]+$/.test(session.email)) headers.set(HEADERS.email, session.email);
      }
      after.private = true;
      const at = seconds(now());
      if (at - session.seen > 60) after.cookies.push(await sessionCookie({ ...session, seen: at }));
    }
    return { forward: { headers, after, level } };
  }

  return { decide, config, jwks: { keys: [publicJwk] }, cookieNames: names };
}

// What an answer from the site needs before it goes back to the browser.
export function finish(headers, after) {
  for (const c of after.cookies) headers.append('set-cookie', c);
  if (after.private) {
    const current = headers.get('cache-control') ?? '';
    // A page drawn for one person must never be handed to the next by a shared cache.
    if (!/\b(private|no-store)\b/i.test(current)) headers.set('cache-control', 'private, no-store');
    const vary = headers.get('vary');
    if (!vary) headers.set('vary', 'Cookie');
    else if (vary.trim() !== '*' && !/\bcookie\b/i.test(vary)) headers.set('vary', `${vary}, Cookie`);
  }
  return headers;
}

// For the site behind the gateway: check the header it was sent. Fetch the keys from /_login/keys.
export async function verifyAssertion(token, { keys, issuer, audience, now = Date.now() }) {
  const parts = String(token ?? '').split('.');
  if (parts.length !== 3) return null;
  try {
    const header = json(parts[0]);
    if (header.alg !== 'ES256') return null;
    const jwk = keys.find((k) => k.kid === header.kid && k.kty === 'EC' && k.crv === 'P-256');
    if (!jwk) return null;
    const key = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    if (!(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, unb64u(parts[2]), enc.encode(`${parts[0]}.${parts[1]}`)))) return null;
    const claims = json(parts[1]);
    const at = seconds(now);
    if (claims.iss !== issuer || claims.aud !== audience) return null;
    if (typeof claims.exp !== 'number' || claims.exp < at || typeof claims.iat !== 'number' || claims.iat > at + 30) return null;
    return claims;
  } catch {
    return null;
  }
}
