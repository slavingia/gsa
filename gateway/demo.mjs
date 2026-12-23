#!/usr/bin/env node
// One command, three servers on this computer: a mock of Login.gov, an invented city's website, and the gateway in
// front of it. Nothing leaves the computer, the keys live only in memory, and the people are invented.
import http from 'node:http';

import { site } from '../examples/town-site/server.mjs';
import { configFrom, createGateway } from './core.mjs';
import { makeKeys } from './keys.mjs';
import { MockLogin } from './mock-login.mjs';
import { handler } from './server.mjs';

const HOST = '127.0.0.1';
const PORTS = { gateway: Number(process.env.PORT ?? 8800), login: 8801, site: 8802 };
const at = (name) => `http://${HOST}:${PORTS[name]}`;
const CLIENT = 'urn:gov:gsa:openidconnect.profiles:sp:sso:anytown:website';

const keys = await makeKeys({ name: 'City of Anytown (invented)' });
const mock = new MockLogin({ issuer: at('login'), interactive: true, clients: { [CLIENT]: { certificate: keys.certificate, redirectUris: [`${at('gateway')}/_login/callback`], logoutUris: [`${at('gateway')}/_login/signed-out`], verification: true } } });

const gateway = await createGateway(
  configFrom({
    GATEWAY_PUBLIC_ORIGIN: at('gateway'),
    GATEWAY_ORIGIN: at('site'),
    GATEWAY_ISSUER: at('login'),
    GATEWAY_CLIENT_ID: CLIENT,
    GATEWAY_CLIENT_KEY: keys.clientKey,
    GATEWAY_ASSERTION_KEY: keys.assertionKey,
    GATEWAY_SECRET: keys.secret,
    GATEWAY_SITE_NAME: 'the City of Anytown',
    GATEWAY_RULES: process.env.GATEWAY_RULES ?? '/=public, /permits/*=signed-in, /records/*=verified',
  }),
);

const listen = (server, name) => new Promise((resolve) => server.listen(PORTS[name], HOST, resolve));

await listen(
  http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const answer = await mock.handle(new Request(`${at('login')}${req.url}`, { method: req.method, headers: req.headers, body: chunks.length ? Buffer.concat(chunks) : undefined }));
    res.writeHead(answer.status, Object.fromEntries(answer.headers));
    res.end(Buffer.from(await answer.arrayBuffer()));
  }),
  'login',
);
await listen(http.createServer(site({ keysUrl: `${at('gateway')}/_login/keys`, issuer: at('gateway') })), 'site');
await listen(http.createServer(handler(gateway, { log: (line) => console.log(`  ${line}`) })), 'gateway');

console.log(`Open ${at('gateway')}/

  ${at('gateway')}   the gateway, where the city's address would point
  ${at('site')}   the city's site, which refuses anyone who comes to it directly
  ${at('login')}   a mock of Login.gov. It is not Login.gov.

The home page is public, /permits/ needs a sign-in, and /records/ needs a verified identity.
`);
