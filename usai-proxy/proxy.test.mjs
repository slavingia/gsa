import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';

import { bucket, configure, handler, LIMITS, said, SYSTEM } from './proxy.mjs';

const KEY = 'sk-test-not-a-real-key-123';
const ENV = { USAI_BASE_URL: 'https://usai.example', USAI_API_KEY: KEY, USAI_MODEL: 'test-model' };

/** A proxy on a real port, with a stand-in for USAi that records what it was sent. */
async function start({ env = ENV, upstream = () => ({ status: 200, body: { choices: [{ message: { content: 'Check with the agency.' } }] } }), clock } = {}) {
  const seen = [];
  const logged = [];
  const fetcher = async (url, init) => {
    seen.push({ url, init });
    const out = await upstream(url, init);
    if (out instanceof Error) throw out;
    return new Response(typeof out.body === 'string' ? out.body : JSON.stringify(out.body), { status: out.status });
  };
  const server = createServer(handler({ env, fetcher, log: (line) => logged.push(line), ...(clock ? { now: clock } : {}) }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const ask = (question, init = {}) => fetch(`${base}/v1/ask`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question }), ...init });
  return { base, ask, seen, logged, close: () => new Promise((resolve) => server.close(resolve)) };
}

test('a question goes to USAi with the key, a model and the fixed system prompt, and only the words come back', async () => {
  const p = await start();
  const res = await p.ask('How do I replace a lost passport?');
  assert.equal(res.status, 200);
  const raw = await res.text();
  assert.deepEqual(JSON.parse(raw), { text: 'Check with the agency.' });
  assert.ok(!raw.includes(KEY));
  assert.equal(p.seen.length, 1);
  const { url, init } = p.seen[0];
  assert.equal(url, 'https://usai.example/api/v1/chat/completions');
  assert.equal(init.headers.authorization, `Bearer ${KEY}`);
  const sent = JSON.parse(init.body);
  assert.equal(sent.model, 'test-model');
  assert.equal(sent.max_tokens, LIMITS.tokens);
  assert.deepEqual(sent.messages, [{ role: 'system', content: SYSTEM }, { role: 'user', content: 'How do I replace a lost passport?' }]);
  assert.ok(!res.headers.get('access-control-allow-origin'));
  await p.close();
});

test('the key is sent upstream only: never in a body, a header or an error that comes back', async () => {
  for (const out of [{ status: 500, body: `oops ${KEY}` }, { status: 429, body: `limit ${KEY}` }, { status: 400, body: `filtered ${KEY}` }, { status: 200, body: `not json ${KEY}` }]) {
    const p = await start({ upstream: () => out });
    const res = await p.ask('hello');
    const everything = JSON.stringify([...res.headers]) + (await res.text()) + JSON.stringify(p.logged);
    assert.ok(!everything.includes(KEY), `status ${out.status}`);
    assert.ok(!everything.includes('oops') && !everything.includes('filtered'), 'the upstream body is not passed on');
    await p.close();
  }
});

test('the question and the answer are never logged', async () => {
  const p = await start({ upstream: () => ({ status: 200, body: { choices: [{ message: { content: 'SECRET-ANSWER' } }] } }) });
  await p.ask('SECRET-QUESTION about my taxes');
  await p.ask('x'.repeat(500));
  assert.ok(p.logged.length >= 2);
  const text = JSON.stringify(p.logged);
  assert.ok(!text.includes('SECRET') && !text.includes('taxes'));
  assert.deepEqual(Object.keys(p.logged[0]).sort(), ['method', 'ms', 'path', 'status']);
  await p.close();
});

test('upstream errors become a few plain codes', async () => {
  const cases = [
    [{ status: 429, body: {} }, 429, 'busy'],
    [{ status: 400, body: { error: 'content_filter' } }, 422, 'declined'],
    [{ status: 500, body: {} }, 502, 'upstream'],
    [{ status: 200, body: { choices: [] } }, 502, 'upstream'],
    [{ status: 200, body: { choices: [{ message: { content: '   ' } }] } }, 502, 'upstream'],
    [{ status: 200, body: { choices: [{ message: { content: ['a'] } }] } }, 502, 'upstream'],
    [new Error('down'), 502, 'upstream'],
    [Object.assign(new Error('slow'), { name: 'TimeoutError' }), 504, 'upstream'],
  ];
  for (const [out, status, error] of cases) {
    const p = await start({ upstream: () => out });
    const res = await p.ask('hello');
    assert.equal(res.status, status);
    assert.deepEqual(await res.json(), { error });
    await p.close();
  }
});

