#!/usr/bin/env node
import { createHash, generateKeyPairSync, randomBytes, timingSafeEqual } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { connect as connectHttp2 } from 'node:http2';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ACCOUNTS, AGENCIES, INTEGRATIONS, QUOTAS, STAFF, TRIAL } from './directory.mjs';
import { fcmAccess, sendApns, sendFcm } from './native.mjs';
import { CATEGORIES, makeSigningKey } from './envelope.mjs';
import { Refused, Service } from './service.mjs';
import { makeVapid, pushHostAllowed, sendWebPush } from './webpush.mjs';

const LIMIT = 64 * 1024;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ico': 'image/x-icon' };
const here = fileURLToPath(new URL('.', import.meta.url)).replace(/\/$/, '');
const STATIC = { '/app/': join(here, '..', 'prototype'), '/sender/': join(here, '..', 'examples', 'agency-sender'), '/console/': join(here, 'console'), '/notify/': here };
const SHARED = ['envelope.mjs', 'client.mjs'];

export async function loadKeys(dir) {
  const file = join(dir, 'keys.json');
  const keys = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { secret: randomBytes(32).toString('base64url'), vapid: makeVapid(), agencies: {} };
  const before = JSON.stringify(keys);
  for (const a of AGENCIES) keys.agencies[a.id] ??= await makeSigningKey();
  // An integration that has not turned notifications on has only what Login.gov holds for it: an RSA certificate.
  keys.integrations ??= {};
  for (const a of INTEGRATIONS) {
    keys.integrations[a.id] ??= generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
  }
  if (JSON.stringify(keys) !== before) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(file, JSON.stringify(keys, null, 2), { mode: 0o600 });
  }
  return keys;
}

/** What a Service needs from a key file. */
export const serviceKeys = (keys) => ({
  keys: Object.fromEntries(Object.entries(keys.agencies).map(([id, k]) => [id, k.jwk])),
  certs: Object.fromEntries(Object.entries(keys.integrations ?? {}).map(([id, k]) => [id, [k.publicKey]])),
  secret: keys.secret,
});

/** Apple and Google are used only when their credentials are named in the environment. Without them a native token gets no push. */
export function nativeConfig(env = process.env) {
  const config = {};
  if (env.NOTIFY_APNS_KEY_FILE && env.NOTIFY_APNS_KEY_ID && env.NOTIFY_APNS_TEAM_ID && env.NOTIFY_APNS_TOPIC) {
    config.apns = { key: readFileSync(env.NOTIFY_APNS_KEY_FILE, 'utf8'), keyId: env.NOTIFY_APNS_KEY_ID, teamId: env.NOTIFY_APNS_TEAM_ID, topic: env.NOTIFY_APNS_TOPIC, sandbox: env.NOTIFY_APNS_SANDBOX === '1' };
  }
  if (env.NOTIFY_FCM_SERVICE_ACCOUNT) {
    const account = JSON.parse(readFileSync(env.NOTIFY_FCM_SERVICE_ACCOUNT, 'utf8'));
    config.fcm = { project: account.project_id, account };
  }
  return config;
}

export function pusher({ vapid, subject, origins = [], fetcher = fetch, apns, fcm, connect = connectHttp2 }) {
  const access = fcm ? fcmAccess({ account: fcm.account, fetcher }) : null;
  return async (device, lock, notice) => {
    if (device.push?.kind === 'apns') return apns ? sendApns({ token: device.push.token, lock, expiresAt: notice.expiresAt, config: apns, connect }) : { ok: false };
    if (device.push?.kind === 'fcm') return fcm ? sendFcm({ token: device.push.token, lock, expiresAt: notice.expiresAt, config: fcm, access, fetcher }) : { ok: false };
    if (device.push?.kind !== 'webpush') return { ok: false };
    if (!pushHostAllowed(device.push.endpoint, origins)) return { ok: false, gone: true };
    const ttl = Math.max(0, Math.floor((notice.expiresAt - Date.now()) / 1000));
    return sendWebPush({ subscription: device.push, payload: JSON.stringify(lock), vapid, subject, ttl, urgency: lock.category === 'security' ? 'high' : 'normal', fetcher });
  };
}

