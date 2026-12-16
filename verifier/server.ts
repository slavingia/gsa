// The verifier's HTTP API. It is called by an agency's backend, never by a browser, so it sends no CORS headers.
import { readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';

import { configFrom, createVerifier, Refused, type Verifier } from './verify';

const LIMIT = 256 * 1024;

function body(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > LIMIT) {
        reject(new Refused(413, 'Request too large'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Refused(400, 'The request is not JSON'));
      }
    });
    req.on('error', reject);
  });
}

/** One line per finished request: who asked, how, and which checks failed. Never a name, a date or an address. */
export type Log = (line: Record<string, unknown>) => void;

export function handler(verifier: Verifier, info: { sampleTrust: boolean; trust: string[]; signed: { annexC: boolean; openid4vp: boolean } }, log: Log = (l) => console.log(JSON.stringify(l))) {
  return async (req: IncomingMessage, res: ServerResponse) => {
    const reply = (status: number, payload: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify(payload));
    };
    const path = (req.url ?? '').split('?')[0];
    try {
      if (req.method === 'GET' && path === '/health') return reply(200, { ok: true, waiting: verifier.waiting(), ...info });
      const answer = /^\/v1\/requests\/([A-Za-z0-9_-]{16,64})\/response$/.exec(path);
      if (path !== '/v1/requests' && !answer) return reply(404, { error: 'Not found' });
      if (req.method !== 'POST') return reply(405, { error: 'POST only' });
      const client = verifier.authenticate(req.headers.authorization);
      if (!answer) return reply(201, await verifier.start(client, await body(req)));
      const result = await verifier.finish(client, answer[1], await body(req));
      log({ at: new Date().toISOString(), client: client.name, protocol: result.protocol, docType: result.docType, issuer: result.issuer.name, ok: result.ok, failed: result.checks.filter((c) => !c.ok).map((c) => c.name) });
      return reply(200, result);
    } catch (e) {
      if (e instanceof Refused) return reply(e.status, { error: e.message });
      log({ at: new Date().toISOString(), error: 'internal' });
      return reply(500, { error: 'Could not verify' });
    }
  };
}

const main = typeof process !== 'undefined' && process.argv[1] && /server\.(ts|mjs)$/.test(process.argv[1]);
if (main) {
  const config = configFrom(process.env, (p) => readFileSync(p));
  if (!config.clients.length) {
    console.error('Set VERIFIER_CLIENTS_FILE to a JSON list of clients. See verifier/README.md.');
    process.exit(1);
  }
  if (!config.trust.length) console.warn('No trust list is loaded, so no ID will pass. Set VERIFIER_VICAL_FILE or VERIFIER_IACA_FILE.');
  if (config.sampleTrust) console.warn('VERIFIER_SAMPLE_TRUST=1: the prototype’s sample issuers are trusted. Never run this in production.');
  const info = { sampleTrust: config.sampleTrust, trust: config.trust.map((t) => t.source), signed: { annexC: !!config.signer?.apple, openid4vp: !!config.signer?.google } };
  const port = Number(process.env.PORT ?? 8788);
  const host = process.env.HOST ?? '127.0.0.1';
  createServer(handler(createVerifier(config), info)).listen(port, host, () => console.log(`Mobile ID verifier on ${host}:${port} for ${config.clients.map((c) => c.name).join(', ')}`));
}
