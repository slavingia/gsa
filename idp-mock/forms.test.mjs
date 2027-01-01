import assert from 'node:assert/strict';
import { createHash, createPublicKey, randomUUID, verify } from 'node:crypto';
import { createServer } from 'node:http';
import { after, test } from 'node:test';

import { makeDeviceKey, makeDeviceSigner, open, seal } from '../notify/envelope.mjs';
import { createForms, PUBLISHED } from './forms.mjs';
import { createApp } from './server.mjs';

// A phone with nothing but Web Crypto, so the contract is checked without the app's own code.
const sha = (text) => createHash('sha256').update(text).digest('base64url');
const thumbprint = ({ crv, kty, x, y }) => sha(JSON.stringify({ crv, kty, x, y }));
const [VOLUNTEER, FEEDBACK] = PUBLISHED;
const VERIFIED = { email: 'jordan.rivera@example.com', identity_verified: true, profile: { given_name: 'Jordan', family_name: 'Rivera', birthdate: '1988-04-12', address: '1 Sample St, Sample City, DC 20001' } };

function rig(options = {}) {
  let clock = Date.parse('2027-01-01T12:00:00Z');
  const people = { jordan: VERIFIED, casey: { email: 'casey.morgan@example.com', identity_verified: false, profile: null } };
  const idp = { accountId: (bearer) => people[bearer] && bearer, account: (bearer) => people[bearer] };
  const forms = createForms({ idp, issuer: 'https://idp.example', now: () => clock, desk: false, ...options });
  const call = (method, path, bearer, body) => forms.handle({ method, path, bearer, body });
  return { forms, call, tick: (ms) => (clock += ms) };
}

async function phone(started) {
  const [forOpening, forSigning] = [await makeDeviceKey(), await makeDeviceSigner()];
  const device = thumbprint(forSigning.jwk);
  const up = (about) => ({ agency: started.issuer, recipient: started.subject, reply: about, device });
  const toEach = async (keys, body, about) => Object.fromEntries(await Promise.all(keys.map(async (key) => [key.kid, await seal({ body, context: up(about), deviceJwk: key.seal, signingKey: forSigning.privateKey })])));
  return {
    device: forSigning.jwk,
    answers: (record) => toEach(started.keys, { types: started.form.digest, record, documents: [], back: forOpening.jwk }, `form/${started.form.id}/${started.form.version}/${started.id}`),
    reply: (keys, id, text) => toEach(keys, { kind: 'reply', text }, `form/${started.id}/${id}`),
    read: (letter) => open({ envelope: letter.envelopes[device], context: { agency: started.issuer, recipient: started.subject, category: 'status', template: `form/${started.id}/${letter.id}`, device }, privateKey: forOpening.privateKey, agencyJwk: started.keys.find((key) => key.kid === letter.signed_by).sign }),
  };
}

const begin = async (r, form = VOLUNTEER, who = 'jordan') => (await r.call('POST', `/api/forms/${form.id}/submissions`, who, { version: form.version, consent: form.prefill })).json;
async function sent(r, form, who) {
  const started = await begin(r, form, who);
  const mine = await phone(started);
  const envelopes = await mine.answers({ hours: 4 });
  const path = `/api/form_submissions/${started.id}`;
  return { started, mine, envelopes, path, answer: await r.call('PUT', path, who ?? 'jordan', { device: mine.device, envelopes }) };
}

