import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CLEAR, falling, FALLS, FIRST, LASTS, LONG, TAIL, THIN, WAITS } from './shooting';

const WIDTHS = [320, 375, 390, 402, 430];
const [FLOOR, TOP] = [640, 47];
const steps = Array.from({ length: 101 }, (_, i) => i / 100);

test('every one comes down, at a slant', () => {
  for (const width of WIDTHS) {
    for (let way = 0; way < FALLS.length; way++) {
      const [a, b] = [falling(way, 0, width, FLOOR, TOP), falling(way, 1, width, FLOOR, TOP)];
      assert.ok(b.y > a.y + 30, `way ${way} falls ${b.y - a.y} points at ${width} wide`);
      const slope = (Math.atan2(b.y - a.y, Math.abs(b.x - a.x)) * 180) / Math.PI;
      assert.ok(slope > 12 && slope < 45, `way ${way} at ${width} wide slopes ${slope} degrees`);
      let last = a.y;
      for (const t of steps) {
        const at = falling(way, t, width, FLOOR, TOP);
        assert.ok(at.y >= last, `way ${way} rises at ${t}`);
        last = at.y;
      }
    }
  }
});

test('it starts and ends unseen, and is never more than a thin, faint streak', () => {
  for (let way = 0; way < FALLS.length; way++) {
    for (const t of [0, 1]) assert.equal(falling(way, t, 390, FLOOR, TOP).clear, 0);
    for (const t of steps) {
      const at = falling(way, t, 390, FLOOR, TOP);
      assert.ok(at.clear >= 0 && at.clear <= CLEAR);
      assert.ok(at.long >= 0 && at.long <= LONG);
    }
  }
  assert.ok(CLEAR <= 0.8);
  assert.ok(THIN <= 1.5);
  assert.ok(LONG <= 60);
  assert.ok(TAIL >= 8);
});

test('its streak is never longer than the way it has come', () => {
  for (const width of WIDTHS) {
    for (let way = 0; way < FALLS.length; way++) {
      const from = falling(way, 0, width, FLOOR, TOP);
      for (const t of steps) {
        const at = falling(way, t, width, FLOOR, TOP);
        assert.ok(at.long <= Math.hypot(at.x - from.x, at.y - from.y) + 1e-6, `way ${way} at ${t}, ${width} wide`);
      }
    }
  }
});

test('it stays on the screen, in the sky beside the name or in the strip over the line to ask on', () => {
  for (const width of WIDTHS) {
    for (let way = 0; way < FALLS.length; way++) {
      for (const t of steps) {
        const at = falling(way, t, width, FLOOR, TOP);
        assert.ok(at.x > 0 && at.x < width, `way ${way} at ${t}, ${width} wide: ${at.x}`);
        if (FALLS[way].over === 'top') assert.ok(at.y > TOP + 60 && at.y < TOP + 130, `way ${way} at ${t}: ${at.y - TOP} under the top`);
        else assert.ok(at.y < FLOOR - 40 && at.y > FLOOR - 110, `way ${way} at ${t}: ${FLOOR - at.y} over the floor`);
      }
    }
  }
});

test('it is over in under a second, and quick', () => {
  assert.ok(LASTS > 500 && LASTS < 1000);
  for (const width of WIDTHS) {
    for (let way = 0; way < FALLS.length; way++) {
      const [a, b] = [falling(way, 0, width, FLOOR, TOP), falling(way, 1, width, FLOOR, TOP)];
      const speed = Math.hypot(b.x - a.x, b.y - a.y) / (LASTS / 1000);
      assert.ok(speed > 120, `${speed} points a second at ${width} wide`);
    }
  }
});

test('they come once in a while, and not like a clock', () => {
  assert.ok(FIRST >= 8000);
  for (const wait of WAITS) assert.ok(wait >= 40000, `${wait}`);
  assert.equal(new Set(WAITS).size, WAITS.length);
  assert.ok(WAITS.reduce((sum, wait) => sum + wait, 0) / WAITS.length >= 60000);
  // The ways and the waits come round at different times, so the same way does not keep the same wait.
  assert.notEqual(WAITS.length % FALLS.length, 0);
});
