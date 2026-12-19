#!/usr/bin/env node
import { randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ACCOUNTS, AGENCIES, LIMITS, REASONS, STANDING } from './forms.mjs';
import { makeSigningKey } from './keys.mjs';
import { Refused, Service } from './service.mjs';

const LIMIT = 16 * 1024;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const here = fileURLToPath(new URL('.', import.meta.url)).replace(/\/$/, '');
const STATIC = { '/representative/': join(here, '..', 'examples', 'representative'), '/agency/': join(here, '..', 'examples', 'agency-record'), '/person/': join(here, 'person'), '/delegate/': here };
const SHARED = ['keys.mjs', 'client.mjs', 'page.css', 'page.mjs'];
const LOCAL = /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/;

export async function loadKeys(dir) {
  const file = join(dir, 'keys.json');
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  const keys = { secret: randomBytes(32).toString('base64url'), login: await makeSigningKey(), agencies: {} };
  for (const a of AGENCIES) keys.agencies[a.id] = await makeSigningKey();
  mkdirSync(dir, { recursive: true });
  writeFileSync(file, JSON.stringify(keys, null, 2), { mode: 0o600 });
  return keys;
}

/** The invented agencies list the invented representatives, as each would do itself through the API. */
export function seed(service) {
  for (const { agency, account, forms, organization } of STANDING) service.setStanding(service.agencies.get(agency), service.sub(agency, account), { forms, organization });
}

function file(res, root, rest) {
  const path = normalize(join(root, rest.endsWith('/') || rest === '' ? `${rest}index.html` : rest));
  if (!path.startsWith(root + sep) || !existsSync(path) || !statSync(path).isFile()) return false;
  if (root === here && !SHARED.includes(rest)) return false;
  res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
  res.end(readFileSync(path));
  return true;
}

