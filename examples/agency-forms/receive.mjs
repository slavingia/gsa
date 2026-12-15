import { readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';

import { check } from '../../expo/src/forms/schema.mjs';
import { makeAgency, receive, Refused } from '../../expo/src/forms/submission.mjs';

const PUBLISHED = new URL('../../expo/src/forms/published/', import.meta.url);

export function load() {
  return readdirSync(PUBLISHED).filter((name) => name.endsWith('.json')).map((name) => JSON.parse(readFileSync(new URL(name, PUBLISHED), 'utf8')));
}

export async function office(forms = load()) {
  const desks = new Map();
  for (const form of forms) {
    const found = check(form);
    if (found.length) throw new Error(`${form.id} is not publishable: ${found.join('; ')}`);
    desks.set(form.id, { form, keys: await makeAgency(), seen: new Set(), received: [] });
  }
  let count = 0;

  const send = (res, status, body) => {
    res.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'cache-control': 'no-store' });
    res.end(body === undefined ? '' : JSON.stringify(body));
  };

  return async function handle(req, res) {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (req.method === 'OPTIONS') return send(res, 204);
    const asked = /^\/forms\/([a-z0-9.-]+)\.json$/.exec(url.pathname);
    if (req.method === 'GET' && url.pathname === '/forms') return send(res, 200, [...desks.values()].map(({ form }) => ({ id: form.id, version: form.version, title: form.title })));
    if (req.method === 'GET' && asked) {
      const desk = desks.get(asked[1]);
      if (!desk) return send(res, 404, { error: 'no_such_form' });
      return send(res, 200, { ...desk.form, submit: { url: `${url.origin}/submissions/${desk.form.id}`, key: desk.keys.key, receipt: desk.keys.receipt } });
    }
    const sent = /^\/submissions\/([a-z0-9.-]+)$/.exec(url.pathname);
    if (req.method === 'POST' && sent) {
      const desk = desks.get(sent[1]);
      if (!desk) return send(res, 404, { error: 'no_such_form' });
      let raw = '';
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 65536) return send(res, 413, { error: 'too_large' });
      }
      try {
        const { statement, receipt } = await receive({ form: desk.form, envelope: JSON.parse(raw), agency: desk.keys, number: `${desk.form.agency.id.slice(0, 3).toUpperCase()}-${7000 + ++count}`, seen: desk.seen });
        desk.received.push({ number: receipt.number, subject: statement.subject, answers: statement.answers, origins: statement.origins, declared: statement.declared });
        return send(res, 201, receipt);
      } catch (error) {
        if (error instanceof Refused) return send(res, 422, { error: error.code, message: error.message });
        return send(res, 400, { error: 'unreadable' });
      }
    }
    const desk = /^\/received\/([a-z0-9.-]+)$/.exec(url.pathname);
    if (req.method === 'GET' && desk && desks.has(desk[1])) return send(res, 200, desks.get(desk[1]).received);
    return send(res, 404, { error: 'not_found' });
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.FORMS_PORT ?? 4470);
  createServer(await office()).listen(port, '127.0.0.1', () => {
    console.log(`An invented agency is taking forms at http://127.0.0.1:${port}`);
    console.log(`Open the app with ?start=forms&forms=http://127.0.0.1:${port}`);
  });
}
