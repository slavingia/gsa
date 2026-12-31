#!/usr/bin/env node
// An outage drill on one computer: a mock of Login.gov, a sample claim system, the gateway in front of it, the backup
// form, and a page with the state's two switches. Nothing leaves the computer and the keys live only in memory.
import { randomBytes } from 'node:crypto';
import http from 'node:http';

import { configFrom, createGateway, HEADERS, verifyAssertion } from '../../gateway/core.mjs';
import { makeKeys as gatewayKeys } from '../../gateway/keys.mjs';
import { MockLogin } from '../../gateway/mock-login.mjs';
import { handler } from '../../gateway/server.mjs';
import { makeKeys, openAll } from './claims.mjs';
import { backup } from './server.mjs';

const HOST = '127.0.0.1';
const BASE = Number(process.env.PORT ?? 8810);
const PORTS = { gateway: BASE, login: BASE + 1, claims: BASE + 2, backup: BASE + 3, state: BASE + 4 };
const at = (name) => `http://${HOST}:${PORTS[name]}`;
const CLIENT = 'urn:gov:gsa:openidconnect.profiles:sp:sso:sample_state:claims';
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const page = (title, body) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><style>body{font:1.06rem/1.5 system-ui,sans-serif;max-width:34rem;margin:0 auto;padding:1rem 1.25rem;color:#1b1b1b}h1{font-size:1.7rem;line-height:1.2}button{font:inherit;font-weight:600;padding:.6rem 1rem;margin:0 .5rem .5rem 0}li{margin:.5rem 0}.sample{background:#faf3d1;padding:.5rem .75rem}</style><p class="sample">This is a drill with sample data. No state runs this page.</p><h1>${title}</h1>${body}</html>`;

const theirs = await gatewayKeys({ name: 'Sample state (invented)' });
const { reading, writing } = makeKeys();
const token = randomBytes(24).toString('base64url');
const kept = [];
const mock = new MockLogin({ issuer: at('login'), interactive: true, clients: { [CLIENT]: { certificate: theirs.certificate, redirectUris: [`${at('gateway')}/_login/callback`], logoutUris: [`${at('gateway')}/_login/signed-out`], verification: true } } });

let state;
/** The state's switch: the same gateway, set up again. */
async function turn(down) {
  const gateway = await createGateway(configFrom({
    GATEWAY_PUBLIC_ORIGIN: at('gateway'), GATEWAY_ORIGIN: at('claims'), GATEWAY_ISSUER: at('login'), GATEWAY_CLIENT_ID: CLIENT,
    GATEWAY_CLIENT_KEY: theirs.clientKey, GATEWAY_ASSERTION_KEY: theirs.assertionKey, GATEWAY_SECRET: theirs.secret,
    GATEWAY_SITE_NAME: 'the sample claim system', GATEWAY_DEFAULT: 'verified',
    GATEWAY_VERIFIED_SCOPES: 'openid email profile:name profile:verified_at',
    GATEWAY_STANDBY: down ? '1' : '', GATEWAY_STANDBY_ORIGIN: at('backup'), GATEWAY_STANDBY_RULES: '/=public, /unverified=public', GATEWAY_STANDBY_ORIGIN_TOKEN: token,
    // Coming back, nobody walks in on a sign-in from before.
    GATEWAY_SESSIONS_AFTER: state?.down && !down ? new Date().toISOString() : state?.after ?? '',
  }));
  state = { down, after: state?.down && !down ? new Date().toISOString() : state?.after, serve: handler(gateway, { log: (line) => console.log(`  ${line}`) }), jwks: gateway.jwks };
}
await turn(false);

const servers = {
  login: async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const answer = await mock.handle(new Request(`${at('login')}${req.url}`, { method: req.method, headers: req.headers, body: chunks.length ? Buffer.concat(chunks) : undefined }));
    res.writeHead(answer.status, Object.fromEntries(answer.headers));
    res.end(Buffer.from(await answer.arrayBuffer()));
  },
  claims: async (req, res) => {
    // Stands in for the old system. It checks the gateway's word, which is the "block every other way in" part.
    const who = await verifyAssertion(req.headers[HEADERS.assertion], { keys: state.jwks.keys, issuer: at('gateway'), audience: at('gateway') });
    res.writeHead(who?.verified ? 200 : 403, { 'content-type': 'text/html; charset=utf-8' });
    res.end(who?.verified ? page('Your claims', `<p>Signed in as ${esc(who.email)}, identity verified.</p><p><a href="/_login/logout">Sign out</a></p>`) : page('Not available here', '<p>This is the claim system’s own address. It answers only the gateway.</p>'));
  },
  backup: backup({ publicOrigin: at('gateway'), keysUrl: `${at('gateway')}/_login/keys`, originToken: token, writing, keep: (line) => kept.push(line), office: 'Sample State Unemployment Office', drill: true }),
  gateway: (req, res) => state.serve(req, res),
  state: async (req, res) => {
    if (req.method === 'POST' && req.headers.origin === at('state')) {
      await turn(req.url === '/down');
      res.writeHead(303, { location: '/' });
      return res.end();
    }
    const { claims } = openAll(kept, reading);
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(page('The state’s side', `<p>The claim system is <strong>${state.down ? 'down, and the backup form is up' : 'up, behind the sign-in'}</strong>.</p><form method="post" action="${state.down ? '/up' : '/down'}"><button>${state.down ? 'Bring the claim system back' : 'Switch to the backup form'}</button></form><p><a href="${at('gateway')}/">Open the claim site as a person would</a></p><h2>Claims from the backup form</h2>${claims.length ? `<ol>${claims.map((c) => `<li><strong>${esc(c.receipt)}</strong>, ${esc(c.at)}<br>${esc(c.name)}, ${c.checked ? 'identity verified' : 'identity not checked'}. ${esc(c.employer)}, last day ${esc(c.last)}.${c.after ? ` Same person as ${esc(c.after)}, which came first.` : ''}</li>`).join('')}</ol>` : '<p>None yet.</p>'}<p>Only this side can read them. The form’s server holds ${kept.length} sealed ${kept.length === 1 ? 'line' : 'lines'}.</p>`));
  },
};
for (const [name, serve] of Object.entries(servers)) await new Promise((done) => http.createServer(serve).listen(PORTS[name], HOST, done));

console.log(`The state's two switches:   ${at('state')}
The claim site:             ${at('gateway')}
The claim system direct:    ${at('claims')}   (refuses you)
The backup form direct:     ${at('backup')}   (refuses you)
A mock of Login.gov:        ${at('login')}   (it is not Login.gov)
`);
