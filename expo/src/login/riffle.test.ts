import assert from 'node:assert/strict';
import { test } from 'node:test';

import { advance, aim, blob, camera, cover, eagle, EAGLE, FAR, FIRST, FLIGHT, GAP, K, M, over, plane, px, py, R, rest, rested, scene, shape, strips, warp, type Fit, type Phase } from './riffle';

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

const walk = (steps: [number, Phase][], back = true) => {
  let plan = rest();
  for (const [at, phase] of steps) plan = advance(plan, phase, at, back);
  return plan;
};

const SCAN: [number, Phase][] = [[0, 'opening'], [1.5, 'page'], [4, 'found']];

test('the camera is not asked for before the cover has finished opening', () => {
  const plan = walk([[0, 'opening']]);
  assert.equal(plan.cam, FAR);
  assert.ok(scene(FIRST, plan, FIT, PAGE).angle > Math.PI - 0.11);
  near(scene(FIRST + 0.2, plan, FIT, PAGE).angle, Math.PI, 0.11);
  const early = advance(plan, 'page', 0.4);
  assert.equal(early.cam, FIRST);
  assert.equal(scene(FIRST, early, FIT, PAGE).small, 0);
  assert.equal(scene(FIRST + 0.6, early, FIT, PAGE).small, 1);
  const asked = advance(plan, 'ask', 1.5);
  assert.equal(asked.cam, FAR);
  assert.equal(scene(9, asked, FIT, PAGE).small, 0);
});

test('nothing turns while the camera looks at the photo page', () => {
  const plan = walk(SCAN.slice(0, 2));
  for (let t = 1.6; t < 30; t += 0.37) {
    const f = scene(t, plan, FIT, PAGE);
    assert.equal(f.k, 0);
    assert.equal(f.l, 0);
    assert.equal(f.held, 0);
  }
  const a = scene(8, plan, FIT, PAGE);
  const b = scene(8.01, plan, FIT, PAGE);
  assert.deepEqual(a.leaves[0].m, b.leaves[0].m);
});

test('the pages turn only between the lines being read and the book lying open at its back', () => {
  const plan = walk(SCAN);
  assert.equal(plan.turn, 4);
  for (let i = 0; i < M; i++) near(plan.taus[i], 4 + i * GAP, 1e-9);
  assert.equal(scene(3.99, plan, FIT, PAGE).k, 0);
  const mid = scene(5.2, plan, FIT, PAGE);
  assert.ok(mid.k > mid.l);
  const end = plan.taus[M - 1] + FLIGHT;
  const back = scene(end + 0.01, plan, FIT, PAGE);
  assert.equal(back.l, M);
  assert.equal(back.k, M);
  assert.ok(plan.phone < end);
  assert.ok(rested(plan) > end - 0.1);
  assert.equal(scene(rested(plan), plan, FIT, PAGE).held, 1);
  assert.equal(scene(plan.turn + 1, plan, FIT, PAGE).held, 0);
  assert.equal(scene(plan.turn + 0.6, plan, FIT, PAGE).small, 0);
});

test('the read itself is calm: no leaf leaves its side, the top one only trembles, the phone stays', () => {
  let plan = walk(SCAN);
  const at = rested(plan) + 0.5;
  plan = advance(plan, 'reading', at);
  const again = advance(plan, 'reading', at + 3);
  assert.equal(again, plan);
  const flat = scene(at, plan, FIT, PAGE).leaves[M - 1].m;
  let moved = 0;
  for (let t = at + 1; t < at + 20; t += 0.11) {
    const f = scene(t, plan, FIT, PAGE);
    assert.equal(f.l, M);
    assert.equal(f.k, M);
    assert.equal(f.held, 1);
    for (let i = 0; i < M - 1; i++) assert.ok(!f.leaves[i].on || f.leaves[i].m.every((m, j) => !scene(t + 0.05, plan, FIT, PAGE).leaves[i].on || Math.abs(m[4] - scene(t + 0.05, plan, FIT, PAGE).leaves[i].m[j][4]) < 1e-9));
    for (let j = 0; j < K * R; j++) {
      const d = Math.hypot(f.leaves[M - 1].m[j][4] - flat[j][4], f.leaves[M - 1].m[j][5] - flat[j][5]);
      moved = Math.max(moved, d);
    }
  }
  assert.ok(moved > 0.3, String(moved));
  assert.ok(moved < 4, String(moved));
});

