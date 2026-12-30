#!/usr/bin/env node
import { randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ACCOUNTS, AGENCIES, QUOTAS } from './directory.mjs';
import { CATEGORIES, makeReplyKey, makeSigningKey } from './envelope.mjs';
import { apnsFromEnv, sendApns, sendSimulator } from './native.mjs';
import { DOCUMENTS_LIMIT, Refused, Service } from './service.mjs';
import { makeVapid, pushHostAllowed, sendWebPush } from './webpush.mjs';

const LIMIT = 64 * 1024;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ico': 'image/x-icon' };
const here = fileURLToPath(new URL('.', import.meta.url)).replace(/\/$/, '');
const STATIC = { '/app/': join(here, '..', 'prototype'), '/sender/': join(here, '..', 'examples', 'agency-sender'), '/caseworker/': join(here, '..', 'examples', 'irs-caseworker'), '/notify/': here };
const SHARED = ['envelope.mjs', 'client.mjs'];

export async function loadKeys(dir) {
  const file = join(dir, 'keys.json');
  const kept = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
  if (kept && AGENCIES.every((a) => kept.agencies[a.id]?.reply)) return kept;
  const keys = kept ?? { secret: randomBytes(32).toString('base64url'), vapid: makeVapid(), agencies: {} };
  for (const a of AGENCIES) keys.agencies[a.id] ??= await makeSigningKey();
  for (const a of AGENCIES) keys.agencies[a.id].reply ??= await makeReplyKey();
  mkdirSync(dir, { recursive: true });
  writeFileSync(file, JSON.stringify(keys, null, 2), { mode: 0o600 });
  return keys;
}

export function pusher({ vapid, subject, origins = [], fetcher = fetch, apns = null, apnsSend = sendApns, simulator = null }) {
  return async (device, lock, notice) => {
    if (device.push?.kind === 'apns' && simulator && device.push.token === 'simulator') return sendSimulator({ lock, ...simulator });
    if (device.push?.kind === 'apns') return apns ? apnsSend({ token: device.push.token, lock, expiresAt: notice.expiresAt, config: apns }) : { ok: false };
    if (device.push?.kind !== 'webpush') return { ok: false };
    if (!pushHostAllowed(device.push.endpoint, origins)) return { ok: false, gone: true };
    const ttl = Math.max(0, Math.floor((notice.expiresAt - Date.now()) / 1000));
    return sendWebPush({ subscription: device.push, payload: JSON.stringify(lock), vapid, subject, ttl, urgency: lock.category === 'security' ? 'high' : 'normal', fetcher });
  };
}

function file(res, root, rest) {
  const path = normalize(join(root, rest.endsWith('/') || rest === '' ? `${rest}index.html` : rest));
  if (!path.startsWith(root + sep) || !existsSync(path) || !statSync(path).isFile()) return false;
  if (root === here && !SHARED.includes(rest)) return false;
  res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'cache-control': 'no-store', 'service-worker-allowed': '/' });
  res.end(readFileSync(path));
  return true;
}

