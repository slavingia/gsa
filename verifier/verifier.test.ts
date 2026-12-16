import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';

import { sampleHolder } from '../expo/src/mdoc/sample';
import { SAMPLE_TRUST } from '../expo/src/mdoc/trust';
import * as annexC from '../expo/src/online/annexc';
import * as openid4vp from '../expo/src/online/openid4vp';
import { unb64u } from '../expo/src/online/b64';
import { uncbor } from '../expo/src/online/cbor';
import { makeTestChain } from '../signer/dev-ca.mjs';
import { DEFAULT_POLICY, identity } from '../signer/sign.mjs';
import { handler } from './server';
import { createVerifier, type Config, type Started } from './verify';

const ORIGIN = 'https://www.example.gov';
const KEY = 'test-key-not-a-secret';
const client = { name: 'example', keySha256: createHash('sha256').update(KEY).digest('hex'), origins: [ORIGIN] };

function setup(over: Partial<Config> = {}) {
  let now = Date.now();
  const config: Config = { clients: [client], trust: [SAMPLE_TRUST], sampleTrust: true, ttlMs: 300_000, now: () => now, ...over };
  return { verifier: createVerifier(config), tick: (ms: number) => (now += ms) };
}

/** A sample wallet: reads the request as the page's origin presents it, has a sample person answer, and seals it. */
async function wallet(request: Started['requests'][number], origin = ORIGIN, person = 'jordan') {
  const read = request.protocol === 'org-iso-mdoc' ? annexC.readRequest(request.data as never, origin) : openid4vp.readRequest(request.data as never, origin);
  return read.seal(await sampleHolder({ request: read.items, sessionTranscript: read.sessionTranscript, person }));
}

for (const protocol of ['org-iso-mdoc', 'openid4vp-v1-unsigned'] as const)
  test(`${protocol}: a sample ID checks out and only the asked-for details come back`, async () => {
    const { verifier } = setup();
    const started = await verifier.start(client, { origin: ORIGIN, use: 'birth', protocols: [protocol] });
    assert.equal(started.requests.length, 1);
    const result = await verifier.finish(client, started.id, { protocol, data: await wallet(started.requests[0]) });
    assert.equal(result.ok, true, JSON.stringify(result.checks));
    assert.equal(result.issuer.trustSource, 'sample');
    const [ns] = Object.keys(result.elements);
    assert.deepEqual(Object.keys(result.elements[ns]).sort(), ['birth_date', 'family_name', 'given_name']);
  });

test('an answer made for another site fails and passes on nothing', async () => {
  const { verifier } = setup();
  const started = await verifier.start(client, { origin: ORIGIN, use: 'age', protocols: ['openid4vp-v1-unsigned'] });
  const result = await verifier.finish(client, started.id, { protocol: 'openid4vp-v1-unsigned', data: await wallet(started.requests[0], 'https://evil.example') });
  assert.equal(result.ok, false);
  assert.deepEqual(result.elements, {});
});

test('without a trust list that vouches for the issuer, nothing passes', async () => {
  const { verifier } = setup({ trust: [], sampleTrust: false });
  const started = await verifier.start(client, { origin: ORIGIN, use: 'age', protocols: ['org-iso-mdoc'] });
  const result = await verifier.finish(client, started.id, { protocol: 'org-iso-mdoc', data: await wallet(started.requests[0]) });
  assert.equal(result.ok, false);
  assert.equal(result.issuer.trusted, false);
  assert.deepEqual(result.elements, {});
});

test('a request is answered once, and not after it expires', async () => {
  const { verifier, tick } = setup();
  const started = await verifier.start(client, { origin: ORIGIN, use: 'age', protocols: ['org-iso-mdoc'] });
  const data = await wallet(started.requests[0]);
  await verifier.finish(client, started.id, { protocol: 'org-iso-mdoc', data });
  await assert.rejects(verifier.finish(client, started.id, { protocol: 'org-iso-mdoc', data }), { status: 404 });
  const late = await verifier.start(client, { origin: ORIGIN, use: 'age', protocols: ['org-iso-mdoc'] });
  const lateData = await wallet(late.requests[0]);
  tick(301_000);
  await assert.rejects(verifier.finish(client, late.id, { protocol: 'org-iso-mdoc', data: lateData }), { status: 410 });
});

