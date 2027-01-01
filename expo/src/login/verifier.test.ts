import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { after, test } from 'node:test';

import { createApp } from '../../../idp-mock/server.mjs';
import { ROSTER } from '../../../idp-mock/verifier.mjs';
import { nodeTransport } from '../../scripts/login-http';
import { readSample } from '../chip';
import { activeChallenge, evidenceFrom } from '../chip/evidence';
import { agentClient, codeIn, FLAG_REASONS, over } from './verifier/client';
import { A } from './words';

const servers: HttpServer[] = [];
after(() => servers.forEach((server) => (server.closeAllConnections(), server.close())));

async function mock(verifierAgents: object = {}) {
  const server = createServer();
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  servers.push(server);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  server.on('request', createApp({ issuer: base, fixtures: true, verifierAgents }));
  return base;
}

/** A phone signed in to one of the mock's invented accounts: Jordan is on the sample roster, Casey is not. */
async function phone(base: string, as: 'jordan' | 'casey', managed?: string) {
  const carry = nodeTransport();
  await carry({ url: `${base}/mock/session${as === 'casey' ? '?as=casey' : ''}`, method: 'GET' });
  return agentClient(base, carry, async () => managed ?? null);
}

const harness = (challenge: string) => {
  const url64 = (text: string) => Buffer.from(text).toString('base64url');
  return { id: url64('harness-agent'), clientDataJSON: url64(JSON.stringify({ type: 'webauthn.get', challenge, origin: 'harness' })), authenticatorData: url64('harness'), signature: url64('harness') };
};

const ADDRESS = { address1: '1 Sample St', address2: '', city: 'Sample City', state: 'DC', zip_code: '20001' };

test('a consent link gives its code, and nothing else does', () => {
  assert.equal(codeIn('https://idp.example/verify/agent/4F7K29QD'), '4F7K29QD');
  assert.equal(codeIn(' 4f7k 29qd '), '4F7K29QD');
  assert.equal(codeIn('4F7K-29QD'), '4F7K29QD');
  for (const text of ['', 'http://idp.example/verify/agent/4F7K29QD', 'https://idp.example/verify/agent/4F7K29Q', 'https://idp.example/verify/agent/../../account', 'https://idp.example/verify/passport_chip?code=4F7K29QD', '4F7K29Q0', 'ABCDEFGI']) assert.equal(codeIn(text), null, text);
  assert.ok(over('verified') && over('cancelled') && !over('awaiting_subject'));
});

test('two phones, two accounts: the agent reads the chip and attests, the person types their own number, and it ends verified', async () => {
  const base = await mock();
  const agent = await phone(base, 'jordan');
  const person = await phone(base, 'casey');
  assert.deepEqual(await person.me(), { agent: null, lapse: null }, 'someone not on a roster sees no agent mode');
  const { agent: me } = await agent.me();
  assert.deepEqual([me?.agency, me?.location_id, me?.trained_until], ['Bureau of Lakes and Ferries', 'LOC-0042', '2027-11-16']);

  const started = await agent.start();
  assert.equal(started.url, `${base}/verify/agent/${started.code}`);
  assert.equal((await agent.status(started.id)).status, 'awaiting_consent');

  const invite = await person.invitation(started.code);
  assert.equal(invite.agency, 'Bureau of Lakes and Ferries');
  assert.equal(await person.consent(started.code), started.id);
  assert.equal((await agent.status(started.id)).status, 'consented');

  const asked = await agent.ask(started.id);
  assert.equal(asked.mdl, false);
  const chip = await readSample({ activeChallenge: activeChallenge(asked.nonce) });
  const sent = await agent.chip(started.id, evidenceFrom(chip, asked.nonce, true));
  assert.ok(sent.ok, JSON.stringify(sent));
  assert.equal(sent.checked.document?.type, 'passport');

  const challenge = await agent.challenge(started.id);
  assert.deepEqual(await agent.attest(started.id, harness(challenge.challenge)), { ok: true });
  assert.equal((await person.seen(started.id)).status, 'awaiting_subject');

  const wrong = await person.finish(started.id, '000123456', '12', ADDRESS);
  assert.deepEqual(wrong, { ok: false, fields: ['ssn', 'phone'], error: A.subject.invalid });
  assert.deepEqual(await person.finish(started.id, '900123456', '+1 202 555 0123', ADDRESS), { ok: true });
  await new Promise((done) => setTimeout(done, 1400));
  const done = await agent.status(started.id);
  assert.equal(done.status, 'verified');
  assert.deepEqual(done.result, { success: true, reason: null });
  assert.ok(!JSON.stringify(done).match(/LIMA|ANA|1991|900123456|Sample St/), 'the agent reads no name, date, number or address');
});