test('a form is public, and starting one needs the account, the version and the whole list of what it shares', async () => {
  const r = rig();
  const form = (await r.call('GET', `/api/forms/${VOLUNTEER.id}`)).json;
  assert.equal(form.digest, sha(form.definition));
  assert.equal(JSON.parse(form.definition).name, 'Volunteer application');
  assert.equal((await r.call('GET', `/api/forms/${randomUUID()}`)).status, 404);

  const start = (who, body) => r.call('POST', `/api/forms/${VOLUNTEER.id}/submissions`, who, body);
  const said = async (...args) => ((a) => [a.status, a.json.error])(await start(...args));
  assert.deepEqual(await said(null, {}), [401, 'unauthorized']);
  assert.deepEqual(await said('jordan', { version: 9 }), [409, 'version_changed']);
  assert.deepEqual(await said('jordan', { version: 1, consent: ['given_name'] }), [422, 'consent_needed']);
  assert.deepEqual(await said('casey', { version: 1, consent: VOLUNTEER.prefill }), [403, 'identity_verification_needed']);
  const started = await start('jordan', { version: 1, consent: VOLUNTEER.prefill });
  assert.equal(started.status, 201);
  assert.deepEqual(started.json.keys.map((key) => key.role), ['current', 'spare']);
  assert.ok(started.json.keys.every((key) => !key.seal.d && !key.sign.d), 'only public keys leave');
  assert.equal(started.json.prefill.given_name, 'Jordan');
  r.forms.agency.retire(VOLUNTEER.id);
  assert.deepEqual(await said('jordan', { version: 1, consent: VOLUNTEER.prefill }), [410, 'retired']);
  const late = await r.call('PUT', `/api/form_submissions/${started.json.id}`, 'jordan', {});
  assert.deepEqual([late.status, late.json.error], [409, 'retired'], 'a form that closed takes nothing that was already begun');
});

test('what comes up is sealed to both keys and signed by the phone, or it is refused', async () => {
  const r = rig();
  const { started, mine, envelopes, path, answer } = await sent(r);
  assert.equal(answer.status, 200, JSON.stringify(answer.json));
  assert.equal(answer.json.status, 'submitted');
  assert.deepEqual(await r.forms.agency.identity(started.id), started.prefill);
  assert.deepEqual((await r.forms.agency.read(started.id)).record, { hours: 4 });

  const again = await r.call('PUT', path, 'jordan', { device: mine.device, envelopes });
  assert.deepEqual(again.json, answer.json, 'sending the same again gets the same receipt');
  assert.equal((await r.call('PUT', path, 'jordan', { device: mine.device, envelopes: await mine.answers({ hours: 5 }) })).json.error, 'already_sent');
  assert.equal((await r.call('PUT', path, 'casey', {})).status, 404, 'someone else’s form is not there');

  const other = await begin(r);
  const theirs = await phone(other);
  const good = await theirs.answers({ hours: 1 });
  const put = async (body) => (await r.call('PUT', `/api/form_submissions/${other.id}`, 'jordan', { device: theirs.device, ...body })).json.error;
  const [first, second] = Object.keys(good);
  assert.equal(await put({ envelopes: {} }), 'invalid_envelope');
  assert.equal(await put({ envelopes: { [first]: good[first] } }), 'keys_changed', 'one key left out');
  assert.equal(await put({ envelopes: { ...good, [second]: { ...good[second], ct: good[first].ct } } }), 'invalid_signature');
  assert.equal(await put({ envelopes }), 'invalid_signature', 'answers sealed for another submission');
  assert.equal(await put({ envelopes: good, device: { kty: 'RSA' } }), 'invalid_device');
  r.forms.agency.rotate();
  assert.equal(await put({ envelopes: good }), 'keys_changed', 'the agency changed its keys');
});

test('the receipt is signed with a published RS256 key and names exactly what was sent', async () => {
  const r = rig();
  const { started, mine, envelopes, answer } = await sent(r);
  const [head, claims, signature] = answer.json.statement.split('.');
  const json = (text) => JSON.parse(Buffer.from(text, 'base64url'));
  assert.deepEqual(json(head), { alg: 'RS256', typ: 'form-statement+jwt', kid: r.forms.jwk().kid });
  assert.ok(verify('sha256', Buffer.from(`${head}.${claims}`), createPublicKey({ key: r.forms.jwk(), format: 'jwk' }), Buffer.from(signature, 'base64url')));
  const said = json(claims);
  assert.deepEqual([said.iss, said.aud, said.sub, said.submission, said.device], ['https://idp.example/', started.issuer, started.subject, started.id, thumbprint(mine.device)]);
  assert.deepEqual(said.form, started.form);
  for (const [kid, { epk, salt, iv, ct, sig }] of Object.entries(envelopes)) assert.equal(said.envelopes[kid], sha([epk, salt, iv, ct, sig].join('\n')));
});

