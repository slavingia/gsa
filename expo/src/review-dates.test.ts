import assert from 'node:assert/strict';
import { test } from 'node:test';

import { reviewDates } from './review-dates';

test('in December 2026 the review has the dates the site’s pictures show', () => {
  assert.deepEqual(reviewDates(new Date(2026, 11, 29)), {
    due: 'December 31, 2026', through: 'December 31, 2027', thru: '12/2027',
    followUp: { due: 'January 15, 2027', covered: 'January 31, 2027' },
    snap: { due: 'January 31, 2027', through: 'July 31, 2027' },
  });
});

test('the last day of a month and a leap year end on real days', () => {
  assert.equal(reviewDates(new Date(2027, 0, 31)).followUp.covered, 'February 28, 2027');
  assert.equal(reviewDates(new Date(2027, 1, 3)).through, 'February 29, 2028');
  assert.equal(reviewDates(new Date(2027, 11, 1)).followUp.due, 'January 15, 2028');
});

test('the review is never overdue, on any day of three years', () => {
  for (let day = 0; day < 1096; day++) {
    const today = new Date(2026, 11, 31 + day);
    const { due, followUp, snap, through } = reviewDates(today);
    const order = [today, due, followUp.due, followUp.covered, snap.through, through].map((date) => new Date(date).getTime());
    assert.deepEqual(order, order.slice().sort((a, b) => a - b), today.toDateString());
  }
});
