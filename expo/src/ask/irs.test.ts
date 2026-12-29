import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readReply, STATE } from './irs';

const asking = 'q7Tn-0aV_3xLmZ9c';

test('an answer counts only with the state that went out with the question', () => {
  assert.ok(STATE.test(asking));
  assert.equal(readReply(asking, { state: asking, answer: 'approved' }), 'approved');
  assert.equal(readReply(asking, { state: asking, answer: 'declined' }), 'declined');
  assert.equal(readReply(asking, { state: 'q7Tn-0aV_3xLmZ9d', answer: 'approved' }), null);
  assert.equal(readReply(asking, { answer: 'approved' }), null);
  // Nothing was asked, so nothing can be answered.
  assert.equal(readReply(null, { state: asking, answer: 'approved' }), null);
  assert.equal(readReply('', { state: '', answer: 'approved' }), null);
});

test('an answer says only what the IRS app can say', () => {
  for (const answer of ['approved', 'none', 'declined']) assert.equal(readReply(asking, { state: asking, answer }), answer);
  for (const answer of ['', 'yes', 'Approved', 'sending', 'sent', '$1,284', 'approved '.trim() + ';', undefined]) assert.equal(readReply(asking, { state: asking, answer }), null, String(answer));
});