export function handler({ service, keys, origins = [], demo = false, log = () => {} }) {
  const allowed = (origin) => !!origin && (origins.includes(origin) || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin));
  const routes = [
    ['GET', /^\/v1\/recipients\/([\w-]+)\/keys$/, 'agency', (who, m) => service.recipientKeys(who, m[1])],
    ['POST', /^\/v1\/notifications$/, 'agency', (who, m, body, req) => service.send(who, req.headers['idempotency-key'], body), 202],
    ['GET', /^\/v1\/notifications$/, 'agency', (who, m, body, req, query) => ({ notifications: service.list(who, Object.fromEntries(query)) })],
    ['GET', /^\/v1\/notifications\/(ntf_\w+)$/, 'agency', (who, m) => service.status(who, m[1])],
    ['DELETE', /^\/v1\/notifications\/(ntf_\w+)$/, 'agency', (who, m) => service.cancel(who, m[1])],
    ['GET', /^\/v1\/notifications\/(ntf_\w+)\/replies$/, 'agency', (who, m) => service.repliesFor(who, m[1])],
    ['PUT', /^\/v1\/webhook$/, 'agency', (who, m, body) => service.setWebhook(who, body?.url ?? null)],
    ['GET', /^\/v1\/reports$/, 'agency', (who) => service.reportsFor(who)],
    ['GET', /^\/v1\/audit$/, 'agency', (who) => ({ entries: service.auditFor(who) })],
    ['POST', /^\/v1\/devices$/, 'open', (who, m, body) => ({ ...service.enrol(body ?? {}), vapid_key: keys.vapid.publicKey }), 201],
    ['GET', /^\/v1\/device\/inbox$/, 'device', (who) => service.inbox(who)],
    ['POST', /^\/v1\/device\/notifications\/(ntf_\w+)\/ack$/, 'device', (who, m, body) => service.ack(who, m[1], body?.state)],
    ['POST', /^\/v1\/device\/notifications\/(ntf_\w+)\/reply$/, 'device', (who, m, body) => service.reply(who, m[1], body?.envelope), 201],
    ['POST', /^\/v1\/device\/notifications\/(ntf_\w+)\/report$/, 'device', (who, m, body) => service.report(who, m[1], body?.reason)],
    ['GET', /^\/v1\/device\/preferences$/, 'device', (who) => service.prefsOf(who.account)],
    ['PUT', /^\/v1\/device\/preferences$/, 'device', (who, m, body) => service.setPrefs(who, body)],
    ['PUT', /^\/v1\/device\/push$/, 'device', (who, m, body) => service.setPush(who, body?.push ?? null)],
    ['DELETE', /^\/v1\/device$/, 'device', (who) => service.unenrol(who)],
    ['GET', /^\/v1\/directory$/, 'open', () => ({ agencies: service.directory(), categories: CATEGORIES, quotas: QUOTAS, vapid_key: keys.vapid.publicKey, audience: service.audience })],
    ['GET', /^\/health$/, 'open', () => ({ ok: true, demo })],
  ];
  if (demo) {
    routes.push(['GET', /^\/demo\/agencies$/, 'open', () => ({
      agencies: AGENCIES.map((a) => ({ id: a.id, name: a.name, templates: a.templates, privateJwk: keys.agencies[a.id].privateJwk, replyPrivateJwk: keys.agencies[a.id].reply.privateJwk, recipients: ACCOUNTS.map((p) => ({ name: p.name, account: p.id, recipient: service.sub(a.id, p.id) })) })),
    })]);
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
    const limit = /\/reply$/.test(url.pathname) ? DOCUMENTS_LIMIT : LIMIT;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reply(413, { error: 'too_large', message: limit > LIMIT ? 'An answer is at most 2 MB' : 'A request is at most 64 KB' });
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      if (res.writableEnded) return;
      try {
        const [, pattern, kind, run, status = 200] = route;
        const who = kind === 'agency' ? service.authenticate(req.headers.authorization) : kind === 'device' ? service.device(req.headers.authorization) : null;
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

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.env.NOTIFY_DATA_DIR ?? join(here, '.data');
  const keys = await loadKeys(dir);
  const host = process.env.HOST ?? '127.0.0.1';
  const port = Number(process.env.PORT ?? 8793);
  const demo = process.env.NOTIFY_DEMO !== '0' && ['127.0.0.1', 'localhost', '::1'].includes(host);
  const trail = join(dir, 'audit.jsonl');
  const apns = apnsFromEnv(process.env, (f) => readFileSync(f, 'utf8'));
  const simulator = demo && process.env.NOTIFY_SIMULATOR && process.env.APNS_TOPIC ? { simulator: process.env.NOTIFY_SIMULATOR, topic: process.env.APNS_TOPIC } : null;
  const service = new Service({
    keys: Object.fromEntries(Object.entries(keys.agencies).map(([id, k]) => [id, k.jwk])),
    replyKeys: Object.fromEntries(Object.entries(keys.agencies).map(([id, k]) => [id, k.reply.jwk])),
    secret: keys.secret,
    audience: process.env.NOTIFY_AUDIENCE ?? 'login-notify',
    audit: (entry) => appendFileSync(trail, `${JSON.stringify(entry)}\n`),
    push: pusher({ vapid: keys.vapid, subject: process.env.NOTIFY_CONTACT ?? 'https://slavingia.github.io/gsa/', apns, simulator }),
    webhook: (url, body, signature) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'login-notify-signature': signature }, body, signal: AbortSignal.timeout(5000) }),
  });
  setInterval(() => service.tick().catch(() => {}), 1000).unref?.();
  const origins = (process.env.NOTIFY_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  createServer(handler({ service, keys, origins, demo, log: (line) => console.log(line) })).listen(port, host, () => {
    console.log(`Notification service on http://${host}:${port}${demo ? ' (demo: invented people and agencies, keys in .data/)' : ''}`);
    console.log(`  the app, connected:  http://${host}:${port}/`);
    console.log(`  an agency's sender:  http://${host}:${port}/sender/`);
    if (simulator) console.log(`  iPhone pushes: to simulator ${simulator.simulator} with xcrun simctl push`);
    else console.log(apns ? `  iPhone pushes: APNs ${apns.sandbox ? 'sandbox' : 'production'}, topic ${apns.topic}` : '  iPhone pushes: off (set APNS_KEY_FILE, APNS_KEY_ID, APNS_TEAM_ID, APNS_TOPIC)');
  });
}
