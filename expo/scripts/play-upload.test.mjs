import assert from 'node:assert/strict';
import { generateKeyPairSync, createVerify } from 'node:crypto';
import { test } from 'node:test';

import { assertion, SCOPE, upload } from './play-upload.mjs';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const SECRET = privateKey.export({ type: 'pkcs8', format: 'pem' });
const account = { client_email: 'uploader@example.iam.gserviceaccount.com', private_key: SECRET };

const reply = (body, status = 200) => ({ ok: status < 300, status, text: async () => (body === undefined ? '' : JSON.stringify(body)) });

function fake(overrides = {}) {
  const calls = [];
  const fetcher = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    const u = String(url);
    if (u === 'https://oauth2.googleapis.com/token') return overrides.token ?? reply({ access_token: 'ya29.token' });
    if (u.endsWith('/edits') && init.method === 'POST') return reply({ id: 'edit1' });
    if (u.includes('/bundles?uploadType=media')) return overrides.bundle ?? reply({ versionCode: 42 });
    if (u.includes('/tracks/')) return reply({});
    if (u.endsWith(':commit')) return overrides.commit ?? reply({ id: 'edit1' });
    return reply({ error: { message: 'unexpected' } }, 404);
  };
  return { calls, fetcher };
}

test('the token request is a JWT the service account signed, for the Play scope', () => {
  const jwt = assertion(account, 1000);
  const [head, claims, signature] = jwt.split('.');
  assert.deepEqual(JSON.parse(Buffer.from(head, 'base64url')), { alg: 'RS256', typ: 'JWT' });
  assert.deepEqual(JSON.parse(Buffer.from(claims, 'base64url')), { iss: account.client_email, scope: SCOPE, aud: 'https://oauth2.googleapis.com/token', iat: 1000, exp: 1600 });
  assert.ok(createVerify('RSA-SHA256').update(`${head}.${claims}`).verify(publicKey, Buffer.from(signature, 'base64url')));
});

test('an upload opens an edit, sends the bundle, assigns the track and commits, in that order', async () => {
  const { calls, fetcher } = fake();
  const code = await upload({ account, packageName: 'gov.example.america', bundle: Buffer.from('aab'), fetcher, now: () => 1000 });
  assert.equal(code, 42);
  assert.deepEqual(calls.map((c) => `${c.init.method} ${c.url}`), [
    'POST https://oauth2.googleapis.com/token',
    'POST https://androidpublisher.googleapis.com/androidpublisher/v3/applications/gov.example.america/edits',
    'POST https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/gov.example.america/edits/edit1/bundles?uploadType=media',
    'PUT https://androidpublisher.googleapis.com/androidpublisher/v3/applications/gov.example.america/edits/edit1/tracks/internal',
    'POST https://androidpublisher.googleapis.com/androidpublisher/v3/applications/gov.example.america/edits/edit1:commit',
  ]);
  assert.equal(calls[3].init.body, JSON.stringify({ track: 'internal', releases: [{ status: 'draft', versionCodes: ['42'] }] }));
  assert.equal(calls[2].init.headers['content-type'], 'application/octet-stream');
  for (const call of calls.slice(1)) assert.equal(call.init.headers.authorization, 'Bearer ya29.token');
  assert.equal(new URLSearchParams(calls[0].init.body).get('grant_type'), 'urn:ietf:params:oauth:grant-type:jwt-bearer');
});

test('the private key never leaves in a request, only a signature of it', async () => {
  const { calls, fetcher } = fake();
  await upload({ account, packageName: 'gov.example.america', bundle: Buffer.from('aab'), fetcher });
  for (const call of calls) {
    assert.ok(!String(call.url).includes('PRIVATE KEY'));
    assert.ok(!String(call.init.body ?? '').includes('PRIVATE KEY'));
  }
});

test('a refusal says which step and why, and shows no secret', async () => {
  const { fetcher } = fake({ bundle: reply({ error: { message: 'APK specifies a version code that has already been used.' } }, 403) });
  await assert.rejects(upload({ account, packageName: 'gov.example.america', bundle: Buffer.from('aab'), fetcher }), (error) => {
    assert.match(error.message, /Uploading the bundle failed with 403: APK specifies a version code that has already been used/);
    assert.ok(!error.message.includes('ya29') && !error.message.includes('PRIVATE KEY'));
    return true;
  });
  const none = fake({ token: reply({}) });
  await assert.rejects(upload({ account, packageName: 'gov.example.america', bundle: Buffer.from('aab'), fetcher: none.fetcher }), /returned none/);
  assert.equal(none.calls.length, 1);
});

test('a bad package, track or status is refused before anything is sent', async () => {
  const { calls, fetcher } = fake();
  for (const bad of [{ packageName: '../x' }, { packageName: 'gov.example.america', track: 'a/b' }, { packageName: 'gov.example.america', status: 'live' }]) {
    await assert.rejects(upload({ account, bundle: Buffer.from('aab'), fetcher, ...bad }));
  }
  assert.equal(calls.length, 0);
});
