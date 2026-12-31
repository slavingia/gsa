#!/usr/bin/env node
// A state's backup form for unemployment claims: one small server, on other machines than the claim system, that can
// take a claim and nothing else. It answers only to the gateway. It never asks for a Social Security number or a bank
// account, and it cannot read what it has kept.
import { timingSafeEqual, createHash } from 'node:crypto';
import { appendFileSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';

import { HEADERS, verifyAssertion } from '../../gateway/core.mjs';
import { readForm, REASONS, sealClaim } from './claims.mjs';

const MAX_BODY = 8192;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const same = (a, b) => timingSafeEqual(createHash('sha256').update(String(a ?? '')).digest(), createHash('sha256').update(String(b)).digest());

const STYLE = 'body{font:1.06rem/1.5 system-ui,sans-serif;margin:0;color:#1b1b1b;background:#f4f6fa}header{background:#071d49;color:#fff;padding:1rem 1.25rem}header p{margin:0}.sample{background:#faf3d1;margin:0;padding:.5rem 1.25rem;font-size:.9rem}main{max-width:34rem;padding:1rem 1.25rem 3rem;margin:auto}h1{font-size:1.7rem;line-height:1.2;color:#131f48}h2{font-size:1.15rem;margin:1.5rem 0 .25rem}.card{background:#fff;border:1px solid #d9dee7;border-radius:.6rem;padding:.25rem 1.1rem 1rem;margin:1rem 0}label,legend{display:block;margin-top:1rem;font-weight:600;padding:0}fieldset{border:0;margin:1rem 0 0;padding:0}.pick{font-weight:400;margin:.5rem 0}.hint{margin:0;color:#454545;font-size:.95rem}input:not([type=radio]){font:inherit;padding:.6rem;width:100%;box-sizing:border-box;border:1px solid #565c65;border-radius:.3rem}input[type=radio]{width:1.2rem;height:1.2rem;vertical-align:-.2rem;margin:0 .5rem 0 0}button,.go{display:block;width:100%;box-sizing:border-box;text-align:center;font:inherit;font-weight:600;margin-top:1rem;padding:.8rem;background:#071d49;color:#fff;border:2px solid #071d49;border-radius:.4rem;text-decoration:none}.second{background:#fff;color:#071d49}.wrong{color:#b50909;font-weight:600;margin:.25rem 0}dt{color:#454545;font-size:.95rem;margin-top:.75rem}dd{margin:0;font-weight:600;font-size:1.1rem}';

/** Counts claims with no ID check. They are the one thing here that a script could send without end. */
function allowance(perMinute, now) {
  let minute = 0;
  let used = 0;
  return () => {
    const at = Math.floor(now() / 60_000);
    if (at !== minute) [minute, used] = [at, 0];
    return ++used <= perMinute;
  };
}

export function backup({ publicOrigin, keysUrl, originToken, writing, keep, office = 'State unemployment office', zone = 'America/Denver', drill = false, unchecked = 60, now = () => Date.now(), fetcher = fetch }) {
  if (!originToken) throw new Error('Set the token the gateway sends, so this server can refuse everyone else');
  const room = allowance(unchecked, now);
  let keys;
  const who = async (req) => {
    const header = req.headers[HEADERS.assertion];
    if (!header) return null;
    for (const fresh of [false, true]) {
      if (!keys || fresh) keys = (await (await fetcher(keysUrl)).json()).keys;
      const claims = await verifyAssertion(header, { keys, issuer: publicOrigin, audience: `${publicOrigin}/standby`, now: now() });
      if (claims) return claims;
    }
    return null;
  };
  const when = (at) => new Date(at).toLocaleString('en-US', { dateStyle: 'full', timeStyle: 'short', timeZone: zone });

  const page = (title, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)} · ${esc(office)}</title><style>${STYLE}</style></head><body>${drill ? '<p class="sample">This is a drill with sample data. No state runs this page.</p>' : ''}<header><p><strong>${esc(office)}</strong><br>Backup claim form</p></header><main><h1>${esc(title)}</h1>${body}</main></body></html>`;

  const field = (name, label, wrong, input, hint) => `<label for="${name}">${label}</label>${hint ? `<p class="hint" id="${name}-hint">${hint}</p>` : ''}${wrong?.[name] ? `<p class="wrong" id="${name}-wrong">${esc(wrong[name])}</p>` : ''}${input(`id="${name}" name="${name}" required${hint || wrong?.[name] ? ` aria-describedby="${[hint ? `${name}-hint` : '', wrong?.[name] ? `${name}-wrong` : ''].join(' ').trim()}"` : ''}${wrong?.[name] ? ' aria-invalid="true"' : ''}`)}`;

  function form(person, claim = {}, wrong = null) {
    const line = (name, label, extra = '', hint = '') => field(name, label, wrong, (is) => `<input ${is} maxlength="120" value="${esc(claim[name])}" ${extra}>`, hint);
    const name = person ? `<p>Filing as <strong>${esc(person.name)}</strong>. Login.gov checked your identity.</p>` : '<p>You haven’t verified your identity. We’ll check it before we decide your claim.</p>';
    return page('Tell us about your last job', `${wrong ? '<p class="wrong" role="alert">Some answers need a fix. Nothing was filed yet.</p>' : ''}${name}<form method="post"><div class="card">${person ? '' : line('name', 'Your full name', 'autocomplete="name"')}${line('employer', 'Who did you work for last?', 'autocomplete="organization"')}${field('last', 'What was your last day?', wrong, (is) => `<input ${is} type="date" value="${esc(claim.last)}">`)}<fieldset${wrong?.why ? ' aria-describedby="why-wrong"' : ''}><legend>Why did it end?</legend>${wrong?.why ? `<p class="wrong" id="why-wrong">${esc(wrong.why)}</p>` : ''}${Object.entries(REASONS).map(([id, words]) => `<label class="pick"><input type="radio" name="why" value="${id}" required${claim.why === id ? ' checked' : ''}>${words}</label>`).join('')}</fieldset>${line('reach', 'How can we reach you?', '', 'A phone number, email or mailing address.')}</div><p>Don’t write a Social Security number or bank account anywhere here. We don’t need them today.</p><button>File my claim</button></form>`);
  }

  const receipt = (record, claim, person) => page('We have your claim', `<p>${person ? 'Keep this receipt. It shows when you filed.' : 'Keep this receipt. We need it to find your claim.'} Take a picture of it or write the number down.</p><div class="card"><dl><dt>Filed</dt><dd>${esc(when(record.at))}</dd><dt>Receipt</dt><dd>${esc(record.receipt)}</dd><dt>Name</dt><dd>${esc(person?.name ?? claim.name)}${person ? '' : ' (not checked yet)'}</dd></dl></div><h2>What happens next</h2><p>We’ll ask for the rest when the claim system is back. We decide your claim and the day it starts. We won’t call or text to ask for your bank account.</p>`);

  return async (req, res) => {
    const send = (status, html) => {
      res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'", 'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin' });
      res.end(req.method === 'HEAD' ? undefined : html);
    };
    const path = (req.url ?? '/').split('?')[0].replace(/(.)\/$/, '$1');
    try {
      if (!same(req.headers[HEADERS.origin], originToken)) return send(403, page('This page is not available here', '<p>Open it from the state’s website.</p>'));
      const read = req.method === 'GET' || req.method === 'HEAD';
      if (path === '/' && read) return send(200, page('Our claim system is down. You can still file.', '<p>File here today and we’ll save the date. It takes four questions.</p><a class="go" href="/claim">Verify with Login.gov and file</a><a class="go second" href="/unverified">File without verifying</a><p>If you don’t verify now, we’ll check your ID later. You can also call us or visit an office.</p><p>This form never asks for a Social Security number or a bank account. If a page or a caller does, it isn’t us.</p>'));
      if (path !== '/claim' && path !== '/unverified') return send(404, page('Page not found', '<p><a href="/">Go to the backup form</a></p>'));

      let person = null;
      if (path === '/claim') {
        const claims = await who(req);
        if (!claims?.verified) return send(403, page('We couldn’t check who you are', '<p><a href="/claim">Try again</a>, or <a href="/unverified">file without verifying</a>.</p>'));
        const { given_name: given, family_name: family } = claims.attributes ?? {};
        person = { sub: claims.sub, email: claims.email, name: [given, family].filter(Boolean).join(' ') || claims.email };
      }
      if (read) return send(200, form(person));
      if (req.method !== 'POST') return send(405, page('That isn’t accepted here', '<p><a href="/">Go to the backup form</a></p>'));
      // A form on another site cannot file in someone's name.
      if (req.headers.origin !== publicOrigin) return send(403, page('That form didn’t come from this page', '<p><a href="/">Go to the backup form</a></p>'));
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > MAX_BODY) return send(413, page('That was too long', '<p>Nothing was filed. <a href="/">Start again</a></p>'));
        chunks.push(chunk);
      }
      const at = now();
      const { claim, wrong } = readForm(new URLSearchParams(Buffer.concat(chunks).toString('utf8')), { now: at, checked: !!person });
      if (wrong) return send(422, form(person, claim, wrong));
      if (!person && !room()) return send(429, page('Too many people are filing right now', '<p>Nothing was filed. Try again in a minute, <a href="/claim">verify with Login.gov</a>, or call us.</p>'));
      const record = sealClaim(person ? { ...claim, ...person } : claim, { at, checked: !!person }, writing);
      // The receipt is a promise, so the claim is on the disk before anyone sees one.
      await keep(JSON.stringify(record));
      return send(200, receipt(record, claim, person));
    } catch {
      return send(503, page('Nothing was filed', '<p>Something went wrong here. Please try again in a minute, or call us.</p>'));
    }
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const need = (name) => process.env[name] ?? (console.error(`Set ${name}`), process.exit(1));
  const publicOrigin = need('BACKUP_PUBLIC_ORIGIN');
  const file = need('BACKUP_CLAIMS_FILE');
  const writing = JSON.parse(readFileSync(need('BACKUP_KEYS_FILE'), 'utf8'));
  const port = Number(process.env.PORT ?? 8813);
  createServer(backup({ publicOrigin, keysUrl: `${publicOrigin}/_login/keys`, originToken: need('BACKUP_ORIGIN_TOKEN'), writing, keep: (line) => appendFileSync(file, `${line}\n`, { mode: 0o600, flush: true }), office: process.env.BACKUP_OFFICE, zone: process.env.BACKUP_TIME_ZONE })).listen(port, process.env.HOST ?? '127.0.0.1', () => console.log(`Backup claim form on port ${port}, behind ${publicOrigin}`));
}