test('an answer is one tidy line of at most the limit', () => {
  assert.equal(said({ choices: [{ message: { content: ' a\n\n b  c ' } }] }), 'a b c');
  assert.equal(said({ choices: [{ message: { content: 'y'.repeat(5000) } }] }).length, LIMITS.answer);
  assert.equal(said(null), null);
});

test('with a setting missing it refuses and never calls USAi', async () => {
  for (const drop of ['USAI_BASE_URL', 'USAI_API_KEY', 'USAI_MODEL']) {
    const env = { ...ENV };
    delete env[drop];
    const p = await start({ env });
    const res = await p.ask('hello');
    assert.equal(res.status, 503, drop);
    assert.equal(p.seen.length, 0);
    assert.equal((await (await fetch(`${p.base}/healthz`)).json()).ok, false);
    await p.close();
  }
  assert.equal(configure({ ...ENV, USAI_DISABLED: '1' }).problem, 'switched off');
  assert.match(configure({ ...ENV, USAI_BASE_URL: 'http://usai.example' }).problem, /https/);
  assert.match(configure({ ...ENV, USAI_BASE_URL: 'http://127.0.0.1:9' }).problem, /https/, 'loopback only when asked');
  assert.equal(configure({ ...ENV, USAI_BASE_URL: 'http://127.0.0.1:9', USAI_ALLOW_LOOPBACK: '1' }).problem, null);
  assert.ok(!configure({ ...ENV, USAI_API_KEY: '' }).problem?.includes(KEY));
});

test('a bad request is refused before USAi hears of it', async () => {
  const p = await start();
  for (const [body, status] of [['not json', 400], [JSON.stringify({ question: '' }), 400], [JSON.stringify({ question: 5 }), 400], [JSON.stringify({ question: 'q'.repeat(LIMITS.question + 1) }), 400], [JSON.stringify({ question: 'q', pad: 'p'.repeat(5000) }), 413]]) {
    const res = await fetch(`${p.base}/v1/ask`, { method: 'POST', headers: { 'content-type': 'application/json' }, body });
    assert.equal(res.status, status, body.slice(0, 20));
  }
  assert.equal((await fetch(`${p.base}/v1/ask`, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: 'hello' })).status, 415);
  assert.equal((await fetch(`${p.base}/v1/ask`)).status, 404);
  assert.equal((await fetch(`${p.base}/v1/models`, { method: 'POST' })).status, 404);
  assert.equal(p.seen.length, 0);
  await p.close();
});

test('a browser origin must be listed, and a phone, which sends none, is let through', async () => {
  const p = await start({ env: { ...ENV, USAI_ORIGINS: 'https://app.example' } });
  const listed = await p.ask('hello', { headers: { 'content-type': 'application/json', origin: 'https://app.example' } });
  assert.equal(listed.status, 200);
  assert.equal(listed.headers.get('access-control-allow-origin'), 'https://app.example');
  const stranger = await p.ask('hello', { headers: { 'content-type': 'application/json', origin: 'https://evil.example' } });
  assert.equal(stranger.status, 403);
  assert.ok(!stranger.headers.get('access-control-allow-origin'));
  const loopback = await p.ask('hello', { headers: { 'content-type': 'application/json', origin: 'http://localhost:8081' } });
  assert.equal(loopback.status, 200);
  const preflight = await fetch(`${p.base}/v1/ask`, { method: 'OPTIONS', headers: { origin: 'https://app.example' } });
  assert.equal(preflight.status, 204);
  assert.match(preflight.headers.get('access-control-allow-headers'), /content-type/);
  assert.equal(p.seen.length, 2);
  await p.close();
});

test('it stays under the three calls a second USAi allows a key', async () => {
  let t = 0;
  const p = await start({ clock: () => t });
  const codes = [];
  for (let i = 0; i < 6; i++) codes.push((await p.ask('hello')).status);
  assert.deepEqual(codes, [200, 200, 429, 429, 429, 429], 'the whole proxy shares one key');
  assert.equal(p.seen.length, 2);
  t += 5000;
  assert.equal((await p.ask('hello')).status, 200);
  await p.close();
  const take = bucket({ rate: 1, burst: 2 }, () => t);
  assert.deepEqual([take(), take(), take()], [true, true, false]);
});

test('a forwarded address counts only when the host says to trust it', async () => {
  let t = 0;
  const p = await start({ env: { ...ENV, USAI_TRUST_PROXY: '1' }, clock: () => t });
  const asked = (ip) => p.ask('hello', { headers: { 'content-type': 'application/json', 'x-forwarded-for': `203.0.113.9, ${ip}` } });
  assert.equal((await asked('198.51.100.1')).status, 200);
  assert.equal((await asked('198.51.100.1')).status, 200);
  t += 3000;
  assert.equal((await asked('198.51.100.2')).status, 200);
  await p.close();
});