test('the chip being read lifts the phone and nothing else: the book waits open for the server', () => {
  let plan = walk(SCAN);
  const at = rested(plan) + 0.5;
  plan = advance(plan, 'reading', at);
  plan = advance(plan, 'sent', at + 6);
  assert.equal(plan.close, FAR);
  assert.equal(plan.done, at + 6);
  assert.equal(scene(at + 6.5, plan, FIT, PAGE).held, 0);
  for (let t = at + 7; t < at + 40; t += 1.3) {
    const f = scene(t, plan, FIT, PAGE);
    near(f.angle, Math.PI);
    assert.equal(f.l, M);
    assert.equal(f.lit, 0);
    assert.equal(f.rings[0].opacity, 0);
    assert.ok(f.ground > 0.99);
  }
  const a = scene(at + 9, plan, FIT, PAGE);
  const b = scene(at + 9.05, plan, FIT, PAGE);
  assert.deepEqual(a.leaves[M - 1].m, b.leaves[M - 1].m);
});

test('only the server accepting it fans the pages back, shuts the cover and lights the chip', () => {
  let plan = walk(SCAN);
  const at = rested(plan) + 0.5;
  plan = advance(advance(plan, 'reading', at), 'sent', at + 6);
  plan = advance(plan, 'accepted', at + 9);
  assert.ok(plan.glow);
  assert.ok(plan.close >= at + 9);
  let lit = 0;
  let rings = 0;
  for (let t = at + 9; t < over(plan); t += 0.02) {
    const f = scene(t, plan, FIT, PAGE);
    if (f.angle > 0.05) assert.equal(f.lit, 0);
    lit = Math.max(lit, f.lit);
    rings = Math.max(rings, f.rings[0].opacity);
  }
  assert.ok(lit > 0.5);
  assert.ok(rings > 0.3);
  const end = scene(over(plan), plan, FIT, PAGE);
  near(end.angle, 0, 0.02);
  assert.equal(end.k, 0);
  assert.ok(end.ground < 0.05);
});

test('a refusal or a failed read shuts the book with no glow and no rings', () => {
  let plan = walk(SCAN);
  const at = rested(plan) + 0.5;
  const reading = advance(plan, 'reading', at);
  for (const from of [advance(reading, 'sent', at + 6), reading]) {
    plan = advance(from, 'settle', at + 7);
    assert.equal(plan.glow, false);
    for (let t = at + 7; t < at + 11; t += 0.05) {
      const f = scene(t, plan, FIT, PAGE);
      assert.equal(f.lit, 0);
      assert.equal(f.rings[0].opacity, 0);
    }
    const end = scene(over(plan), plan, FIT, PAGE);
    near(end.angle, 0, 0.02);
    assert.equal(end.k, 0);
    assert.ok(end.ground < 0.05);
    assert.ok(over(plan) - plan.close < 1);
  }
});

test('a cancelled read leaves the book open at its back, and a retry after a failure finds it there', () => {
  let plan = walk(SCAN);
  const at = rested(plan) + 0.5;
  const cancelled = advance(advance(plan, 'reading', at), 'found', at + 2);
  assert.equal(cancelled.close, FAR);
  assert.equal(cancelled.read, FAR);
  assert.equal(scene(at + 3, cancelled, FIT, PAGE).l, M);
  assert.equal(scene(at + 3, cancelled, FIT, PAGE).held, 1);
  plan = advance(advance(plan, 'reading', at), 'settle', at + 2);
  const retry = advance(plan, 'reading', at + 9);
  assert.equal(retry.close, FAR);
  const f = scene(at + 9, retry, FIT, PAGE);
  near(f.angle, Math.PI);
  assert.equal(f.l, M);
  assert.equal(f.held, 1);
});