/** Keep the service's state in one file, written whole and renamed into place, so a restart loses nothing. */
export function persistence(dir, service) {
  const file = join(dir, 'state.json');
  const trail = join(dir, 'audit.jsonl');
  mkdirSync(dir, { recursive: true });
  let restored = false;
  if (existsSync(file)) {
    const entries = existsSync(trail) ? readFileSync(trail, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
    restored = service.restore(JSON.parse(readFileSync(file, 'utf8')), entries);
  } else if (existsSync(trail)) renameSync(trail, join(dir, `audit-${Date.now()}.jsonl`));
  let last = '';
  const save = () => {
    const now = JSON.stringify(service.snapshot());
    if (now === last) return;
    writeFileSync(`${file}.tmp`, now, { mode: 0o600 });
    renameSync(`${file}.tmp`, file);
    last = now;
  };
  return { restored, save, audit: (entry) => appendFileSync(trail, `${JSON.stringify(entry)}\n`) };
}

function file(res, root, rest) {
  const path = normalize(join(root, rest.endsWith('/') || rest === '' ? `${rest}index.html` : rest));
  if (!path.startsWith(root + sep) || !existsSync(path) || !statSync(path).isFile()) return false;
  if (root === here && !SHARED.includes(rest)) return false;
  res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'cache-control': 'no-store', 'service-worker-allowed': '/' });
  res.end(readFileSync(path));
  return true;
}