test('the agency writes, the phone reads it once and answers, and a form that ran out takes no more', async () => {
  const r = rig();
  const { started, mine, path } = await sent(r, FEEDBACK);
  await r.forms.agency.write(started.id, { kind: 'question', ask: 'Which day?' });
  const inbox = (await r.call('GET', `${path}/messages`, 'jordan')).json;
  assert.equal(inbox.messages.length, 1);
  assert.deepEqual(await mine.read(inbox.messages[0]), { kind: 'question', ask: 'Which day?' });
  assert.equal((await r.call('DELETE', `${path}/messages/${inbox.messages[0].id}`, 'jordan')).status, 204);
  assert.equal((await r.call('GET', `${path}/messages`, 'jordan')).json.messages.length, 0);

  const id = randomUUID();
  const envelopes = await mine.reply(inbox.keys, id, 'Sunday');
  const reply = (at, body) => r.call('PUT', `${path}/messages/${at}`, 'jordan', body);
  assert.equal((await reply(id, { envelopes })).status, 201);
  assert.equal((await reply(id, { envelopes })).status, 200, 'the same again is a retry');
  assert.equal((await reply(id, { envelopes: await mine.reply(inbox.keys, id, 'Saturday') })).json.error, 'id_taken');
  assert.equal((await reply(randomUUID(), { envelopes })).json.error, 'invalid_signature', 'sealed for another message');
  assert.equal((await r.forms.agency.readReply(started.id, id)).text, 'Sunday');
  r.forms.agency.expire(started.id);
  assert.equal((await reply(randomUUID(), { envelopes })).status, 410);
});

const servers = [];
after(() => servers.forEach((server) => (server.closeAllConnections(), server.close())));

test('over HTTP: a change needs the token from an earlier answer, and the sample agency answers by itself', async () => {
  const server = createServer();
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  servers.push(server);
  const base = `http://127.0.0.1:${server.address().port}`;
  server.on('request', createApp({ issuer: base, fixtures: true }));
  const signedIn = await fetch(`${base}/mock/session`, { redirect: 'manual' });
  const cookie = signedIn.headers.getSetCookie()[0].split(';')[0];
  const ask = async (method, path, body, token) => {
    const response = await fetch(`${base}${path}`, { method, headers: { Cookie: cookie, 'Content-Type': 'application/json', ...(token ? { 'X-CSRF-Token': token } : {}) }, body: body && JSON.stringify(body) });
    return { status: response.status, token: response.headers.get('x-csrf-token'), json: response.status === 204 ? null : await response.json() };
  };
  assert.equal((await ask('GET', `/api/forms/${FEEDBACK.id}`)).token, null, 'a published form says nothing about who asks');
  const starting = [`/api/forms/${FEEDBACK.id}/submissions`, { version: FEEDBACK.version, consent: [] }];
  const without = await ask('POST', ...starting);
  assert.deepEqual([without.status, without.json], [422, { error: 'csrf' }]);
  const { token } = await ask('GET', '/api/form_submissions');
  const started = (await ask('POST', ...starting, token)).json;
  const mine = await phone(started);
  await ask('PUT', `/api/form_submissions/${started.id}`, { device: mine.device, envelopes: await mine.answers({ again: true }) }, token);
  const [one] = (await ask('GET', '/api/form_submissions')).json.submissions;
  assert.deepEqual([one.status, one.messages_waiting, one.agency], ['acknowledged', 1, 'Bureau of Lakes and Ferries']);
  const certs = (await (await fetch(`${base}/api/openid_connect/certs`)).json()).keys;
  assert.deepEqual(certs.map((key) => key.alg), ['ES256', 'RS256']);
  assert.equal((await fetch(`${base}/api/form_submissions`)).status, 401);
});
