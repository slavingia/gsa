#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { b64, unb64 } from './bytes.mjs';
import { createService } from './core.mjs';
import { exportPrivate, importPrivate } from './jose.mjs';
import { MSO_MDOC } from './mdoc.mjs';
import { TENANTS } from './profiles.mjs';
import { createProvider, makeAuthority } from './provider.mjs';

const ALLOWED = 'content-type, authorization, dpop, accept, oauth-client-attestation, oauth-client-attestation-pop';
const EXPOSED = 'dpop-nonce, www-authenticate';

async function stored(dir, name, make) {
  if (!dir) return make();
  const file = join(dir, `${name}.json`);
  if (existsSync(file)) {
    const saved = JSON.parse(readFileSync(file, 'utf8'));
    const key = await importPrivate(saved.key);
    return { root: unb64(saved.root), chain: saved.chain.map(unb64), privateKey: key.privateKey, jwk: key.jwk };
  }
  const made = await make();
  writeFileSync(file, JSON.stringify({ key: await exportPrivate(made.privateKey), root: b64(made.root), chain: made.chain.map(b64) }), { mode: 0o600 });
  return made;
}

export async function start({ host = '127.0.0.1', port = 8795, origin, demo = true, adminToken, dataDir, wallets = ['*'], quiet = false } = {}) {
  if (dataDir) {
    const repo = resolve(fileURLToPath(new URL('..', import.meta.url)));
    if ((resolve(dataDir) + sep).startsWith(repo + sep)) throw new Error('Choose a data folder outside the repository, so a signing key cannot be committed.');
    mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  }
  const server = createServer();
  await new Promise((done) => server.listen(port, host, done));
  const base = (origin ?? `http://${host}:${server.address().port}`).replace(/\/+$/, '');
  const authorities = {};
  for (const [id, profile] of Object.entries(TENANTS)) {
    const mdoc = Object.values(profile.configurations).some((c) => c.format === MSO_MDOC);
    authorities[id] = await stored(dataDir, `issuer-${id}`, () => makeAuthority({ organization: `${profile.organization}. Demo key that no real verifier trusts`, root: `${profile.name} demo issuing root`, leaf: `${profile.name} demo credential signer`, usage: mdoc ? '1.0.18013.5.1.2' : undefined, uri: `${base}/${id}` }));
  }
  const provider = await createProvider({ authority: await stored(dataDir, 'wallet-provider', () => makeAuthority({ organization: 'Demo wallet provider that no real issuer trusts', root: 'Demo wallet provider root', leaf: 'Demo wallet attestations' })) });
  const service = await createService({ origin: base, demo, adminToken, authorities, provider });

  server.on('request', async (req, res) => {
    const from = req.headers.origin;
    const cors = from && (wallets.includes('*') || wallets.includes(from)) ? { 'access-control-allow-origin': wallets.includes('*') ? '*' : from, 'access-control-expose-headers': EXPOSED, vary: 'origin' } : {};
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { ...cors, 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': ALLOWED, 'access-control-max-age': '600' });
      return res.end();
    }
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 262_144) {
        res.writeHead(413, cors);
        return res.end();
      }
      chunks.push(chunk);
    }
    const answer = await service.handle({ method: req.method, url: base + req.url, headers: req.headers, body: Buffer.concat(chunks).toString('utf8') });
    if (!quiet) console.log(`${req.method} ${req.url.split('?')[0]} ${answer.status}`);
    res.writeHead(answer.status, { ...answer.headers, ...cors, 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' });
    res.end(answer.body);
  });

  return { service, origin: base, close: () => new Promise((done) => server.close(done)) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const env = process.env;
  const running = await start({
    host: env.HOST,
    port: env.PORT ? Number(env.PORT) : undefined,
    origin: env.ISSUER_ORIGIN,
    demo: env.ISSUER_MODE !== 'strict',
    adminToken: env.ADMIN_TOKEN,
    dataDir: env.ISSUER_DATA_DIR,
    wallets: env.WALLET_ORIGINS ? env.WALLET_ORIGINS.split(',').map((o) => o.trim()) : undefined,
  });
  console.log(`Reference issuer on ${running.origin} (${running.service.demo ? 'demo: browser wallets accepted' : 'strict: hardware-bound keys and a verified app only'}).`);
  console.log('Every signing key here is a demo key. No verifier outside this service trusts it.');
  for (const [id, tenant] of Object.entries(running.service.tenants)) console.log(`  Stand-in for ${tenant.name}: ${running.origin}/${id}/offers/new`);
}
