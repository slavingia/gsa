import assert from 'node:assert/strict';
import { test } from 'node:test';

import { registerHooks } from 'node:module';

async function geometry() {
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === 'react-native') return { url: 'node:module', shortCircuit: true };
      return next(specifier, context);
    },
  });
  try {
    const marks = await import('./marks');
    function edge(ms: number) {
      const { angle, spine } = marks.flip(ms);
      const radians = (angle * Math.PI) / 180;
      return spine + Math.cos(radians) / (1 - Math.sin(radians) / marks.DISTANCE);
    }
    return { ...marks, edge };
  } finally {
    hooks.deregister();
  }
}

const loaded = geometry();

test('the cover starts from rest and settles exactly at both ends', async () => {
  const { CLOSE_MS, flip, OPEN_MS } = await loaded;
  assert.ok(CLOSE_MS < OPEN_MS && OPEN_MS < 700);
  for (const closing of [false, true]) {
    const duration = closing ? CLOSE_MS : OPEN_MS;
    const shut = { angle: 0, spine: -0.5, offset: 1, depth: 0, magnification: 1 };
    const open = { angle: 180, spine: 0, offset: -1, depth: 0, magnification: 1 };
    const start = closing ? open : shut;
    const end = closing ? shut : open;
    assert.deepEqual(flip(0, closing), start);
    assert.deepEqual(flip(duration, closing), end);
    assert.deepEqual(flip(duration + 1, closing), end);
    assert.ok(Math.abs(flip(0.001, closing).angle - start.angle) < 1e-8);
    assert.ok(Math.abs(flip(duration - 0.001, closing).angle - end.angle) < 1e-8);
  }
});

test('the turn and projected free edge are monotonic, closing retraces the opening', async () => {
  const { CLOSE_MS, flip, edge, OPEN_MS } = await loaded;
  for (let ms = 1; ms <= OPEN_MS; ms++) {
    const { angle, spine } = flip(ms);
    const reverse = flip((1 - ms / OPEN_MS) * CLOSE_MS, true);
    assert.ok(angle > flip(ms - 1).angle);
    assert.ok(edge(ms) < edge(ms - 1));
    assert.ok(Math.abs(reverse.angle - angle) < 1e-10);
    assert.ok(Math.abs(reverse.spine - spine) < 1e-10);
  }
});

test('the free edge projects to the right then the left of the spine at two stops', async () => {
  const { edge, travel, OPEN_MS } = await loaded;
  assert.ok(Math.abs(edge(150) * 160 - 59.776) < 0.001);
  assert.ok(Math.abs(edge(450) * 160 + 139.776) < 0.001);
  assert.equal(travel(300, OPEN_MS), 0.5);
});