test('a client asks only from its own origins, for a known use, in a protocol it was offered', async () => {
  const { verifier } = setup();
  await assert.rejects(verifier.start(client, { origin: 'https://other.gov', use: 'age' }), { status: 403 });
  await assert.rejects(verifier.start(client, { origin: ORIGIN, use: 'ssn' }), { status: 400 });
  const started = await verifier.start(client, { origin: ORIGIN, use: 'age', protocols: ['org-iso-mdoc'] });
  await assert.rejects(verifier.finish(client, started.id, { protocol: 'openid4vp-v1-unsigned', data: {} }), { status: 400 });
});

test('without reader certificates it offers the unsigned requests only', async () => {
  const { verifier } = setup();
  const started = await verifier.start(client, { origin: ORIGIN, use: 'age' });
  assert.deepEqual(started.requests.map((r) => r.protocol), ['org-iso-mdoc', 'openid4vp-v1-unsigned']);
});

test('over HTTP: a key is required, and the log carries no personal details', async () => {
  const { verifier } = setup();
  const lines: Record<string, unknown>[] = [];
  const server = createServer(handler(verifier, { sampleTrust: true, trust: ['sample'], signed: { annexC: false, openid4vp: false } }, (l) => lines.push(l)));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const post = (path: string, body: unknown, key = KEY) => fetch(base + path, { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  try {
    assert.equal((await post('/v1/requests', { origin: ORIGIN, use: 'birth' }, 'wrong')).status, 401);
    const res = await post('/v1/requests', { origin: ORIGIN, use: 'birth', protocols: ['org-iso-mdoc'] });
    assert.equal(res.status, 201);
    const started = (await res.json()) as Started;
    const done = await post(`/v1/requests/${started.id}/response`, { protocol: 'org-iso-mdoc', data: await wallet(started.requests[0]) });
    const result = (await done.json()) as { ok: boolean; elements: Record<string, Record<string, unknown>> };
    assert.equal(result.ok, true);
    const values = Object.values(result.elements).flatMap((e) => Object.values(e)).map(String);
    assert.equal(lines.length, 1);
    for (const v of values) assert.ok(!JSON.stringify(lines).includes(v), `the log holds ${v}`);
  } finally {
    server.close();
  }
});

test('with reader certificates the requests are signed, and a signed answer still checks out', async () => {
  const chain = makeTestChain({ dns: 'www.example.gov' });
  const id = identity(chain.keyPem, chain.chainPem);
  const { verifier } = setup({ signer: { origins: [ORIGIN], apple: id, google: id, googleMetadata: 'bWV0YWRhdGE', policy: DEFAULT_POLICY } });
  const started = await verifier.start(client, { origin: ORIGIN, use: 'age' });
  assert.deepEqual(started.requests.map((r) => r.protocol), ['org-iso-mdoc', 'openid4vp-v1-signed', 'openid4vp-v1-unsigned']);
  const annex = started.requests[0];
  assert.equal(annexC.readerOf(uncbor(unb64u(annex.data.deviceRequest as string)), annexC.readRequest(annex.data as never, ORIGIN).sessionTranscript).valid, true);
  const signed = started.requests[1];
  const read = openid4vp.readSignedRequest(signed.data as { request: string }, ORIGIN);
  const data = read.seal(await sampleHolder({ request: read.items, sessionTranscript: read.sessionTranscript, person: 'jordan' }));
  const result = await verifier.finish(client, started.id, { protocol: 'openid4vp-v1-signed', data });
  assert.equal(result.ok, true, JSON.stringify(result.checks));
});
