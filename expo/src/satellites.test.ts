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

test('every pass climbs: it comes in low over the line to ask on and leaves higher, and none comes down', () => {
  for (const width of WIDTHS) {
    for (let way = 0; way < WAYS.length; way++) {
      let last = passing(way, 0, width, FLOOR).y;
      for (const t of steps.slice(1)) {
        const at = passing(way, t, width, FLOOR);
        assert.ok(at.y < last, `way ${way} stops climbing at ${t}, ${width} wide`);
        last = at.y;
      }
      // The whole train points up its way: each one is higher than the one behind it.
      const dots = train(way, 0.5, width);
      for (let i = 1; i < dots.length; i++) assert.ok(dots[i].y > dots[i - 1].y);
      const [low, high] = [FLOOR - WAYS[way].from[1], FLOOR - WAYS[way].to[1]];
      assert.ok(low - high >= 80, `way ${way} climbs ${low - high} points`);
    }
  }
});

test('it comes in through the strip of sky over the line to ask on, clear of where that sky fades out', () => {
  for (const way of WAYS) {
    // On a short screen that strip is about a hundred points tall, and its last 34 fade into the line.
    assert.ok(way.from[1] >= 34 && way.from[1] <= 60, `it comes in ${way.from[1]} over the floor`);
    assert.ok(way.to[1] <= 150, `it leaves ${way.to[1]} over the floor`);
  }
  for (const width of WIDTHS) {
    for (let way = 0; way < WAYS.length; way++) {
      for (const t of steps) {
        for (const dot of train(way, t, width)) {
          if (dot.x < 0 || dot.x > width) continue;
          assert.ok(dot.y < FLOOR - 34 && dot.y > FLOOR - 150, `way ${way} at ${t}, ${width} wide: ${FLOOR - dot.y} over the floor`);
        }
      }
    }
  }
});

test('the ways start from opposite sides, at a slope that reads as a climb and not as a launch', () => {
  const [east, west] = [passing(0, 0.5, 390, FLOOR), passing(1, 0.5, 390, FLOOR)];
  assert.ok(Math.cos(east.turn) > 0.9 && Math.cos(west.turn) < -0.9);
  for (const width of WIDTHS) {
    for (let way = 0; way < WAYS.length; way++) {
      const at = passing(way, 0.5, width, FLOOR);
      const slope = (Math.asin(-Math.sin(at.turn)) * 180) / Math.PI;
      assert.ok(slope > 10 && slope < 22, `way ${way} climbs at ${slope} degrees, ${width} wide`);
    }
  }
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