test('typed details go straight to the book open at its back, and the photo page is the other place to try', () => {
  const typed = advance(rest(), 'reading', 3);
  const f = scene(3, typed, FIT, PAGE);
  near(f.angle, Math.PI);
  assert.equal(f.l, M);
  assert.equal(f.held, 1);
  const page = advance(walk(SCAN), 'found', 20, false);
  const g = scene(20, page, FIT, PAGE);
  assert.equal(g.l, 0);
  assert.equal(g.k, 0);
  assert.equal(g.held, 1);
  const again = advance(page, 'found', 30, true);
  assert.equal(scene(30, again, FIT, PAGE).l, M);
});

test('a whole scan is continuous from frame to frame and ends where it began', () => {
  const steps: [number, Phase][] = [[0, 'opening'], [1.5, 'page'], [4, 'found'], [8.5, 'reading'], [14, 'sent'], [16, 'accepted']];
  let plan = rest();
  const dt = 1 / 60;
  let before = scene(0, advance(plan, 'opening', 0), FIT, PAGE);
  const start = scene(-1, rest(), FIT, PAGE);
  let worst = 0;
  for (let t = 0; t < 21; t += dt) {
    while (steps.length && steps[0][0] <= t) plan = advance(plan, steps.shift()![1], t);
    const now = scene(t, plan, FIT, PAGE);
    worst = Math.max(worst, Math.abs(now.angle - before.angle), Math.abs(now.near - before.near), Math.abs(now.small - before.small));
    for (let i = 0; i < M; i++) {
      const a = before.leaves[i];
      const b = now.leaves[i];
      if (a.on && b.on && a.recto === b.recto) for (let j = 0; j < K * R; j++) assert.ok(Math.abs(a.m[j][4] - b.m[j][4]) < 45, `leaf ${i} jumped at ${t.toFixed(2)}`);
      if (b.on) assert.ok(b.m.every((m) => m.every(Number.isFinite)));
    }
    before = now;
  }
  assert.ok(worst < 0.12, String(worst));
  assert.ok(over(plan) < 21);
  assert.deepEqual(before.cover.map((v) => Math.round(v * 1e6)), start.cover.map((v) => Math.round(v * 1e6)));
  assert.equal(before.k, 0);
});

test('Reduce Motion cuts between settled frames: no flight, no camera move, the same cues', () => {
  const at = (phase: Phase, back = true) => scene(0, advance(rest(), phase, 0, back, true), FIT, PAGE);
  const shutBook = at('opening');
  near(shutBook.angle, 0);
  for (const phase of ['ask', 'page'] as Phase[]) {
    const f = at(phase);
    near(f.angle, Math.PI);
    assert.equal(f.near, 0);
    assert.equal(f.k, 0);
    assert.equal(f.held, 0);
    assert.equal(f.small, phase === 'page' ? 1 : 0);
  }
  for (const phase of ['found', 'reading'] as Phase[]) {
    const f = at(phase);
    assert.equal(f.l, M);
    assert.equal(f.k, M);
    assert.equal(f.held, 1);
    assert.equal(f.lit, 0);
  }
  assert.equal(at('found', false).l, 0);
  assert.equal(at('found', false).held, 1);
  const sent = at('sent');
  assert.equal(sent.held, 0);
  near(sent.angle, Math.PI);
  assert.equal(sent.lit, 0);
  const accepted = at('accepted');
  near(accepted.angle, 0);
  assert.ok(accepted.lit > 0.5);
  assert.equal(accepted.rings[0].opacity, 0);
  assert.equal(accepted.ground, 0);
  const refused = at('settle');
  near(refused.angle, 0);
  assert.equal(refused.lit, 0);
  assert.deepEqual(accepted.cover, shutBook.cover);
});
