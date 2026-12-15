#!/usr/bin/env node
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';

import { checkOrigin, configFrom, Refused, signAnnexC, signOpenid4vp } from './sign.mjs';

const ROUTES = { '/sign/org-iso-mdoc': signAnnexC, '/sign/openid4vp': signOpenid4vp };
const LIMIT = 16 * 1024;

export function handler(config) {
  return (req, res) => {
    const origin = req.headers.origin;
    const reply = (status, body, allowed) => {
      const headers = { 'content-type': 'application/json', 'cache-control': 'no-store', vary: 'Origin' };
      if (allowed) Object.assign(headers, { 'access-control-allow-origin': origin, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '600' });
      res.writeHead(status, headers);
      res.end(JSON.stringify(body));
    };
    const path = (req.url ?? '').split('?')[0];
    if (req.method === 'GET' && path === '/health') return reply(200, { ok: true, annexC: !!config.apple, openid4vp: !!config.google });
    const route = ROUTES[path];
    if (!route) return reply(404, { error: 'Not found' });
    try {
      checkOrigin(config, origin);
    } catch (e) {
      return reply(e.status ?? 403, { error: e.message });
    }
    if (req.method === 'OPTIONS') return reply(204, {}, true);
    if (req.method !== 'POST') return reply(405, { error: 'POST only' }, true);
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > LIMIT) {
        reply(413, { error: 'Request too large' }, true);
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      if (res.writableEnded) return;
      try {
        reply(200, route(config, origin, JSON.parse(Buffer.concat(chunks).toString('utf8'))), true);
      } catch (e) {
        if (e instanceof Refused) reply(e.status, { error: e.message }, true);
        else if (e instanceof SyntaxError) reply(400, { error: 'The request is not JSON' }, true);
        else reply(500, { error: 'Could not sign' }, true);
      }
    });
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const config = configFrom(process.env);
  if (!config.origins.length) {
    console.error('Set READER_ORIGINS to the origins that may ask, such as https://example.gov');
    process.exit(1);
  }
  const port = Number(process.env.PORT ?? 8787);
  createServer(handler(config)).listen(port, process.env.HOST ?? '127.0.0.1', () => {
    console.log(`Reader signer on ${process.env.HOST ?? '127.0.0.1'}:${port} for ${config.origins.join(', ')} (Annex C ${config.apple ? 'ready' : 'not set up'}, OpenID4VP ${config.google ? 'ready' : 'not set up'})`);
  });
}
