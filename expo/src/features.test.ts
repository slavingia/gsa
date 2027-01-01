import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FEATURES, featuresIn, SHELVED } from './features';
import { FLAGS } from './flags';
import { SCENARIOS } from './scenarios';

test('every feature is off in both apps until something turns it on', () => {
  for (const feature of FEATURES) assert.deepEqual(FLAGS[feature], { concept: false, production: false }, feature);
});

test('a link names the features it wants, and nothing else', () => {
  assert.deepEqual(featuresIn(null), []);
  assert.deepEqual(featuresIn(''), []);
  assert.deepEqual(featuresIn('sealedFacts, yourProofs'), ['yourProofs', 'sealedFacts']);
  assert.deepEqual(featuresIn('wallet,constructor,passkey'), []);
  assert.deepEqual(featuresIn('all'), FEATURES.filter((feature) => !SHELVED.includes(feature)));
  assert.ok(!featuresIn('all').includes('accountClaim'), 'all leaves a shelved feature out');
  assert.deepEqual(featuresIn('accountClaim'), ['accountClaim']);
  assert.deepEqual(featuresIn('askUsai'), ['askUsai']);
  assert.ok(!featuresIn('all').includes('askUsai'), 'all never turns on the one flag that sends what is typed');
  assert.ok(!featuresIn('all').includes('factGraph'), 'nor the IRS’s Fact Graph, which is off until someone names it');
  assert.deepEqual(featuresIn('all,accountClaim,askUsai,factGraph'), [...FEATURES]);
});

test('every feature has a start that shows it unless it is shelved, and the starts that came before use none', () => {
  for (const feature of FEATURES) assert.equal(SCENARIOS.some((s) => s.features?.includes(feature)), !SHELVED.includes(feature), feature);
  for (const id of ['first', 'america', 'home', 'forms', 'casey-home', 'benefits', 'trump', 'verified', 'renewal', 'mismatch', 'tow', 'income', 'records', 'notices', 'api', 'casey', 'casey-verified', 'ana', 'ana-verified']) {
    const start = SCENARIOS.find((s) => s.id === id);
    assert.ok(start && !start.features, id);
  }
});
