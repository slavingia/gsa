import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CODE, LASTS, SENDS, Service, TRIES, UNANSWERED } from './service.js';

function start() {
  let at = 1_000_000;
  let n = 0;
  const service = Service({ now: () => at, random: (bytes) => `t${bytes}-${++n}` });
  return { service, later: (ms) => { at += ms; } };
}
const secretIn = (code) => new URLSearchParams(code.slice(CODE.length)).get('s');

test('the code names the request and carries a secret, and the alert does not', () => {
  const { service } = start();
  const id = service.ask();
  const alert = service.alert();
  const code = service.code();
  assert.ok(code.startsWith(CODE));
  assert.equal(new URLSearchParams(code.slice(CODE.length)).get('r'), id);
  assert.deepEqual(Object.keys(alert).sort(), ['request', 'until']);
  assert.ok(!JSON.stringify(alert).includes(secretIn(code)));
});

test('a real secret is at least 128 bits and different every time', async () => {
  const a = Service();
  a.ask();
  const one = secretIn(a.code());
  a.ask();
  const two = secretIn(a.code());
  assert.notEqual(one, two);
  assert.ok(one.length >= 22);
  assert.match(one, /^[\w-]+$/);
});

test('the right secret signs the browser in, once', () => {
  const { service } = start();
  const request = service.ask();
  const secret = secretIn(service.code());
  const first = service.answer('approve', { request, secret });
  assert.equal(first.then, 'in');
  assert.equal(first.says[0], 'approved');
  assert.ok(first.says[1].session);
  const second = service.answer('approve', { request, secret });
  assert.deepEqual(second, { says: ['refused', { request, why: 'gone' }], then: null });
  assert.equal(service.code(), null);
});

test('an approval with no secret is refused', () => {
  const { service } = start();
  const request = service.ask();
  assert.deepEqual(service.answer('approve', { request }), { says: ['refused', { request, why: 'code' }], then: null });
  assert.equal(service.answer('approve', { request, secret: '' }).says[1].why, 'code');
});

test('wrong secrets are counted, and the request is thrown away', () => {
  const { service } = start();
  const request = service.ask();
  const secret = secretIn(service.code());
  for (let i = 1; i < TRIES; i++) assert.equal(service.answer('approve', { request, secret: 'guess' }).says[1].why, 'code');
  assert.deepEqual(service.answer('approve', { request, secret: 'guess' }), { says: ['refused', { request, why: 'gone' }], then: 'cancelled' });
  assert.equal(service.answer('approve', { request, secret }).then, null);
});

test('an answer to another request does nothing to this one', () => {
  const { service } = start();
  const old = service.ask();
  const stale = secretIn(service.code());
  const request = service.ask();
  assert.deepEqual(service.answer('approve', { request: old, secret: stale }), { says: ['refused', { request: old, why: 'gone' }], then: null });
  assert.deepEqual(service.answer('deny', { request: old }), { says: ['refused', { request: old, why: 'gone' }], then: null });
  assert.equal(service.answer('approve', { request, secret: stale }).says[1].why, 'code');
  assert.equal(service.answer('approve', { request, secret: secretIn(service.code()) }).then, 'in');
});

test('a request ends after ten minutes', () => {
  const { service, later } = start();
  const request = service.ask();
  const secret = secretIn(service.code());
  later(LASTS - 1);
  assert.ok(service.code());
  assert.equal(service.expire(), null);
  later(1);
  assert.equal(service.code(), null);
  assert.equal(service.waiting, null);
  assert.deepEqual(service.answer('approve', { request, secret }), { says: ['ran-out', { request }], then: 'expired' });
});

test('the clock running out names the request once', () => {
  const { service, later } = start();
  const request = service.ask();
  later(LASTS);
  assert.equal(service.expire(), request);
  assert.equal(service.expire(), null);
});

test('no stops the sign-in', () => {
  const { service } = start();
  const request = service.ask();
  const secret = secretIn(service.code());
  assert.deepEqual(service.answer('deny', { request }), { says: ['stopped', { request }], then: 'stopped' });
  assert.equal(service.answer('approve', { request, secret }).then, null);
});

test('a request gets a few alerts and no more', () => {
  const { service } = start();
  service.ask();
  for (let i = 0; i < SENDS; i++) assert.ok(service.alert());
  assert.equal(service.mayAlert, false);
  assert.equal(service.alert(), null);
  assert.equal(service.waiting.sends, SENDS);
});

test('alerts stop after five with no sign-in, and the request still waits', () => {
  const { service } = start();
  for (let i = 0; i < UNANSWERED; i++) {
    service.ask();
    assert.ok(service.alert());
  }
  const request = service.ask();
  assert.equal(service.alert(), null);
  // Saying no is an answer, and it is not a sign-in: the count stays.
  assert.equal(service.answer('deny', { request }).then, 'stopped');
  service.ask();
  assert.equal(service.alert(), null);
  // The request can still be answered from the app, opened by hand.
  const waiting = service.ask();
  assert.equal(service.answer('approve', { request: waiting, secret: secretIn(service.code()) }).then, 'in');
  service.ask();
  assert.ok(service.alert());
});

test('a passkey sign-in ends the request and starts the count again', () => {
  const { service } = start();
  for (let i = 0; i < UNANSWERED; i++) {
    service.ask();
    service.alert();
  }
  const request = service.ask();
  assert.ok(service.passed());
  assert.equal(service.answer('deny', { request }).then, null);
  service.ask();
  assert.ok(service.alert());
});

test('cancelling on the computer ends the request', () => {
  const { service } = start();
  const request = service.ask();
  const secret = secretIn(service.code());
  assert.equal(service.cancel(), request);
  assert.equal(service.cancel(), null);
  assert.equal(service.answer('approve', { request, secret }).then, null);
});

test('anything but approve or deny is ignored', () => {
  const { service } = start();
  const request = service.ask();
  assert.deepEqual(service.answer('end', { request }), { says: null, then: null });
  assert.ok(service.code());
});
