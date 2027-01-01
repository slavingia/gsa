import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
require('tsx/cjs');
require('./stub-images.cjs');
const platform = { OS: 'ios' };
const replies = [];
const opened = [];
const stub = (id, exports) => { require.cache[require.resolve(id)] = { loaded: true, exports }; };
stub('react', { useSyncExternalStore: (_, get) => get() });
stub('react-native', { Platform: platform, Linking: { openURL: async (url) => { opened.push(url); } } });
stub('../src/proof/simulator', {
  returnSignIn: async (request, name) => { replies.push({ request, name }); },
});

const {
  advanceHandoff, askedToSignIn, beginAppSignIn, chooseScenario, finishHandoff, useWallet: wallet,
} = require('../src/store');
const request = () => ({ iat: Math.floor(Date.now() / 1000), nonce: randomBytes(32).toString('base64url') });
const step = () => wallet().handoff;

test('Login with America goes straight to the face check, asked for on the phone or by the IRS app', async () => {
  // Someone not yet verified starts the ID check instead.
  chooseScenario('first');
  askedToSignIn('irs', 'local');
  assert.equal(step(), null);
  assert.equal(wallet().surface, 'start');

  chooseScenario('verified');
  askedToSignIn('irs', 'local');
  assert.equal(step().step, 'face');
  await finishHandoff(step());
  assert.equal(step(), null);
  assert.equal(wallet().sessions.length, 0);
  assert.equal(replies.length, 0);
  assert.deepEqual(opened.splice(0), ['irs-concept://signed-in?state=local&cancelled=1&from=america']);

  chooseScenario('first');
  const first = request();
  beginAppSignIn(first, false);
  assert.equal(step().step, 'face');
  const face = step();
  assert.equal(face.step, 'face');
  await finishHandoff(face, true);
  assert.equal(replies.length, 0);
  await finishHandoff(face);
  advanceHandoff(face);
  assert.equal(step(), null);
  assert.deepEqual(replies.splice(0), [{ request: first, name: undefined }]);
});

test('only the current review can release the verified name, once', async () => {
  beginAppSignIn(request(), true);
  advanceHandoff(step());
  const old = step();
  const next = request();
  beginAppSignIn(next, false);
  await finishHandoff(old, true);
  assert.equal(replies.length, 0);
  advanceHandoff(step());
  const review = step();
  assert.equal(review.step, 'review');
  await Promise.all([finishHandoff(review, true), finishHandoff(review, true)]);
  assert.equal(step(), null);
  assert.deepEqual(replies.splice(0), [{ request: next, name: 'Jordan Rivera' }]);
  assert.equal(wallet().log[0].title, 'IRS app');
});

test('an expired or unknown request or another person cannot confirm', async () => {
  beginAppSignIn({ ...request(), iat: 0 }, true);
  advanceHandoff(step());
  assert.equal(step().step, 'expired');
  await finishHandoff(step(), true);
  beginAppSignIn(undefined, false);
  assert.equal(step().step, 'rejected');
  await finishHandoff(step(), true);
  chooseScenario('casey-verified');
  beginAppSignIn(request(), false);
  assert.equal(step().step, 'different');
  await finishHandoff(step(), true);
  assert.equal(wallet().personaId, 'casey');
  assert.equal(replies.length, 0);
});
