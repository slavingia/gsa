import assert from 'node:assert/strict';
import { test } from 'node:test';

import { answer, suggestions, TOPICS, type Known } from './answers';

const nothing: Known = {
  refund: null, review: null, unread: 0, newest: null, forms: 0, requests: 0, mismatch: null, children: [], toAdd: null, acting: 0, income: false, irs: false, asked: false, asks: false, irsApp: false, irsSaid: null,
};
const jordan: Known = {
  ...nothing,
  refund: { amount: '$1,284', state: 'ready', to: null },
  review: { status: 'due', due: 'December 31, 2026', through: 'December 31, 2027', follow: 'January 15, 2027' },
  unread: 2, newest: { from: 'IRS', title: 'Your refund is ready' }, forms: 2, requests: 1, children: ['Sam'], toAdd: 'Mia',
};

/** With every idea behind a flag turned on, so each topic is there to be asked. */
const every = (known: Known): Known => ({ ...known, asks: true, betweenJobs: true });

test('every suggestion is answered by its own topic', () => {
  for (const entry of TOPICS) assert.equal(answer(entry.ask, every(jordan)).topic, entry.topic, entry.ask);
});

test('a topic behind a flag is not there until the flag is on', () => {
  assert.notEqual(answer('Verify someone', jordan).topic, 'verify');
  assert.notEqual(answer('how do I verify someone at my office', jordan).topic, 'verify');
  assert.ok(!suggestions(jordan).some((s) => s.topic === 'verify'));
  assert.equal(answer('how do I verify someone at my office', every(jordan)).topic, 'verify');
  assert.deepEqual(suggestions(every(jordan)).slice(0, 2).map((s) => s.topic), ['jobs', 'verify']);
  assert.ok(!suggestions(jordan).some((s) => s.topic === 'jobs'));
  assert.equal(suggestions(every(jordan)).length, 6);
});

test('a person’s own words find the topic', () => {
  const asked: [string, string][] = [
    ['where’s my tax refund??', 'refund'],
    ['When does my refund get deposited', 'refund'],
    ['can i get food stamps', 'benefits'],
    ['I lost my job, what am I eligible for?', 'benefits'],
    ['we just moved to a new apartment', 'moved'],
    ['change my address', 'moved'],
    ['I need to prove my age at a bar', 'show'],
    ['how do I get through the airport', 'show'],
    ['do I have any letters', 'messages'],
    ['what forms are waiting for me', 'forms'],
    ['what does the IRS know about me', 'records'],
    ['log in to my irs account', 'signin'],
    ['who has access to my stuff', 'activity'],
    ['add my daughter', 'family'],
    ['my mom needs me to act on her behalf', 'delegate'],
    ['I need proof of income for a fee waiver', 'income'],
    ['is my medicaid coverage ok', 'review'],
    ['where is my passport', 'cards'],
  ];
  for (const [question, topic] of asked) assert.equal(answer(question, jordan).topic, topic, question);
});

test('a question nothing matches says so and offers what can be done', () => {
  const said = answer('what is the weather in Ogden', jordan);
  assert.equal(said.topic, null);
  assert.match(said.text, /can’t answer that yet/);
  assert.equal(said.steps.length, 3);
});

test('a word inside another word does not count', () => {
  assert.equal(answer('rebar', jordan).topic, null);
  assert.equal(answer('showers', jordan).topic, null);
});

test('answers come from what the wallet holds, not from the question', () => {
  assert.match(answer('refund', jordan).text, /\$1,284 for you/);
  assert.match(answer('refund', { ...jordan, refund: { amount: '$1,284', state: 'deposited', to: 'Chase •••• 0148' } }).text, /deposited to Chase •••• 0148 today/);
  assert.match(answer('refund', nothing).text, /no refund waiting/);
  assert.match(answer('medicaid', jordan).text, /due December 31, 2026/);
  assert.match(answer('medicaid', { ...jordan, review: { ...jordan.review!, status: 'follow' } }).text, /coverage continues/);
  assert.equal(answer('medicaid', nothing).steps[0].href, '/benefits');
  assert.match(answer('forms', jordan).text, /^2 forms are filled in .* 1 request is waiting/);
  assert.match(answer('messages', jordan).text, /2 new messages.*IRS: “Your refund is ready”/);
  assert.match(answer('my kids', jordan).text, /^Sam is on your Family card\. You can add Mia/);
});

