import assert from 'node:assert/strict';
import { test } from 'node:test';

import { APART, BETWEEN, COUNT, DOT, FAINT, FIRST, LIGHT, PASS, passing, WAYS } from './satellites';

const WIDTHS = [320, 375, 390, 402, 430];
const FLOOR = 640;
const steps = Array.from({ length: 201 }, (_, i) => i / 200);
/** Where each satellite of a train is: the head, then the rest strung out behind it. */
const train = (way: number, t: number, width: number) => {
  const at = passing(way, t, width, FLOOR);
  return Array.from({ length: COUNT }, (_, i) => ({ x: at.x - Math.cos(at.turn) * i * APART, y: at.y - Math.sin(at.turn) * i * APART }));
};

test('a train starts and ends off the screen, unseen', () => {
  for (const width of WIDTHS) {
    for (let way = 0; way < WAYS.length; way++) {
      for (const t of [0, 1]) {
        assert.equal(passing(way, t, width, FLOOR).clear, 0);
        for (const dot of train(way, t, width)) assert.ok(dot.x < 0 || dot.x > width, `way ${way} at ${t}, ${width} wide: ${dot.x}`);
      }
    }
  }
});

test('it is never more than faint, and small', () => {
  for (const t of steps) for (let way = 0; way < WAYS.length; way++) assert.ok(passing(way, t, 390, FLOOR).clear <= FAINT);
  assert.ok(FAINT <= 0.5);
  assert.ok(DOT <= 2);
  assert.equal(LIGHT.length, COUNT);
  for (const light of LIGHT) assert.ok(light > 0.6 && light <= 1);
});

test('it stays in the strip of sky over the line to ask on', () => {
  for (const width of WIDTHS) {
    for (let way = 0; way < WAYS.length; way++) {
      for (const t of steps) {
        for (const dot of train(way, t, width)) {
          if (dot.x < 0 || dot.x > width) continue;
          assert.ok(dot.y < FLOOR - 34 && dot.y > FLOOR - 96, `way ${way} at ${t}, ${width} wide: ${FLOOR - dot.y} over the floor`);
        }
      }
    }
  }
});

test('the ways cross in opposite directions, at an easy slope', () => {
  const [east, west] = [passing(0, 0.5, 390, FLOOR), passing(1, 0.5, 390, FLOOR)];
  assert.ok(Math.cos(east.turn) > 0.97 && Math.cos(west.turn) < -0.97);
});

test('it is slow, and the sky is empty far longer than it is crossed', () => {
  for (const width of WIDTHS) {
    const [a, b] = [passing(0, 0.4, width, FLOOR), passing(0, 0.6, width, FLOOR)];
    const speed = Math.hypot(b.x - a.x, b.y - a.y) / (0.2 * (PASS / 1000));
    assert.ok(speed > 12 && speed < 26, `${speed} points a second at ${width} wide`);
  }
  assert.ok(BETWEEN >= 4 * PASS);
  assert.ok(FIRST >= 3000);
});