export function handler({ service, keys, origins = [], demo = false, adminToken = null, log = () => {} }) {
  const allowed = (origin) => !!origin && (origins.includes(origin) || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin));
  const routes = [
    ['GET', /^\/v1\/service$/, 'integration', (who) => service.describe(who)],
    ['POST', /^\/v1\/service$/, 'integration', (who, m, body) => service.enable(who, body ?? {})],
    ['POST', /^\/v1\/keys$/, 'agency', (who, m, body) => service.addKey(who, body?.key), 201],
    ['DELETE', /^\/v1\/keys\/([\w-]{43})$/, 'agency', (who, m) => service.retireKey(who, m[1])],
    ['POST', /^\/v1\/templates$/, 'agency', (who, m, body) => service.proposeTemplate(who, body ?? {}), 201],
    ['PUT', /^\/v1\/test-recipients$/, 'agency', (who, m, body) => service.setTesters(who, body?.recipients)],
    ['POST', /^\/v1\/go-live$/, 'agency', (who, m, body) => service.requestLive(who, body ?? {})],
    ['GET', /^\/v1\/usage$/, 'agency', (who) => service.usageFor(who)],
    ['GET', /^\/admin\/v1\/queue$/, 'reviewer', () => service.queue()],
    ['POST', /^\/admin\/v1\/integrations\/([\w-]+)\/templates\/(tpl_\w+)$/, 'reviewer', (who, m, body) => service.decideTemplate(who, m[1], m[2], body ?? {})],
    ['POST', /^\/admin\/v1\/integrations\/([\w-]+)\/go-live$/, 'reviewer', (who, m, body) => service.decideLive(who, m[1], body ?? {})],
    ['POST', /^\/admin\/v1\/integrations\/([\w-]+)\/suspend$/, 'reviewer', (who, m, body) => service.suspend(who, m[1], body ?? {})],
    ['GET', /^\/v1\/recipients\/([\w-]+)\/keys$/, 'agency', (who, m) => service.recipientKeys(who, m[1])],
    ['POST', /^\/v1\/notifications$/, 'agency', (who, m, body, req) => service.send(who, req.headers['idempotency-key'], body), 202],
    ['GET', /^\/v1\/notifications$/, 'agency', (who, m, body, req, query) => ({ notifications: service.list(who, Object.fromEntries(query)) })],
    ['GET', /^\/v1\/notifications\/(ntf_\w+)$/, 'agency', (who, m) => service.status(who, m[1])],
    ['DELETE', /^\/v1\/notifications\/(ntf_\w+)$/, 'agency', (who, m) => service.cancel(who, m[1])],
    ['PUT', /^\/v1\/webhook$/, 'agency', (who, m, body) => service.setWebhook(who, body?.url ?? null)],
    ['GET', /^\/v1\/reports$/, 'agency', (who) => service.reportsFor(who)],
    ['GET', /^\/v1\/audit$/, 'agency', (who) => ({ entries: service.auditFor(who) })],
    ['POST', /^\/v1\/devices$/, 'open', (who, m, body) => ({ ...service.enrol(body ?? {}), vapid_key: keys.vapid.publicKey }), 201],
    ['GET', /^\/v1\/device\/inbox$/, 'device', (who) => service.inbox(who)],
    ['POST', /^\/v1\/device\/notifications\/(ntf_\w+)\/ack$/, 'device', (who, m, body) => service.ack(who, m[1], body?.state)],
    ['POST', /^\/v1\/device\/notifications\/(ntf_\w+)\/report$/, 'device', (who, m, body) => service.report(who, m[1], body?.reason)],
    ['GET', /^\/v1\/device\/preferences$/, 'device', (who) => service.prefsOf(who.account)],
    ['PUT', /^\/v1\/device\/preferences$/, 'device', (who, m, body) => service.setPrefs(who, body)],
    ['PUT', /^\/v1\/device\/push$/, 'device', (who, m, body) => service.setPush(who, body?.push ?? null)],
    ['DELETE', /^\/v1\/device$/, 'device', (who) => service.unenrol(who)],
    ['GET', /^\/v1\/directory$/, 'open', () => ({ agencies: service.directory(), categories: CATEGORIES, quotas: QUOTAS, vapid_key: keys.vapid.publicKey, audience: service.audience })],
    ['GET', /^\/health$/, 'open', () => ({ ok: true, demo })],
    ['GET', /^\/console\/api\/staff$/, 'open', () => ({ demo, staff: demo ? STAFF.map(({ id, name, email, reviewer }) => ({ id, name, email, reviewer: reviewer === true })) : [] })],
  ];
  // The console signs staff in with Login.gov. In the demo that step is acted: a session is handed to an invented person.
  const sessions = new Map();
  const hashed = (token) => createHash('sha256').update(token).digest('hex');
  const staffOf = (header) => {
    const token = /^Bearer (\S+)$/.exec(header ?? '')?.[1];
    const session = token && sessions.get(hashed(token));
    if (!session || session.until < service.now()) throw new Refused(401, 'no_session', 'Sign in to the console');
    return session.staff;
  };
  const reviewerOf = (header) => {
    const token = /^Bearer (\S+)$/.exec(header ?? '')?.[1] ?? '';
    if (adminToken && token.length === adminToken.length && timingSafeEqual(Buffer.from(token), Buffer.from(adminToken))) return 'token';
    const staff = staffOf(header);
    if (!staff.reviewer) throw new Refused(403, 'not_a_reviewer', 'Only a reviewer at Login.gov can do this');
    return staff.id;
  };
  const mine = (staff, id) => {
    if (!staff.integrations.includes(id)) throw new Refused(403, 'not_your_integration', 'You are not on this integration’s team');
    return service.integration(id);
  };
  const recipients = (a) => ACCOUNTS.map((p) => ({ name: p.name, account: p.id, recipient: service.sub(a.id, p.id) }));
  if (demo) {
    routes.push(
      ['GET', /^\/demo\/agencies$/, 'open', () => ({
        agencies: [...service.agencies.values()].filter((a) => a.enabled && keys.agencies[a.id]).map((a) => ({ id: a.id, name: a.name, templates: service.directory().find((d) => d.id === a.id)?.templates ?? {}, privateJwk: keys.agencies[a.id].privateJwk, recipients: recipients(a) })),
      })],
      ['POST', /^\/console\/api\/session$/, 'open', (who, m, body) => {
        const staff = STAFF.find((s) => s.id === body?.staff);
        if (!staff) throw new Refused(404, 'unknown_staff', 'No such person');
        const token = randomBytes(32).toString('base64url');
        sessions.set(hashed(token), { staff, until: service.now() + 8 * 3600000 });
        return { token, staff: { id: staff.id, name: staff.name, email: staff.email, reviewer: staff.reviewer === true }, integrations: staff.integrations.map((id) => ({ id, name: service.integration(id).name, enabled: service.integration(id).enabled, mode: service.integration(id).mode })) };
      }, 201],
      ['GET', /^\/console\/api\/integrations\/([\w-]+)$/, 'staff', (who, m) => {
        const a = mine(who, m[1]);
        // The sample people stand in for an agency's own list of who signed in. A real console would never show names.
        return { ...service.describe(a), usage: service.usageFor(a), reports: service.reportsFor(a).reports, audit: service.auditFor(a).slice(-50).reverse(), notifications: service.list(a, { limit: 25 }).reverse(), sample_recipients: recipients(a), trial: TRIAL, audience: service.audience };
      }],
      ['POST', /^\/console\/api\/integrations\/([\w-]+)\/enable$/, 'staff', (who, m) => service.enable(mine(who, m[1]))],
      ['POST', /^\/console\/api\/integrations\/([\w-]+)\/keys$/, 'staff', (who, m, body) => service.addKey(service.enabled(mine(who, m[1])), body?.key), 201],
      ['DELETE', /^\/console\/api\/integrations\/([\w-]+)\/keys\/([\w-]{43})$/, 'staff', (who, m) => service.retireKey(mine(who, m[1]), m[2])],
      ['POST', /^\/console\/api\/integrations\/([\w-]+)\/templates$/, 'staff', (who, m, body) => service.proposeTemplate(service.enabled(mine(who, m[1])), body ?? {}), 201],
      ['PUT', /^\/console\/api\/integrations\/([\w-]+)\/test-recipients$/, 'staff', (who, m, body) => service.setTesters(service.enabled(mine(who, m[1])), body?.recipients)],
      ['POST', /^\/console\/api\/integrations\/([\w-]+)\/go-live$/, 'staff', (who, m, body) => service.requestLive(service.enabled(mine(who, m[1])), body ?? {})],
      ['PUT', /^\/console\/api\/integrations\/([\w-]+)\/webhook$/, 'staff', (who, m, body) => service.setWebhook(service.enabled(mine(who, m[1])), body?.url ?? null)],
      ['GET', /^\/demo\/integrations$/, 'open', () => ({
        integrations: INTEGRATIONS.map((a) => ({ id: a.id, issuer: a.issuer, name: a.name, privateKeyPem: keys.integrations[a.id].privateKey, recipients: recipients(a) })),
      })],
    );
  }
  return (req, res) => {
    const url = new URL(req.url ?? '/', 'http://local');
    const origin = req.headers.origin;
    const cors = allowed(origin) ? { 'access-control-allow-origin': origin, 'access-control-allow-methods': 'GET, POST, PUT, DELETE', 'access-control-allow-headers': 'authorization, content-type, idempotency-key', 'access-control-max-age': '600' } : {};
    const reply = (status, body, extra = {}) => {
      res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', vary: 'Origin', ...cors, ...extra });
      res.end(JSON.stringify(body));
      log(`${req.method} ${url.pathname} ${status}`);
    };
    if (req.method === 'OPTIONS') return reply(204, {});
    if (req.method === 'GET' && url.pathname === '/') {
      res.writeHead(302, { location: `/app/?start=notices&notify=${encodeURIComponent(`http://${req.headers.host}`)}` });
      return res.end();
    }
    if (req.method === 'GET') {
      for (const [prefix, root] of Object.entries(STATIC)) {
        if (url.pathname.startsWith(prefix) && file(res, root, decodeURIComponent(url.pathname.slice(prefix.length)))) return;
      }
    }
    const route = routes.find(([method, pattern]) => method === req.method && pattern.test(url.pathname));
    if (!route) return reply(404, { error: 'not_found', message: 'No such route' });
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > LIMIT) {
        reply(413, { error: 'too_large', message: 'A request is at most 64 KB' });
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      if (res.writableEnded) return;
      try {
        const [, pattern, kind, run, status = 200] = route;
        const auth = req.headers.authorization;
        const who = kind === 'agency' ? service.enabled(service.authenticate(auth)) : kind === 'integration' ? service.authenticate(auth) : kind === 'device' ? service.device(auth) : kind === 'staff' ? staffOf(auth) : kind === 'reviewer' ? reviewerOf(auth) : null;
        const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : undefined;
        const answer = run(who, pattern.exec(url.pathname), body, req, url.searchParams);
        reply(answer?.replayed ? 200 : status, answer);
        service.tick().catch(() => {});
      } catch (e) {
        if (e instanceof Refused) reply(e.status, { error: e.code, message: e.message, ...e.extra }, e.extra?.retry_after ? { 'retry-after': String(e.extra.retry_after) } : {});
        else if (e instanceof SyntaxError) reply(400, { error: 'not_json', message: 'The request is not JSON' });
        else reply(500, { error: 'failed', message: 'The service could not answer' });
      }
    });
  };
}

