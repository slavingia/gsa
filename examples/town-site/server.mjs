#!/usr/bin/env node
// An invented city's website, the kind with no accounts of its own: a home page anyone can read, a permit form,
// and a records request. It knows nothing about Login.gov. It reads one header the gateway adds, checks the
// signature on it, and refuses a request that did not come through the gateway.
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';

import { HEADERS, verifyAssertion } from '../../gateway/core.mjs';

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function page(title, body, who) {
  const bar = who ? `<p class="who">Signed in as ${escapeHtml(who.email)} · <a href="/_login/logout">Sign out</a></p>` : '<p class="who"><a href="/_login/start?to=%2Fpermits%2F">Sign in</a></p>';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(title)} · City of Anytown</title><style>body{font:1.06rem/1.5 system-ui,sans-serif;margin:0;color:#1b1b1b}header{background:#1a4480;color:#fff;padding:1rem 1.25rem}header a{color:#fff}header p{margin:0}.sample{background:#faf3d1;margin:0;padding:.5rem 1.25rem;font-size:.9rem}main{max-width:36rem;padding:1rem 1.25rem 3rem}h1{font-size:1.7rem;line-height:1.2}a{color:#005ea2}label{display:block;margin-top:1rem;font-weight:600}input{font:inherit;padding:.5rem;width:100%;box-sizing:border-box;border:1px solid #565c65;border-radius:.25rem}input[readonly]{background:#f0f0f0}button{font:inherit;font-weight:600;margin-top:1.25rem;padding:.6rem 1.1rem;background:#005ea2;color:#fff;border:0;border-radius:.25rem}.who{font-size:.95rem}</style></head><body><p class="sample">Anytown is an invented city. This is a sample site for the Login.gov gateway concept.</p><header><p><a href="/"><strong>City of Anytown</strong></a></p>${bar}</header><main><h1>${escapeHtml(title)}</h1>${body}</main></body></html>`;
}

export function site({ keysUrl, issuer, audience = issuer, fetcher = fetch }) {
  let keys;
  const identity = async (req) => {
    const header = req.headers[HEADERS.assertion];
    if (!header) return null;
    // The gateway's public key changes rarely. Fetch it once, and once more if a header was signed by a newer one.
    for (const fresh of [false, true]) {
      if (!keys || fresh) keys = (await (await fetcher(keysUrl)).json()).keys;
      const claims = await verifyAssertion(header, { keys, issuer, audience });
      if (claims) return claims;
    }
    return null;
  };

  return async (req, res) => {
    const send = (status, html) => {
      res.writeHead(status, { 'content-type': 'text/html; charset=utf-8' });
      res.end(html);
    };
    const path = (req.url ?? '/').split('?')[0];
    if (path === '/') {
      return send(200, page('Welcome to Anytown', '<p>City Hall is open Monday to Friday, 8:30 to 4:30.</p><p><a href="/permits/">Apply for a residential parking permit</a></p><p><a href="/records/">Request a copy of a birth record</a></p>'));
    }
    let who;
    try {
      who = await identity(req);
    } catch {
      return send(503, page('Try again shortly', '<p>This page could not check who is signed in.</p>'));
    }
    // A request with no valid header did not come through the gateway. Someone reached this server directly.
    if (!who) return send(403, page('This page is not available here', '<p>Open it from the city’s website.</p>'));

    if (path === '/permits/' && req.method === 'GET') {
      return send(200, page('Residential parking permit', `<p>Signing in filled in your email. The city never sees your Login.gov password.</p><form method="post" action="/permits/"><label for="email">Email</label><input id="email" name="email" value="${escapeHtml(who.email)}" readonly><label for="plate">License plate</label><input id="plate" name="plate" autocomplete="off" required><button>Send application</button></form>`, who));
    }
    if (path === '/permits/' && req.method === 'POST') {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const plate = new URLSearchParams(Buffer.concat(chunks).toString('utf8')).get('plate') ?? '';
      return send(200, page('Application received', `<p>We will email ${escapeHtml(who.email)} about the permit for plate ${escapeHtml(plate.slice(0, 12))}.</p><p><a href="/">Back to the home page</a></p>`, who));
    }
    if (path === '/records/') {
      // The gateway's rule already asked Login.gov for a verified identity. Checking again here costs one line.
      if (!who.verified) return send(403, page('This page needs a verified identity', '<p>Sign in again and verify your identity with Login.gov.</p>', who));
      const on = who.verified_at ? ` on ${new Date(who.verified_at * 1000).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' })}` : '';
      return send(200, page('Request a birth record', `<p>Login.gov verified your identity${escapeHtml(on)}, so the clerk does not need a notarized form or a copy of your ID.</p><p>This sample stops here.</p>`, who));
    }
    return send(404, page('Page not found', '<p><a href="/">Back to the home page</a></p>', who));
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const issuer = process.env.SITE_PUBLIC_ORIGIN ?? 'http://127.0.0.1:8800';
  const port = Number(process.env.PORT ?? 8802);
  createServer(site({ keysUrl: `${issuer}/_login/keys`, issuer })).listen(port, '127.0.0.1', () => console.log(`City of Anytown (invented) on 127.0.0.1:${port}, expecting the gateway at ${issuer}`));
}
