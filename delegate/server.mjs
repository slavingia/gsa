#!/usr/bin/env node
import { randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { nodeCrypto } from './crypto.node.mjs';
import { AGENCIES } from './forms.mjs';
import { makeSigningKey } from './keys.mjs';
import { answer, routesOf, seed } from './routes.mjs';
import { Service } from './service.mjs';

export { seed };

const LIMIT = 16 * 1024;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const here = fileURLToPath(new URL('.', import.meta.url)).replace(/\/$/, '');
// The pages are served where they sit in the repository, so the links between them are the same here as on a static host.
const STATIC = {
  '/examples/representative/': join(here, '..', 'examples', 'representative'),
  '/examples/agency-record/': join(here, '..', 'examples', 'agency-record'),
  '/examples/agency-site/': join(here, '..', 'examples', 'agency-site'),
  // The serif America's name is drawn in, for America's own button on these pages.
  '/assets/fonts/': join(here, '..', 'assets', 'fonts'),
  '/delegate/person/': join(here, 'person'),
  '/delegate/': here,
};
// Of the service's own folder, only what a page needs when a service is running. The rest is for a static host, where the page runs the service itself.
const SHARED = ['index.html', 'keys.mjs', 'client.mjs', 'page.css', 'page.mjs'];
// A page asks this file where the service is. In the repository it says there is none. Here there is one, at this address.
const WHERE = '/delegate/where.mjs';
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

/** The service as Node runs it: Node's own crypto, and the keys `loadKeys` made. */
export const serviceFor = (keys, options = {}) => new Service({ keys: Object.fromEntries(Object.entries(keys.agencies).map(([id, k]) => [id, k.jwk])), signing: keys.login, secret: keys.secret, crypto: nodeCrypto(keys.login), ...options });

function file(res, root, rest) {
  const name = rest.endsWith('/') || rest === '' ? `${rest}index.html` : rest;
  const path = normalize(join(root, name));
  if (!path.startsWith(root + sep) || !existsSync(path) || !statSync(path).isFile()) return false;
  if (root === here && !SHARED.includes(name)) return false;
  res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
  res.end(readFileSync(path));
  return true;
}

export function handler({ service, keys, origins = [], demo = false, log = () => {} }) {
  const allowed = (origin) => !!origin && (origins.includes(origin) || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin));
  const routes = routesOf({ service, keys, demo });
  const respond = (req, res) => {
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
      res.writeHead(302, { location: '/examples/representative/' });
      return res.end();
    }
    if (req.method === 'GET' && url.pathname === WHERE) {
      res.writeHead(200, { 'content-type': 'text/javascript', 'cache-control': 'no-store' });
      return res.end('// Answered by server.mjs. A service is running, at the address this page came from.\nexport const service = \'\';\n');
    }
    if (req.method === 'GET') {
      for (const [prefix, root] of Object.entries(STATIC)) {
        if (url.pathname.startsWith(prefix) && file(res, root, decodeURIComponent(url.pathname.slice(prefix.length)))) return;
      }
    }
    if (!routes.some(([method, pattern]) => method === req.method && pattern.test(url.pathname))) return reply(404, { error: 'not_found', message: 'No such route' });
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > LIMIT) {
        reply(413, { error: 'too_large', message: 'A request is at most 16 KB' });
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', async () => {
      if (res.writableEnded) return;
      try {
        const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : undefined;
        // A page on another site that points its own name at this computer still sends its own name here, and gets no demo.
        const said = await answer(routes, service, { method: req.method, path: url.pathname, query: url.searchParams, authorization: req.headers.authorization, body, local: LOCAL.test(req.headers.host ?? '') });
        reply(said.status, said.body, said.retry ? { 'retry-after': String(said.retry) } : {});
      } catch (e) {
        if (e instanceof SyntaxError) reply(400, { error: 'not_json', message: 'The request is not JSON' });
        else reply(500, { error: 'failed', message: 'The service could not answer' });
      }
    });
  };
  // The routes, so a test can hold docs/delegation/openapi.yaml to them.
  return Object.assign(respond, { routes: routes.map(([method, pattern]) => ({ method, pattern })) });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.env.DELEGATE_DATA_DIR ?? join(here, '.data');
  const keys = await loadKeys(dir);
  const host = process.env.HOST ?? '127.0.0.1';
  const port = Number(process.env.PORT ?? 8794);
  const demo = process.env.DELEGATE_DEMO !== '0' && ['127.0.0.1', 'localhost', '::1'].includes(host);
  const trail = join(dir, 'audit.jsonl');
  const service = serviceFor(keys, { audience: process.env.DELEGATE_AUDIENCE ?? 'login-delegate', audit: (entry) => appendFileSync(trail, `${JSON.stringify(entry)}\n`) });
  if (demo) seed(service);
  setInterval(() => service.tick(), 60000).unref?.();
  const origins = (process.env.DELEGATE_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  createServer(handler({ service, keys, origins, demo, log: (line) => console.log(line) })).listen(port, host, () => {
    const at = `http://${host}:${port}`;
    console.log(`Appointments on ${at}${demo ? ' (demo: invented people and agencies, keys in .data/)' : ''}`);
    console.log(`  a representative asks:   ${at}/examples/representative/`);
    console.log(`  the person answers:      ${at}/delegate/person/`);
    console.log(`  the agency records it:   ${at}/examples/agency-record/`);
    console.log(`  acting at the agency:    ${at}/examples/agency-site/`);
  });
}
