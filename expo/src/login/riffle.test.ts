import assert from 'node:assert/strict';
import { test } from 'node:test';

import { aim, blob, BREATH, camera, cover, due, eagle, EAGLE, FAR, FIRST, FLIGHT, GAP, K, M, over, plane, px, py, R, rest, riffle, scene, shape, shut, strips, turns, warp, type Fit, type Plan } from './riffle';

const FIT: Fit = { s: 390 / 1080, x: 0, y: -137 };
const PAGE = { w: 154, h: 218.68 };
const near = (a: number, b: number, by = 1e-6) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);

function through(m: number[], w: number, h: number, x: number, y: number) {
  const X = x - w / 2;
  const Y = y - h / 2;
  return [m[0] * X + m[2] * Y + m[4] + w / 2, m[1] * X + m[3] * Y + m[5] + h / 2];
}

test('the open camera is the one the film was drawn with', () => {
  const c = aim(0.2443, 1.0123);
  near(c.ax, 388.1, 0.06);
  near(c.ay, 96.8, 0.06);
  near(c.bx, 82.1, 0.06);
  near(c.by, 329.1, 0.06);
  near(c.bz, 212, 0.06);
  near(px(c, 1, 0), 540 + c.ax);
  near(py(c, 0, 0, 1), 900 - c.bz);
});

test('a warp carries the corners of its view to the corners of a parallelogram', () => {
  const q = [10, 20, 120, 35, 140, 190, 30, 175];
  const m = warp(q, 22, 200);
  const corners = [[0, 0], [22, 0], [22, 200], [0, 200]];
  corners.forEach(([x, y], n) => {
    const [X, Y] = through(m, 22, 200, x, y);
    near(X, q[2 * n], 1e-9);
    near(Y, q[2 * n + 1], 1e-9);
  });
});

test('a flat leaf lies along the page and a turned one lies on the far side', () => {
  const c = camera(0, 0, FIT);
  const right = shape(c, 0, 0, 0, 0.02);
  near(right.ex, 1);
  near(right.ez, 0.02);
  assert.equal(right.recto, true);
  const left = shape(c, Math.PI, 0, 0, 0.02);
  near(left.ex, -1);
  assert.equal(left.recto, false);
  const curled = shape(c, 1, 0.6, 0.2, 0.02);
  assert.ok(curled.ez > 0.5 && curled.ex < 0.6);
  assert.equal(curled.a.length, 2 * (K + 1) + 2);
});

test('the pieces of a twisted leaf grow to close the gaps between them, and never past three widths', () => {
  const w = PAGE.w / K;
  const h = PAGE.h / R;
  const corners = (sh: ReturnType<typeof shape>, j: number, r: number) =>
    [[0, r / R], [1, r / R], [1, (r + 1) / R], [0, (r + 1) / R]].map(([dj, p]) => {
      const i = 2 * (j + dj);
      return [sh.b[i] + (sh.a[i] - sh.b[i]) * p, sh.b[i + 1] + (sh.a[i + 1] - sh.b[i + 1]) * p];
    });
  let covered = 0;
  let all = 0;
  for (const view of [0, 1]) {
    const c = camera(view, 0, FIT);
    for (let th = 0.02; th < 3.14; th += 0.02) {
      for (const tw of [0.2, 0.11, -0.12]) {
        const sh = shape(c, th, 0.5, tw, 0.03);
        const m = strips(sh, w, PAGE.h);
        assert.equal(m.length, K * R);
        for (let j = 0; j < K; j++) {
          for (let r = 0; r < R; r++) {
            const piece = m[j * R + r];
            assert.ok(piece.every(Number.isFinite));
            const q = corners(sh, j, r);
            const wide = Math.hypot(q[1][0] - q[0][0] + q[2][0] - q[3][0], q[1][1] - q[0][1] + q[2][1] - q[3][1]) / 2;
            assert.ok(Math.hypot(piece[0], piece[1]) * w <= 3 * wide + 0.11, `th ${th.toFixed(2)} tw ${tw} piece ${j},${r}`);
            const det = piece[0] * piece[3] - piece[1] * piece[2];
            const cx = piece[4] + w / 2;
            const cy = piece[5] + h / 2;
            for (const [x, y] of q) {
              const u = ((x - cx) * piece[3] - (y - cy) * piece[2]) / det;
              const v = (piece[0] * (y - cy) - piece[1] * (x - cx)) / det;
              all += 1;
              if (Math.abs(u) <= w / 2 + 0.02 && Math.abs(v) <= h / 2 + 0.02) covered += 1;
            }
          }
        }
      }
    }
  }
  assert.ok(covered / all > 0.9, String(covered / all));
  const c = camera(0, 0, FIT);
  const flat = strips(shape(c, 1.2, 0.5, 0, 0.03), w, PAGE.h);
  const a = through(flat[0], w, h, w, h);
  const b = through(flat[R + 1], w, h, 0, 0);
  near(a[0], b[0], 1e-9);
  near(a[1], b[1], 1e-9);
});

test('a board drawing lands with its spine corner on the spine', () => {
  const c = camera(0, 0, FIT);
  const m = plane(c, 0, 0, 414, 588);
  const [x, y] = through(m, 414, 588, 0, 0);
  near(x, px(c, 0, 0.735), 1e-6);
  near(y, py(c, 0, 0.735, 0), 1e-6);
});

