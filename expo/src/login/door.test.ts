import assert from 'node:assert/strict';
import { test } from 'node:test';

import { away, BACK, CLEAR, ease, edge, FADE, far, LATCH, lean, plan, reach, SWING, turn, VIEW } from './hinge';

const near = (got: number, want: number, by = 1e-9) => assert.ok(Math.abs(got - want) <= by, `${got} is not ${want}`);
const radians = (angle: number) => (angle * Math.PI) / 180;

test('the door hangs on the left edge and is out of sight once it is edge-on to the eye', () => {
  near(edge(0), 1);
  near(far(0), 1);
  near(edge(CLEAR), 0);
  assert.ok(CLEAR > 90 && CLEAR < 100);
  let last = 1;
  for (let angle = 1; angle <= CLEAR; angle += 1) {
    assert.ok(edge(angle) < last, `the edge stopped at ${angle}`);
    last = edge(angle);
  }
  near(edge(CLEAR + 30), 0);
  near(edge(-10), 1);
});

test('square to the wall, the door ends where the home waits: at its size and at its edge', () => {
  near(far(90), BACK);
  near(edge(90), (1 - BACK) / 2);
  for (let angle = 0; angle <= CLEAR; angle += 0.5) assert.ok(far(angle) >= BACK - 1e-12, `the far edge is too small at ${angle}`);
});

test('one turn and one stretch about the hinge draw the same door, with nothing moved in depth', () => {
  for (let angle = 0; angle <= CLEAR; angle += 0.25) {
    const turned = radians(lean(angle));
    const size = VIEW / (VIEW + reach(angle) * Math.sin(turned));
    near(size, far(angle));
    near(reach(angle) * Math.cos(turned) * size, edge(angle));
    assert.ok(lean(angle) >= 0 && lean(angle) <= 90, `the back of the door shows at ${angle}`);
  }
  near(lean(0), 0);
  near(reach(0), 1);
  near(lean(CLEAR), 90, 1e-6);
});

test('the swing starts from rest, gathers speed and leaves at speed', () => {
  assert.equal(ease(0), 0);
  assert.equal(ease(1), 1);
  let last = 0;
  let pace = 0;
  for (let n = 1; n <= 100; n++) {
    const now = ease(n / 100);
    assert.ok(now > last, `it stalls at ${n}`);
    assert.ok(now - last >= pace - 1e-9, `it slows at ${n}`);
    pace = now - last;
    last = now;
  }
  assert.ok(ease(0.1) < 0.02);
  assert.ok(1 - ease(0.9) > 0.1);
  near(turn(ease(1)), CLEAR);
  assert.equal(turn(2), CLEAR);
  assert.equal(turn(-1), 0);
});

test('the face darkens as it turns away, and no further once it is square', () => {
  assert.equal(away(0), 0);
  near(away(60), 0.5);
  near(away(90), 1);
  near(away(CLEAR), 1);
});

test('the home comes forward as the door clears, and the whole move takes about a second', () => {
  const step = plan(false);
  const clear = step.latch + step.swing;
  assert.equal(step.latch, LATCH);
  assert.equal(step.swing, SWING);
  assert.equal(step.fade, 0);
  assert.ok(step.rise < clear, 'the home waits for the door to be gone');
  assert.ok(turn(ease((step.rise - step.latch) / step.swing)) >= 75, 'the home starts before the door is nearly square');
  assert.ok(step.gone >= clear && step.gone - clear < 100);
  assert.ok(step.open > step.gone);
  assert.ok(step.open >= 900 && step.open <= 1300);
});

test('with Reduce Motion there is no latch, no swing and no travel: a short fade, then it is open', () => {
  assert.deepEqual(plan(true), { latch: 0, swing: 0, rise: 0, fade: FADE, gone: FADE, open: FADE });
  assert.ok(FADE > 0 && FADE <= 200);
});
