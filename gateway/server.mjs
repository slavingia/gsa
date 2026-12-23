#!/usr/bin/env node
// The gateway as a reverse proxy in Node: it listens where the site used to, asks core.mjs what to do with each
// request, and passes the ones that may go through to the server behind it.
import { readFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { fileURLToPath } from 'node:url';

import { ConfigError, configFrom, createGateway, finish } from './core.mjs';

const HOP = ['connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization', 'proxy-connection', 'te', 'trailer', 'transfer-encoding', 'upgrade'];

function fromRaw(raw) {
  const headers = new Headers();
  for (let i = 0; i < raw.length; i += 2) {
    try {
      headers.append(raw[i], raw[i + 1]);
    } catch {
      // A header the platform will not carry is dropped, not passed on unchecked.
    }
  }
  return headers;
}

function write(res, status, headers, body) {
  const cookies = headers.getSetCookie();
  const out = {};
  for (const [name, value] of headers) if (name !== 'set-cookie') out[name] = value;
  if (cookies.length) out['set-cookie'] = cookies;
  res.writeHead(status, out);
  if (body === undefined) return;
  res.end(body);
}

export function handler(gateway, { log = () => {}, timeout = 30_000 } = {}) {
  const { config } = gateway;
  if (!config.origin) throw new ConfigError('Set GATEWAY_ORIGIN: the server behind the gateway, such as http://127.0.0.1:8080');
  const upstream = new URL(config.origin);
  const client = upstream.protocol === 'https:' ? https : http;
  const publicUrl = new URL(config.publicOrigin);

  return async (req, res) => {
    // A path and a status, never a query: the return from Login.gov carries a sign-in code in its query.
    const said = (status) => log(`${req.method} ${(req.url ?? '').split('?')[0]} ${status}`);
    const plain = (status, text) => {
      if (res.headersSent) return res.destroy();
      res.writeHead(status, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
      res.end(req.method === 'HEAD' ? undefined : text);
      said(status);
    };
    if (!req.url?.startsWith('/')) return plain(400, 'That address cannot be opened.');

    let decision;
    try {
      decision = await gateway.decide(new Request(`${config.publicOrigin}${req.url}`, { method: req.method, headers: fromRaw(req.rawHeaders) }));
    } catch (e) {
      if (e instanceof TypeError) return plain(405, 'That kind of request is not accepted here.');
      return plain(500, 'The gateway could not handle that request.');
    }

    if (decision.response) {
      const body = req.method === 'HEAD' ? undefined : Buffer.from(await decision.response.arrayBuffer());
      write(res, decision.response.status, decision.response.headers, body);
      if (body === undefined) res.end();
      req.resume();
      return said(decision.response.status);
    }

    const { headers, after } = decision.forward;
    const named = (headers.get('connection') ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
    const out = {};
    for (const [name, value] of headers) if (!HOP.includes(name) && !named.includes(name)) out[name] = value;
    out.host = config.preserveHost ? publicUrl.host : upstream.host;
    out['x-forwarded-host'] = publicUrl.host;
    out['x-forwarded-proto'] = publicUrl.protocol.replace(':', '');
    out['x-forwarded-for'] = [headers.get('x-forwarded-for'), req.socket.remoteAddress].filter(Boolean).join(', ');

    const proxied = client.request({ protocol: upstream.protocol, hostname: upstream.hostname, port: upstream.port || undefined, method: req.method, path: req.url, headers: out, timeout }, (answer) => {
      const back = fromRaw(answer.rawHeaders);
      for (const name of HOP) back.delete(name);
      finish(back, after);
      write(res, answer.statusCode ?? 502, back);
      answer.pipe(res);
      said(answer.statusCode ?? 502);
    });
    proxied.on('timeout', () => proxied.destroy(new Error('timeout')));
    proxied.on('error', () => plain(502, 'The site behind the gateway did not answer.'));
    res.on('close', () => proxied.destroy());
    req.pipe(proxied);
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const gateway = await createGateway(configFrom(process.env, (path) => readFileSync(path, 'utf8')));
    const serve = handler(gateway, { log: (line) => console.log(line) });
    const host = process.env.HOST ?? '127.0.0.1';
    const port = Number(process.env.PORT ?? 8800);
    http.createServer(serve).listen(port, host, () => {
      const { config } = gateway;
      console.log(`Login.gov gateway on ${host}:${port} for ${config.publicOrigin}, in front of ${config.origin}, signing in at ${config.issuer}`);
      console.log(`Everything needs ${config.defaultLevel === 'public' ? 'nothing' : config.defaultLevel === 'verified' ? 'a verified identity' : 'a sign-in'} unless a rule says otherwise (${config.rules.length} rule${config.rules.length === 1 ? '' : 's'}).`);
    });
  } catch (e) {
    if (!(e instanceof ConfigError)) throw e;
    console.error(e.message);
    process.exit(1);
  }
}