test('the chip read must carry its photo, and an agent can stop and report', async () => {
  const base = await mock();
  const agent = await phone(base, 'jordan');
  const person = await phone(base, 'casey');
  const started = await agent.start();
  await person.consent(started.code);
  const asked = await agent.ask(started.id);
  const chip = await readSample({ activeChallenge: activeChallenge(asked.nonce) });
  const without = await agent.chip(started.id, evidenceFrom(chip, asked.nonce, false));
  assert.deepEqual(without.ok ? null : [without.code, without.error], ['portrait_missing', A.refused.portrait_missing]);
  assert.equal(await agent.flag(started.id, 'face_mismatch'), 'cancelled');
  assert.equal((await person.seen(started.id)).status, 'cancelled');
  assert.deepEqual([...FLAG_REASONS], Object.keys(A.flag.reasons));
});

test('only an agent may start, and the person cannot consent to their own check', async () => {
  const base = await mock();
  const person = await phone(base, 'casey');
  await assert.rejects(person.start(), (error: Error & { code?: string }) => error.code === 'not_an_agent');
  const agent = await phone(base, 'jordan');
  const started = await agent.start();
  await assert.rejects(agent.consent(started.code), (error: Error & { code?: string }) => error.code === 'self');
  await assert.rejects(person.invitation('ZZZZZZZZ'), (error: Error & { code?: string }) => error.code === 'not_found');
});

test('the agent screen never shows a name, and the person’s screen keeps the number in its own state', () => {
  const routes = join(__dirname, 'app');
  const agentScreen = readFileSync(join(routes, 'agent.tsx'), 'utf8');
  assert.doesNotMatch(agentScreen, /given_name|family_name|birthdate|mrz\.(name|surname|birth)|fullName/);
  assert.doesNotMatch(agentScreen, /disabled=/, 'buttons are never disabled: a press says what is missing');
  assert.match(agentScreen, /A\.flag\.open/, 'the compare and read screens carry the quiet “Something’s wrong”');
  const subject = readFileSync(join(routes, 'in-person.tsx'), 'utf8');
  assert.doesNotMatch(subject, /disabled=|console\.|localStorage|save\(|kept|router\.(push|replace)\([^)]*ssn/);
  assert.ok((subject.match(/clear\(\)|setSsn\(''\)/g)?.length ?? 0) >= 4, 'the number is cleared on leaving, on send, on refusal and on failure');
});

test('a scanned consent link opens the person’s screen with the code held, and only with the flag on', async () => {
  const { redirectSystemPath } = await import('./app/+native-intent');
  const { heldCode, holdCode } = await import('./verifier/client');
  assert.equal(redirectSystemPath({ path: 'https://idp.example/verify/agent/4F7K29QD', initial: true }, false, false, false), '/');
  assert.equal(heldCode(), null);
  assert.equal(redirectSystemPath({ path: 'https://idp.example/verify/agent/4F7K29QD', initial: true }, false, false, true), '/in-person');
  assert.equal(heldCode(), '4F7K29QD');
  holdCode(null);
  for (const path of ['https://idp.example/verify/agent/../../account', 'https://idp.example/verify/agent/4F7K29Q', 'https://idp.example/verify/agent?code=4F7K29QD']) assert.equal(redirectSystemPath({ path, initial: true }, false, false, true), '/', path);
});

test('an agent whose training lapsed, or who is on another phone, is told which', async () => {
  const lapsed = await phone(await mock({ roster: [{ ...ROSTER[0], trained_on: '2020-01-01' }] }), 'jordan');
  assert.deepEqual(await lapsed.me(), { agent: null, lapse: 'training_expired' });
  await assert.rejects(lapsed.start(), { message: A.ended.trainingExpired });

  const base = await mock({ managedDevice: 'token-from-mdm' });
  const own = await phone(base, 'jordan');
  assert.deepEqual(await own.me(), { agent: null, lapse: 'device_not_managed' });
  await assert.rejects(own.start(), { message: A.ended.deviceNotManaged });
  const work = await phone(base, 'jordan', 'token-from-mdm');
  assert.equal((await work.me()).lapse, null);
  assert.ok((await work.start()).code);
});

test('the managed phone’s token goes only on the agent’s own requests', async () => {
  const seen: [string, boolean][] = [];
  const client = agentClient('https://idp.example', async (request) => (seen.push([new URL(request.url).pathname, 'X-Login-Managed-Device' in (request.headers ?? {})]), { url: request.url, status: 404, body: '{}', csrf: 'c' }), async () => 'token');
  await client.me();
  await client.start().catch(() => {});
  await client.invitation('4F7K29QD').catch(() => {});
  assert.deepEqual(seen, [['/api/verifier_agent', true], ['/api/verifier_agent/verifications', true], ['/api/verifier_agent/consent', false]]);
});