test('the eagle is six frames of one wingbeat and stays in its corner', () => {
  eagle(2).forEach((part, n) => part.forEach((point, k) => point.forEach((v, axis) => near(v, eagle(8)[n][k][axis], 1e-9))));
  assert.notDeepEqual(eagle(2), eagle(3));
  for (let i = 0; i < 6; i++) {
    for (const part of eagle(i)) {
      for (const [u, v] of part) assert.ok(u > EAGLE.u0 && u < 1 && v > EAGLE.v0, `${u} ${v}`);
      assert.match(blob(part, 100, 142), /^M[\d. -]+(Q[\d. -]+)+Z$/);
    }
  }
});

test('the cover is shut at rest, fully open 1.25 s after it starts and shut again after the close', () => {
  assert.equal(cover(-FAR, -FAR), 0);
  near(cover(1.25, -FAR), Math.PI);
  near(cover(5, 0.5), Math.PI);
  near(cover(5, 1.7), 0);
});

const opened = (): Plan => ({ ...rest(), open: 0, phone: 0.9, read: 0.2 });

test('progress decides which leaf may fly', () => {
  assert.equal(due(0), 0);
  assert.equal(due(0.059), 0);
  assert.equal(due(0.06), 1);
  assert.equal(due(0.5), 9);
  assert.equal(due(0.88), M);
  assert.equal(due(1), M);
});

test('a leaf never takes off before the book is open, and leaves keep their distance', () => {
  const plan = riffle(opened(), 1, 0.3);
  assert.equal(plan.taus[0], FIRST);
  for (let i = 1; i < M; i++) near(plan.taus[i] - plan.taus[i - 1], i === 8 ? BREATH : GAP, 1e-9);
});

test('a slow read lets one leaf go at a time and a stalled read lets none go', () => {
  let plan = opened();
  plan = riffle(plan, 0.3, 5);
  const five = plan.taus.filter((tau) => tau < FAR).length;
  assert.equal(five, due(0.3));
  const stalled = riffle(plan, 0.3, 11);
  assert.equal(stalled, plan);
  const more = riffle(plan, 0.31, 12);
  assert.equal(more.taus[five], 12);
  assert.equal(more.taus[five + 1], FAR);
  const calm = turns(11, plan);
  assert.equal(calm.k, five);
  assert.equal(calm.l, five);
});

test('every leaf that takes off lands: none hangs in the air while the read waits', () => {
  const plan = riffle(opened(), 0.2, 2);
  const last = plan.taus.filter((tau) => tau < FAR).length - 1;
  const t = plan.taus[last] + FLIGHT;
  near(turns(t, plan).th[last], Math.PI);
  near(turns(t + 30, plan).th[last], Math.PI);
});

test('a fast read still opens fully before it shuts', () => {
  let plan: Plan = { ...rest(), open: 0, phone: 0, read: 0 };
  plan = riffle(plan, 1, 0.4);
  plan = shut(plan, 0.6, true);
  assert.ok(plan.close >= 1.9);
  assert.ok(plan.taus.every((tau) => tau === FAR || tau <= 1.1));
  near(scene(1.25, plan, FIT, PAGE).angle, Math.PI);
  const end = scene(over(plan), plan, FIT, PAGE);
  assert.equal(end.angle, 0);
  near(end.near, 1);
  assert.equal(end.k, 0);
  assert.ok(end.lit > 0.5);
});

test('a failed read shuts the book with no glow and no rings', () => {
  let plan = riffle(opened(), 0.4, 3);
  plan = shut(plan, 3.2, false);
  for (let t = 3; t < 6; t += 0.05) {
    const f = scene(t, plan, FIT, PAGE);
    assert.equal(f.lit, 0);
    assert.equal(f.rings[0].opacity, 0);
  }
  const end = scene(over(plan), plan, FIT, PAGE);
  near(end.angle, 0, 0.02);
  assert.equal(end.k, 0);
  assert.equal(end.ground < 0.05, true);
});

test('a whole read is continuous from frame to frame and ends where it began', () => {
  let plan = opened();
  const dt = 1 / 60;
  let before = scene(0, plan, FIT, PAGE);
  const start = before;
  let worst = 0;
  for (let t = dt; t < 16; t += dt) {
    if (t > 2 && t < 9) plan = riffle(plan, (t - 2) / 7, t);
    if (t > 9.2 && plan.close === FAR) plan = shut(plan, t, true);
    const now = scene(t, plan, FIT, PAGE);
    worst = Math.max(worst, Math.abs(now.angle - before.angle), Math.abs(now.near - before.near));
    for (let i = 0; i < M; i++) {
      const a = before.leaves[i];
      const b = now.leaves[i];
      if (a.on && b.on && a.recto === b.recto) for (let j = 0; j < K * R; j++) assert.ok(Math.abs(a.m[j][4] - b.m[j][4]) < 45, `leaf ${i} jumped at ${t.toFixed(2)}`);
      if (b.on) assert.ok(b.m.every((m) => m.every(Number.isFinite)));
    }
    before = now;
  }
  assert.ok(worst < 0.12, String(worst));
  assert.deepEqual(before.cover.map((v) => Math.round(v * 1e6)), start.cover.map((v) => Math.round(v * 1e6)));
  assert.equal(before.k, 0);
});

test('at rest nothing moves: Reduce Motion holds this frame', () => {
  const a = scene(0, rest(), FIT, PAGE);
  const b = scene(0, { ...rest(), phone: -100 }, FIT, PAGE);
  const c = scene(0, { ...rest(), close: -100, glow: true }, FIT, PAGE);
  assert.deepEqual(b.cover, a.cover);
  assert.deepEqual(c.cover, a.cover);
  assert.equal(a.held, 0);
  assert.equal(b.held, 1);
  assert.equal(c.held, 0);
  assert.ok(c.lit > 0.5);
  assert.equal(c.rings[0].opacity, 0);
  assert.equal(c.ground, 0);
});
