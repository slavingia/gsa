import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';

import { acknowledged, makeHolder, prepare, seal, usable } from '../../expo/src/forms/submission.mjs';
import { office } from './receive.mjs';

let server;
let base;

before(async () => {
  server = createServer(await office());
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

const trip = { area: 'juniper-draw', arrive: '2027-02-06', nights: 1, people: 2, animals: true, head: 2, name: 'Jordan Rivera', storage: 'hang' };
const post = (form, envelope) => fetch(form.submit.url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(envelope) });

async function fetched(id = 'nps.backcountry-permit') {
  return (await fetch(`${base}/forms/${id}.json`)).json();
}

test('the endpoint publishes each form with its keys', async () => {
  const list = await (await fetch(`${base}/forms`)).json();
  assert.deepEqual(list.map((f) => f.id).sort(), ['nps.backcountry-permit', 'ssa.replacement-card', 'utah-dld.address-change']);
  const form = await fetched();
  assert.equal(form.submit.key.crv, 'P-256');
  assert.deepEqual(usable({ ...form, submit: { ...form.submit, url: 'https://permits.nps.gov/x' } }), []);
  assert.equal((await fetch(`${base}/forms/nps.nothing.json`)).status, 404);
});

test('a signed, sealed form is received, read and receipted', async () => {
  const form = await fetched();
  const signed = await prepare({ form, answers: trip, origins: { name: 'proved:name' }, holder: await makeHolder(), subject: 'pairwise-7' });
  const envelope = await seal(form, signed);
  const reply = await post(form, envelope);
  assert.equal(reply.status, 201);
  const receipt = await reply.json();
  assert.match(receipt.number, /^NPS-\d+$/);
  assert.ok(await acknowledged({ form, signed, receipt }));
  const received = await (await fetch(`${base}/received/nps.backcountry-permit`)).json();
  assert.deepEqual(received.at(-1).answers, trip);
  assert.equal(received.at(-1).origins.name, 'proved:name');
  const again = await post(form, envelope);
  assert.equal(again.status, 422);
  assert.equal((await again.json()).error, 'duplicate');
});

test('the endpoint refuses answers that break the published schema, and a form sent to the wrong desk', async () => {
  const form = await fetched();
  const holder = await makeHolder();
  const bad = await prepare({ form, answers: { ...trip, nights: 30 }, origins: { name: 'proved:name' }, holder, subject: 'pairwise-7' });
  const refused = await post(form, await seal(form, bad));
  assert.equal(refused.status, 422);
  assert.equal((await refused.json()).error, 'invalid_answers');

  const typed = await prepare({ form, answers: trip, origins: {}, holder, subject: 'pairwise-7' });
  assert.equal((await (await post(form, await seal(form, typed))).json()).error, 'invalid_answers');

  const card = await fetched('ssa.replacement-card');
  const good = await prepare({ form, answers: trip, origins: { name: 'proved:name' }, holder, subject: 'pairwise-7' });
  const misdirected = await fetch(card.submit.url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(await seal(form, good)) });
  assert.equal((await misdirected.json()).error, 'wrong_form');
  assert.equal((await fetch(form.submit.url, { method: 'POST', body: 'not json' })).status, 400);
});
