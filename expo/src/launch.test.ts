import assert from 'node:assert/strict';
import { test } from 'node:test';

import { AGAIN, BORN, BRIGHT, climb, FAN, FIRST, FLIGHT, flown, HANGS, HEAD, HIGH, piece, PIECES, rocket, SHOW, THIN, TRAIL, UNDER, wake, WIDE } from './launch';

const WIDTHS = [320, 375, 390, 402, 430];
const FLOOR = 640;
const steps = Array.from({ length: 201 }, (_, i) => i / 200);
const degrees = (radians: number) => (radians * 180) / Math.PI;

test('it starts under the floor, unseen, and is gone when the show is over', () => {
  for (const width of WIDTHS) {
    assert.ok(climb(0, width, FLOOR).y > FLOOR);
    assert.equal(rocket(0, width, FLOOR).clear, 0);
    assert.equal(rocket(FLIGHT, width, FLOOR).clear, 0);
  }
  for (let i = 0; i < PIECES; i++) {
    assert.equal(wake(i, 0).clear, 0);
    assert.equal(wake(i, SHOW).clear, 0, `piece ${i} still shows at the end`);
  }
});

test('it only ever goes up: straight up at first, then leaning over, never level and never down', () => {
  for (const width of WIDTHS) {
    let last = climb(0, width, FLOOR);
    for (const p of steps.slice(1)) {
      const at = climb(p, width, FLOOR);
      assert.ok(at.y < last.y, `it stops climbing at ${p}, ${width} wide`);
      assert.ok(at.x > last.x, `it turns back at ${p}, ${width} wide`);
      last = at;
    }
    const lift = climb(0.02, width, FLOOR);
    const pad = climb(0, width, FLOOR);
    assert.ok(degrees(Math.atan2(pad.y - lift.y, lift.x - pad.x)) > 75, `it leaves at a slant, ${width} wide`);
    const [near, end] = [climb(0.98, width, FLOOR), climb(1, width, FLOOR)];
    const slope = degrees(Math.atan2(near.y - end.y, end.x - near.x));
    assert.ok(slope > 1 && slope < 12, `it ends at ${slope} degrees, ${width} wide`);
  }
});

test('it stays in the strip of sky over the line to ask on, and leaves by the side', () => {
  for (const width of WIDTHS) {
    for (const p of steps) assert.ok(climb(p, width, FLOOR).y > FLOOR - HIGH - 1);
    assert.ok(climb(1, width, FLOOR).x > width);
    assert.ok(climb(0, width, FLOOR).x > 40 && climb(0, width, FLOOR).x < width / 3);
  }
  assert.ok(HIGH <= 104);
  assert.ok(UNDER >= 4);
});

test('it is small and faint, and so is what it leaves', () => {
  assert.ok(HEAD[0] <= 3.5 && HEAD[1] < HEAD[0]);
  assert.ok(BRIGHT <= 0.9);
  assert.ok(TRAIL <= 0.45 && FAN <= 0.28 && FAN < TRAIL);
  assert.ok(THIN <= 2 && WIDE <= 28);
  for (let t = 0; t <= SHOW; t += 100) {
    for (const width of WIDTHS) assert.ok(rocket(t, width, FLOOR).clear <= BRIGHT);
    for (let i = 0; i < PIECES; i++) {
      const now = wake(i, t);
      assert.ok(now.clear >= 0 && now.clear <= TRAIL, `piece ${i} at ${t}: ${now.clear}`);
      assert.ok(now.wide >= THIN && now.wide <= WIDE, `piece ${i} at ${t}: ${now.wide} wide`);
      assert.ok(now.drawn >= 0 && now.drawn <= 1);
    }
  }
});

test('its trail is only where it has been, thin and lasting low down, wide and soon gone high up', () => {
  for (let i = 0; i < PIECES; i++) {
    assert.ok(BORN[i + 1] > BORN[i]);
    assert.equal(wake(i, BORN[i]).drawn, 0);
    assert.equal(wake(i, BORN[i + 1]).drawn, 1);
    assert.ok(Math.abs(flown(BORN[i]) - i / PIECES) < 1e-6);
  }
  assert.equal(BORN[0], 0);
  assert.ok(Math.abs(BORN[PIECES] - FLIGHT) < 1);
  const [low, high] = [1, PIECES - 6];
  assert.ok(wake(low, BORN[low] + 9000).wide < 5);
  assert.ok(wake(high, BORN[high] + 9000).wide > 18);
  assert.ok(wake(low, BORN[low] + 9000).clear > wake(high, BORN[high] + 9000).clear);
  // End to end, the pieces lie along the way with no gap.
  for (const width of WIDTHS) {
    for (let i = 0; i < PIECES; i++) {
      const lie = piece(i, width, FLOOR);
      const end = climb((i + 1) / PIECES, width, FLOOR);
      assert.ok(Math.abs(lie.x + Math.cos(lie.turn) * lie.long - end.x) < 1e-6 && Math.abs(lie.y + Math.sin(lie.turn) * lie.long - end.y) < 1e-6);
      assert.ok(lie.long < 24, `piece ${i} is ${lie.long} long at ${width} wide`);
    }
  }
});

test('it is slow, lifts off slower still, and comes rarely', () => {
  for (const width of WIDTHS) {
    let fastest = 0;
    for (let t = 0; t < FLIGHT; t += 250) {
      const [a, b] = [rocket(t, width, FLOOR), rocket(t + 250, width, FLOOR)];
      fastest = Math.max(fastest, Math.hypot(b.x - a.x, b.y - a.y) * 4);
    }
    assert.ok(fastest < 26, `${fastest} points a second at ${width} wide`);
    const [pad, soon] = [rocket(0, width, FLOOR), rocket(2000, width, FLOOR)];
    assert.ok(Math.hypot(soon.x - pad.x, soon.y - pad.y) / 2 < fastest / 2);
  }
  assert.ok(FLIGHT >= 20000 && HANGS >= 8000);
  assert.ok(FIRST >= 3000);
  assert.ok(AGAIN >= 5 * 60000);
});
