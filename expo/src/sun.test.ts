import assert from 'node:assert/strict';
import { test } from 'node:test';

import { contrast, greeting, greetingSize, harnessHour, HORIZON, hues, inks, isNight, moment, SKIES, sun } from './sun';

const INK = '#0D1424';
const WHITE = '#FFFFFF';
const UTAH = [40.8, -111.9] as const;

test('every colour of a day sky takes dark ink, and every colour of a night sky takes white', () => {
  for (const sky of SKIES.day) for (const colour of sky) assert.ok(contrast(INK, colour) >= 4.5, `${colour} by day`);
  for (const sky of SKIES.night) for (const colour of sky) assert.ok(contrast(WHITE, colour) >= 4.5, `${colour} at night`);
});

test('a sky between two of the ones written down keeps to its side too', () => {
  for (let height = -20; height <= 30; height += 0.5) {
    for (const rising of [true, false]) {
      for (const colour of hues(height, rising, false)) assert.ok(contrast(INK, colour) >= 4.5, `${colour} at ${height} by day`);
      for (const colour of hues(height, rising, true)) assert.ok(contrast(WHITE, colour) >= 4.5, `${colour} at ${height} at night`);
    }
  }
});

test('a sun that has crossed the horizon since the look was chosen holds the sky on its side', () => {
  assert.deepEqual(hues(12, true, true), hues(HORIZON, true, true));
  assert.deepEqual(hues(-9, false, false), hues(HORIZON, false, false));
});

test('the sun is up at noon and down at midnight, from the clock alone', () => {
  const noon = new Date(Date.UTC(2026, 5, 21, 19, 30));
  const midnight = new Date(Date.UTC(2026, 5, 21, 7, 30));
  assert.ok(sun(noon, UTAH).height > 60);
  assert.equal(isNight(noon, UTAH), false);
  assert.equal(isNight(midnight, UTAH), true);
  // Before the highest point of the day it is rising, and after it is not.
  assert.equal(sun(new Date(Date.UTC(2026, 5, 21, 15, 0)), UTAH).rising, true);
  assert.equal(sun(new Date(Date.UTC(2026, 5, 22, 0, 0)), UTAH).rising, false);
});

test('the greeting is softer than the name and still reads on what is behind it', () => {
  for (const [night, skies] of [[false, SKIES.day], [true, SKIES.night]] as const) {
    for (const sky of skies) {
      const { title, soft } = inks([sky[0], sky[1]], night);
      assert.equal(title, night ? WHITE : INK);
      for (const colour of [sky[0], sky[1]]) assert.ok(contrast(soft, colour) >= 4.5, `${soft} on ${colour}`);
    }
  }
});

test('someone new is told Hello, someone returning Welcome back, and after that the hour speaks', () => {
  const at = (hour: number) => moment(new Date(2026, 11, 28, 12, 0), hour);
  assert.deepEqual(greeting(at(9), 'Jordan', 'first'), ['Hello,', 'Jordan']);
  assert.deepEqual(greeting(at(9), 'Jordan', 'back'), ['Welcome back,', 'Jordan']);
  assert.deepEqual(greeting(at(2), 'Jordan', 'again'), ['Hello,', 'night owl']);
  assert.deepEqual(greeting(at(5.5), 'Jordan', 'again'), ['Good morning,', 'early bird']);
  assert.deepEqual(greeting(at(9), 'Jordan', 'again'), ['Good morning,', 'Jordan']);
  assert.deepEqual(greeting(at(13), 'Jordan', 'again'), ['Good afternoon,', 'Jordan']);
  assert.deepEqual(greeting(at(18.5), 'Jordan', 'again'), ['Good evening,', 'Jordan']);
  assert.deepEqual(greeting(at(22), 'Jordan', 'again'), ['Good night,', 'Jordan']);
});

test('the harness hour is an hour of today or nothing', () => {
  assert.equal(harnessHour('?hour=18.5'), 18.5);
  assert.equal(harnessHour('?start=home&hour=0'), 0);
  for (const search of [undefined, '', '?hour=', '?hour=24', '?hour=-1', '?hour=noon', '?start=home']) assert.equal(harnessHour(search), null);
  const at = moment(new Date(2026, 11, 28, 9, 12), 18.5);
  assert.deepEqual([at.getHours(), at.getMinutes(), at.getDate()], [18, 30, 28]);
  const now = new Date(2026, 11, 28, 9, 12);
  assert.equal(moment(now, null), now);
});

test('the longest greeting ends well short of the button beside it, on a phone of any width', () => {
  // "Good afternoon," measured in the browser in the greeting's serif: 279.8 points wide at 39. The serif is set at
  // 1.09 of the size, to the nearest point.
  const perPoint = 279.8 / 39;
  for (let width = 320; width <= 440; width++) {
    for (const short of [false, true]) {
      const size = greetingSize(width, short);
      assert.ok(size <= (short ? 34 : 39), `${width} wide`);
      // From the end of the greeting to the button: the row, less the button, less the words.
      const open = width - 40 - 44 - Math.round(size * 1.09) * perPoint;
      assert.ok(open >= 28, `${Math.round(open)} points at ${width} wide`);
    }
  }
  assert.equal(greetingSize(390, false), 34);
  assert.equal(greetingSize(390, true), 34);
  assert.equal(greetingSize(430, false), 39);
  assert.equal(greetingSize(320, true), 26);
});