/** Tell an agency about a change, trying again when its server is down or busy, as Notify.gov's callbacks did. */
export async function callWebhook(url, body, signature, { fetcher = fetch, waits = [1000, 5000, 30000] } = {}) {
  for (let attempt = 0; ; attempt++) {
    const response = await fetcher(url, { method: 'POST', headers: { 'content-type': 'application/json', 'login-notify-signature': signature }, body, signal: AbortSignal.timeout(5000) }).catch(() => null);
    if (response && response.status < 500 && response.status !== 429) return response.status;
    if (attempt >= waits.length) return response?.status ?? 0;
    await new Promise((r) => setTimeout(r, waits[attempt]));
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.env.NOTIFY_DATA_DIR ?? join(here, '.data');
  const keys = await loadKeys(dir);
  const host = process.env.HOST ?? '127.0.0.1';
  const port = Number(process.env.PORT ?? 8793);
  const demo = process.env.NOTIFY_DEMO !== '0' && ['127.0.0.1', 'localhost', '::1'].includes(host);
  const native = nativeConfig();
  let store = null;
  const service = new Service({
    ...serviceKeys(keys),
    audience: process.env.NOTIFY_AUDIENCE ?? 'login-notify',
    audit: (entry) => store?.audit(entry),
    push: pusher({ vapid: keys.vapid, subject: process.env.NOTIFY_CONTACT ?? 'https://slavingia.github.io/gsa/', ...native }),
    webhook: callWebhook,
  });
  store = persistence(dir, service);
  setInterval(() => service.tick().then(store.save).catch(() => {}), 1000).unref?.();
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => {
    store.save();
    process.exit(0);
  });
  const origins = (process.env.NOTIFY_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  createServer(handler({ service, keys, origins, demo, adminToken: process.env.NOTIFY_ADMIN_TOKEN || null, log: (line) => console.log(line) })).listen(port, host, () => {
    console.log(`Notification service on http://${host}:${port}${demo ? ' (demo: invented people and agencies, keys in .data/)' : ''}`);
    console.log(`  the app, connected:  http://${host}:${port}/`);
    console.log(`  an agency's sender:  http://${host}:${port}/sender/`);
    console.log(`  the agency console:  http://${host}:${port}/console/`);
    console.log(`  ${store.restored ? 'carried on from' : 'state is kept in'} ${join(dir, 'state.json')}; native push: ${Object.keys(native).join(' and ') || 'off (no Apple or Google credentials named)'}`);
  });
}
