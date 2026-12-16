import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { make, PATH } from '../../../notify/vectors.mjs';
import { selfTest, type Vectors } from './selftest';

const vectors = JSON.parse(readFileSync(PATH, 'utf8')) as Vectors;

test('the app’s envelope reads the checked-in vectors byte for byte', async () => {
  const results = await selfTest(vectors);
  assert.equal(results.length, 14);
  assert.deepEqual(results.filter((result) => !result.ok), []);
});

test('the app’s envelope reads vectors the service makes now', async () => {
  const results = await selfTest((await make()) as Vectors);
  assert.deepEqual(results.filter((result) => !result.ok), []);
});