test('no answer promises a benefit or says an agency has agreed', () => {
  for (const known of [nothing, jordan, every(jordan), { ...jordan, irsApp: true }, { ...jordan, irsApp: true, irsSaid: 'declined' as const }, { ...jordan, irsApp: true, irsSaid: 'approved' as const }]) {
    for (const entry of TOPICS) {
      const { text } = answer(entry.ask, known);
      assert.doesNotMatch(text, /\byou are eligible\b|\byou qualify\b|\bapproved\b/i, entry.ask);
    }
  }
});

test('suggestions lead with what is waiting and never pass six', () => {
  assert.deepEqual(suggestions(jordan).map((s) => s.topic), ['refund', 'review', 'benefits', 'moved', 'show', 'forms']);
  assert.deepEqual(suggestions(nothing).map((s) => s.topic), ['benefits', 'moved', 'show', 'records', 'signin', 'activity']);
  assert.equal(suggestions({ ...jordan, asked: true })[0].topic, 'request');
  assert.ok(!suggestions({ ...jordan, mismatch: 'Addresses differ' }).some((s) => s.topic === 'moved'));
});

test('every step leads somewhere', () => {
  for (const known of [nothing, jordan, every(jordan), { ...jordan, asked: true, irs: true, mismatch: 'Addresses differ' }, { ...jordan, irsApp: true }, { ...jordan, irsApp: true, irsSaid: 'declined' as const }, { ...jordan, irsApp: true, irsSaid: 'approved' as const }]) {
    for (const entry of TOPICS) {
      const { steps } = answer(entry.ask, known);
      assert.ok(steps.length > 0, entry.ask);
      for (const step of steps) assert.ok(step.href || step.need || step.tab || step.app || step.asks, `${entry.ask}: ${step.title}`);
    }
  }
});

test('where a refund is comes from the IRS app, and only once the person agrees there', () => {
  const there: Known = { ...jordan, irsApp: true };
  // Before the IRS app has said anything, America names no amount and offers one thing: to ask.
  const first = answer('Where is my refund?', there);
  assert.doesNotMatch(first.text, /\$|1,284/);
  assert.deepEqual(first.steps.map((step) => step.asks), ['refund']);
  assert.equal(first.from, undefined);
  // A no in the IRS app shares nothing, and asking again is still there.
  const no = answer('Where is my refund?', { ...there, irsSaid: 'declined' });
  assert.match(no.text, /told America nothing/);
  assert.doesNotMatch(no.text, /\$|1,284/);
  assert.deepEqual(no.steps.map((step) => step.asks), ['refund']);
  // A yes brings the answer back, marked as the IRS app's, with the card to act on.
  const yes = answer('Where is my refund?', { ...there, irsSaid: 'approved' });
  assert.match(yes.text, /\$1,284 refund is ready/);
  assert.equal(yes.from?.mark, 'irs');
  assert.deepEqual(yes.steps.map((step) => step.href), ['/refund']);
  // Once an account is chosen here the wallet holds its own receipt, so nothing needs asking.
  const sent = answer('refund', { ...there, refund: { amount: '$1,284', state: 'sending', to: 'Chase •••• 0148' } });
  assert.match(sent.text, /on its way to Chase •••• 0148/);
  assert.deepEqual(sent.steps.map((step) => step.asks), [undefined]);
  // With no IRS app to ask, the wallet answers from the card it holds, as it always did.
  assert.deepEqual(answer('refund', jordan).steps.map((step) => step.href), ['/refund']);
});
