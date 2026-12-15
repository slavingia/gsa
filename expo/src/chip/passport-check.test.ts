import assert from 'node:assert/strict';
import { test } from 'node:test';

import { passportRows } from './passport-check';

const met = { genuine: true, current: true, photo: true, evidence: true };

test('a genuine, in-date passport is valid and its photo is only read, never called a match', () => {
  const [book, photo] = passportRows(met);
  assert.deepEqual([book.result, book.tone], ['Valid', 'good']);
  assert.deepEqual([photo.result, photo.tone], ['Read', 'plain']);
  assert.match(photo.sub, /Not done here/);
});

test('an expired passport and a failed signature are told apart', () => {
  assert.equal(passportRows({ ...met, current: false, evidence: false })[0].result, 'Expired');
  assert.equal(passportRows({ ...met, genuine: false, evidence: false })[0].result, 'Not valid');
  assert.equal(passportRows({ ...met, genuine: false, current: false, evidence: false })[0].result, 'Not valid');
});

test('a chip with no photo says so', () => {
  const photo = passportRows({ ...met, photo: false, evidence: false })[1];
  assert.deepEqual([photo.result, photo.tone], ['Missing', 'bad']);
});
