import assert from 'node:assert/strict';
import { test } from 'node:test';

import { challenge, framed, meets, plan, type Pose } from './liveness';

const pose = (yaw: number, more: Partial<Pose> = {}): Pose => ({ count: 1, yaw, roll: 0, pitch: 0, width: 0.45, x: 0.5, y: 0.5, ...more });

const dice = (values: number[]) => {
  let at = 0;
  return () => values[at++ % values.length];
};

test('the prompts are drawn at random and always end looking straight', () => {
  assert.deepEqual(plan(dice([0.1, 0.9, 0.1])), ['left', 'right', 'straight']);
  assert.deepEqual(plan(dice([0.9, 0.9, 0.9])), ['right', 'straight', 'right', 'straight']);
  const seen = new Set<string>();
  for (let n = 0; n < 200; n++) {
    const asks = plan();
    assert.equal(asks[asks.length - 1], 'straight');
    seen.add(asks.join());
  }
  assert.ok(seen.size >= 6);
});

test('a prompt is met only by its own turn, by one face, near enough', () => {
  assert.equal(meets('left', pose(-25)), true);
  assert.equal(meets('left', pose(25)), false);
  assert.equal(meets('right', pose(25)), true);
  assert.equal(meets('right', pose(10)), false);
  assert.equal(meets('straight', pose(3)), true);
  assert.equal(meets('straight', pose(3, { x: 0.9 })), false);
  assert.equal(meets('left', pose(-25, { count: 2 })), false);
  assert.equal(meets('left', pose(-25, { count: 0 })), false);
  assert.equal(meets('right', pose(25, { width: 0.1 })), false);
  assert.equal(framed(pose(0, { roll: 30 })), false);
});

test('the transcript records each prompt, when it was shown and when it was met', () => {
  const run = challenge(['left', 'right', 'straight'], 1000);
  assert.deepEqual(run.see(pose(0), 1100), { ask: 'left', done: false, failed: false });
  assert.deepEqual(run.see(pose(-22), 1900), { ask: 'right', done: false, failed: false });
  assert.deepEqual(run.see(pose(-22), 2000), { ask: 'right', done: false, failed: false });
  assert.deepEqual(run.see(pose(24), 3000), { ask: 'straight', done: false, failed: false });
  assert.deepEqual(run.see(pose(1), 3600), { ask: null, done: true, failed: false });
  assert.deepEqual(run.transcript().steps, [
    { ask: 'left', shown_ms: 0, met_ms: 900, yaw: -22 },
    { ask: 'right', shown_ms: 900, met_ms: 2000, yaw: 24 },
    { ask: 'straight', shown_ms: 2000, met_ms: 2600, yaw: 1 },
  ]);
  assert.equal(run.transcript().provider, 'head-turn-v1');
});

test('a second face or a prompt left unanswered ends the run without a capture', () => {
  const slow = challenge(['left', 'straight'], 0);
  assert.equal(slow.see(pose(0), 8001).failed, true);
  const crowd = challenge(['left', 'straight'], 0);
  assert.equal(crowd.see(pose(-30, { count: 2 }), 500).failed, true);
});