export function handler({ service, keys, origins = [], demo = false, log = () => {} }) {
  const allowed = (origin) => !!origin && (origins.includes(origin) || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin));
  const routes = [
    ['GET', /^\/v1\/standing$/, 'agency', (who) => ({ listed: service.standingFor(who) })],
    ['PUT', /^\/v1\/standing\/([\w-]+)$/, 'agency', (who, m, body) => service.setStanding(who, m[1], body)],
    ['GET', /^\/v1\/appointments$/, 'agency', (who, m, body, query) => ({ appointments: service.appointmentsFor(who, Object.fromEntries(query)) })],
    ['GET', /^\/v1\/appointments\/(apt_\w+)$/, 'agency', (who, m) => service.agencyView(service.owned(who, m[1]))],
    ['POST', /^\/v1\/appointments\/(apt_\w+)\/record$/, 'agency', (who, m, body) => service.record(who, m[1], body)],
    ['POST', /^\/v1\/appointments\/(apt_\w+)\/refuse$/, 'agency', (who, m, body) => service.refuse(who, m[1], body)],
    ['POST', /^\/v1\/appointments\/(apt_\w+)\/end$/, 'agency', (who, m, body) => service.endByAgency(who, m[1], body)],
    ['POST', /^\/v1\/appointments\/(apt_\w+)\/acting$/, 'agency', (who, m, body) => service.acting(who, m[1], body)],
    ['GET', /^\/v1\/audit$/, 'agency', (who) => ({ entries: service.auditFor(who) })],
    ['GET', /^\/v1\/me$/, 'person', (who) => service.me(who)],
    ['POST', /^\/v1\/requests$/, 'person', (who, m, body) => service.start(who, body), 201],
    ['POST', /^\/v1\/requests\/open$/, 'person', (who, m, body) => service.open(who, body?.code)],
    ['POST', /^\/v1\/requests\/(req_\w+)\/approve$/, 'person', (who, m, body) => service.approve(who, m[1], body), 201],
    ['POST', /^\/v1\/requests\/(req_\w+)\/accept$/, 'person', (who, m, body) => service.accept(who, m[1], body), 201],
    ['POST', /^\/v1\/requests\/(req_\w+)\/decline$/, 'person', (who, m) => service.decline(who, m[1])],
    ['POST', /^\/v1\/requests\/(req_\w+)\/report$/, 'person', (who, m) => service.report(who, m[1])],
    ['DELETE', /^\/v1\/requests\/(req_\w+)$/, 'person', (who, m) => service.cancel(who, m[1])],
    ['GET', /^\/v1\/me\/requests$/, 'person', (who) => ({ requests: service.requestsOf(who) })],
    ['GET', /^\/v1\/me\/appointments$/, 'person', (who) => service.appointmentsOf(who)],
    ['DELETE', /^\/v1\/me\/appointments\/(apt_\w+)$/, 'person', (who, m) => service.end(who, m[1])],
    ['GET', /^\/v1\/forms$/, 'open', () => ({ agencies: service.directory(), reasons: REASONS, limits: LIMITS, audience: service.audience })],
    ['GET', /^\/v1\/keys$/, 'open', () => ({ issuer: service.issuer, keys: [{ ...service.jwk, alg: 'ES256', use: 'sig' }] })],
    ['GET', /^\/health$/, 'open', () => ({ ok: true, demo })],
  ];
  if (demo) {
    // Only on this computer: the demo signs in as an invented person, and plays the invented agencies with keys made on first run.
    routes.push(['POST', /^\/demo\/sessions$/, 'demo', (who, m, body) => service.signIn(body?.account), 201]);
    routes.push(['GET', /^\/demo\/setup$/, 'demo', () => ({
      people: ACCOUNTS,
      agencies: AGENCIES.map((a) => ({ id: a.id, name: a.name, privateJwk: keys.agencies[a.id].privateJwk, people: ACCOUNTS.map((p) => ({ account: p.id, name: p.name, sub: service.sub(a.id, p.id) })) })),
    })]);
  }
  const answer = (req, res) => {
    const url = new URL(req.url ?? '/', 'http://local');
    const origin = req.headers.origin;
    const cors = allowed(origin) ? { 'access-control-allow-origin': origin, 'access-control-allow-methods': 'GET, POST, PUT, DELETE', 'access-control-allow-headers': 'authorization, content-type', 'access-control-max-age': '600' } : {};
    const reply = (status, body, extra = {}) => {
      res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', vary: 'Origin', ...cors, ...extra });
      res.end(JSON.stringify(body));
      log(`${req.method} ${url.pathname} ${status}`);
    };
    if (req.method === 'OPTIONS') return reply(204, {});
    if (req.method === 'GET' && url.pathname === '/') {
      res.writeHead(302, { location: '/representative/' });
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
        reply(413, { error: 'too_large', message: 'A request is at most 16 KB' });
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      if (res.writableEnded) return;
      try {
        const [, pattern, kind, run, status = 200] = route;
        // A page on another site that points its own name at this computer still sends its own name here.
        if (kind === 'demo' && !LOCAL.test(req.headers.host ?? '')) throw new Refused(404, 'not_found', 'No such route');
        const who = kind === 'agency' ? service.authenticate(req.headers.authorization) : kind === 'person' ? service.session(req.headers.authorization) : null;
        const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : undefined;
        reply(status, run(who, pattern.exec(url.pathname), body, url.searchParams));
      } catch (e) {
        if (e instanceof Refused) reply(e.status, { error: e.code, message: e.message, ...e.extra }, e.extra?.retry_after ? { 'retry-after': String(e.extra.retry_after) } : {});
        else if (e instanceof SyntaxError) reply(400, { error: 'not_json', message: 'The request is not JSON' });
        else reply(500, { error: 'failed', message: 'The service could not answer' });
      }
    });
  };
  // The routes, so a test can hold docs/delegation/openapi.yaml to them.
  return Object.assign(answer, { routes: routes.map(([method, pattern]) => ({ method, pattern })) });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.env.DELEGATE_DATA_DIR ?? join(here, '.data');
  const keys = await loadKeys(dir);
  const host = process.env.HOST ?? '127.0.0.1';
  const port = Number(process.env.PORT ?? 8794);
  const demo = process.env.DELEGATE_DEMO !== '0' && ['127.0.0.1', 'localhost', '::1'].includes(host);
  const trail = join(dir, 'audit.jsonl');
  const service = new Service({
    keys: Object.fromEntries(Object.entries(keys.agencies).map(([id, k]) => [id, k.jwk])),
    signing: keys.login,
    secret: keys.secret,
    audience: process.env.DELEGATE_AUDIENCE ?? 'login-delegate',
    audit: (entry) => appendFileSync(trail, `${JSON.stringify(entry)}\n`),
  });
  if (demo) seed(service);
  setInterval(() => service.tick(), 60000).unref?.();
  const origins = (process.env.DELEGATE_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  createServer(handler({ service, keys, origins, demo, log: (line) => console.log(line) })).listen(port, host, () => {
    console.log(`Appointments on http://${host}:${port}${demo ? ' (demo: invented people and agencies, keys in .data/)' : ''}`);
    console.log(`  a representative asks:   http://${host}:${port}/representative/`);
    console.log(`  the person answers:      http://${host}:${port}/person/`);
    console.log(`  the agency records it:   http://${host}:${port}/agency/`);
  });
}
