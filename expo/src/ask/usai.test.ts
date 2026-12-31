import assert from 'node:assert/strict';
import { test } from 'node:test';

import { answer, type Known } from './answers';
import { askUsai, NOTE_LOCAL, NOTE_USAI, proxyUrl, QUESTION_MAX, USAI_LABEL, withUsai } from './usai';
import { FLAGS } from '../flags';

const nothing: Known = {
  refund: null, review: null, unread: 0, newest: null, forms: 0, requests: 0, mismatch: null, children: [], toAdd: null, acting: 0, income: false, irs: false, asked: false, asks: false, irsApp: false, irsSaid: null,
};
const URL = 'https://proxy.example';
const reply = (status: number, body: unknown) => async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });

test('the flag is off in both profiles, and there is no proxy unless one is named', () => {
  assert.deepEqual(FLAGS.askUsai, { concept: false, production: false });
  assert.equal(proxyUrl(undefined), null);
  assert.equal(proxyUrl(''), null);
  assert.equal(proxyUrl('proxy.example'), null);
  assert.equal(proxyUrl('http://proxy.example'), null, 'a question does not cross the internet in the clear');
  assert.equal(proxyUrl('ftp://proxy.example'), null);
  assert.equal(proxyUrl('https://proxy.example/'), URL);
  assert.equal(proxyUrl('http://127.0.0.1:8787'), 'http://127.0.0.1:8787');
  assert.equal(proxyUrl('http://localhost:8787/'), 'http://localhost:8787');
});

test('a question goes alone, as the whole body, and its reply comes back as plain words', async () => {
  let seen: { url: string; init: RequestInit } | null = null;
  const fetcher = (async (url: string, init: RequestInit) => {
    seen = { url, init };
    return new Response(JSON.stringify({ text: '  Check with\nthe agency. ' }), { status: 200 });
  }) as unknown as typeof fetch;
  assert.deepEqual(await askUsai('  Can I renew\nmy passport?  ', { url: URL, fetcher }), { text: 'Check with the agency.' });
  assert.equal(seen!.url, `${URL}/v1/ask`);
  assert.equal(seen!.init.method, 'POST');
  assert.deepEqual(JSON.parse(String(seen!.init.body)), { question: 'Can I renew my passport?' });
  assert.deepEqual(Object.keys(seen!.init.headers as object), ['content-type'], 'no key, no token, no identifier');
});

test('a question is cut to the length Ask already allows, and an empty one is not sent', async () => {
  let body = '';
  const fetcher = (async (_: string, init: RequestInit) => {
    body = String(init.body);
    return new Response(JSON.stringify({ text: 'ok' }), { status: 200 });
  }) as unknown as typeof fetch;
  await askUsai('q'.repeat(500), { url: URL, fetcher });
  assert.equal(JSON.parse(body).question.length, QUESTION_MAX);
  let called = false;
  const never = (async () => {
    called = true;
    return new Response('{}');
  }) as unknown as typeof fetch;
  assert.equal(await askUsai('   ', { url: URL, fetcher: never }), null);
  assert.equal(await askUsai('hello', { url: null, fetcher: never }), null);
  assert.equal(called, false);
});

test('every way it can go wrong is a null, so Ask falls back', async () => {
  const wrong: [string, typeof fetch][] = [
    ['429', reply(429, { error: 'busy' }) as unknown as typeof fetch],
    ['503', reply(503, {}) as unknown as typeof fetch],
    ['422', reply(422, { error: 'declined' }) as unknown as typeof fetch],
    ['not json', reply(200, 'oops') as unknown as typeof fetch],
    ['no text', reply(200, {}) as unknown as typeof fetch],
    ['text is a number', reply(200, { text: 5 }) as unknown as typeof fetch],
    ['empty text', reply(200, { text: '   ' }) as unknown as typeof fetch],
    ['json null', reply(200, 'null') as unknown as typeof fetch],
    ['network down', (async () => { throw new TypeError('Network request failed'); }) as unknown as typeof fetch],
  ];
  for (const [name, fetcher] of wrong) assert.equal(await askUsai('hello', { url: URL, fetcher }), null, name);
});

test('a slow proxy is given up on', async () => {
  const slow = ((_: string, init: RequestInit) => new Promise((_resolve, reject) => init.signal!.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))))) as unknown as typeof fetch;
  const started = Date.now();
  assert.equal(await askUsai('hello', { url: URL, fetcher: slow, timeout: 30 }), null);
  assert.ok(Date.now() - started < 1000);
});

test('USAi is asked only when the list found nothing and it is wanted', async () => {
  const asked: string[] = [];
  const ask = async (q: string) => {
    asked.push(q);
    return { text: 'From USAi.' };
  };
  const matched = answer('where is my refund', nothing);
  assert.notEqual(matched.topic, null);
  assert.equal(await withUsai('where is my refund', matched, true, ask), matched, 'a matched topic keeps its own answer');
  const none = answer('tell me a story about owls', nothing);
  assert.equal(none.topic, null);
  assert.equal(await withUsai('tell me a story about owls', none, false, ask), none, 'off, nothing is asked');
  assert.deepEqual(asked, []);
  const said = await withUsai('tell me a story about owls', none, true, ask);
  assert.deepEqual(asked, ['tell me a story about owls']);
  assert.equal(said.text, 'From USAi.');
  assert.equal(said.via, 'usai');
  assert.equal(said.topic, null);
  assert.deepEqual(said.steps, none.steps, 'the screens that can help stay under it');
  assert.ok(said.steps.length > 0);
});

test('when USAi gives nothing the list’s own line stands', async () => {
  const none = answer('tell me a story about owls', nothing);
  assert.equal(await withUsai('x', none, true, async () => null), none);
  assert.equal(none.via, undefined);
});

test('the words say where a question goes', () => {
  assert.match(NOTE_LOCAL, /Nothing you type leaves/);
  assert.match(NOTE_USAI, /only your question is sent to USAi/);
  assert.match(USAI_LABEL, /USAi/);
  assert.match(USAI_LABEL, /can be wrong/);
});
