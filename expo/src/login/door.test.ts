import assert from 'node:assert/strict';
import { test } from 'node:test';

import { away, BACK, ease, edge, FADE, far, gone, hinge, IN, LEAVE, lean, near, OUT, plan, reach, SETTLE, sight, SQUARE, SWING, turn, VIEW, walk, wide } from './hinge';

const close = (got: number, want: number, by = 1e-9) => assert.ok(Math.abs(got - want) <= by, `${got} is not ${want}`);
const radians = (angle: number) => (angle * Math.PI) / 180;
const FRAME = 1000 / 60;
const FRAMES = Math.round(SWING / FRAME);

test('the door hangs on the left edge and has left the screen when the eye is through the doorway', () => {
  close(edge(0), 1);
  close(far(0), 1);
  close(hinge(0), 0);
  close(edge(SQUARE, 1), 0);
  assert.ok(hinge(1) < 0, 'the hinge is still on the screen at the end');
  let last = 1;
  for (let n = 1; n <= 1000; n++) {
    const at = n / 1000;
    const now = edge(turn(at), walk(at));
    assert.ok(now < last, `the edge stopped at ${at}`);
    assert.ok(hinge(walk(at)) <= 0, `the hinge came onto the screen at ${at}`);
    last = now;
  }
  close(last, 0);
  close(edge(SQUARE + 30, 1), 0);
  close(edge(-10), 1);
});

test('square to the wall, the door ends where the home waits: at its size and at its edge, however near the eye is', () => {
  close(near(0), BACK);
  close(near(1), 1);
  close(wide(0), 1);
  for (let step = 0; step <= 1; step += 0.05) {
    close(far(SQUARE, step), near(step));
    close(edge(SQUARE, step), (1 - near(step)) / 2);
    for (let angle = 0; angle <= SQUARE; angle += 0.5) assert.ok(far(angle, step) >= near(step) - 1e-12, `the door is behind the home at ${angle}, ${step}`);
  }
});

test('one move, one size, one turn and one stretch about the hinge draw the same door from wherever the eye is', () => {
  for (let step = 0; step <= 1; step += 0.125) {
    for (let angle = 0; angle <= SQUARE; angle += 0.25) {
      const turned = radians(lean(angle, step));
      const depth = sight(step) / (sight(step) + reach(angle, step) * Math.sin(turned));
      close(wide(step) * depth, far(angle, step));
      close(hinge(step) + wide(step) * reach(angle, step) * Math.cos(turned) * depth, edge(angle, step));
      assert.ok(lean(angle, step) >= 0 && lean(angle, step) < 90, `the back of the door shows at ${angle}, ${step}`);
    }
    close(lean(0, step), 0);
    close(reach(0, step), 1);
  }
  close(sight(0), VIEW);
  close(sight(1), VIEW - 1);
});

test('the move eases in and eases out: from rest, to rest, with no straight run and no stop on the way', () => {
  assert.equal(ease(0), 0);
  assert.equal(ease(1), 1);
  assert.equal(ease(-1), 0);
  assert.equal(ease(2), 1);
  assert.ok(IN > 0.2 && IN < 0.6 && OUT > 0.2 && OUT < 0.6, 'the curve is cubic-bezier(IN, 0, OUT, 1), eased at both ends');
  const pace: number[] = [];
  for (let n = 1; n <= FRAMES; n++) pace.push(ease(n / FRAMES) - ease((n - 1) / FRAMES));
  const top = Math.max(...pace);
  const peak = pace.indexOf(top);
  assert.ok(pace.every((step) => step > 0), 'it stalls');
  for (let n = 1; n <= peak; n++) assert.ok(pace[n] >= pace[n - 1], `it slows before its peak at frame ${n}`);
  for (let n = peak + 1; n < FRAMES; n++) assert.ok(pace[n] < pace[n - 1], `it does not keep slowing at frame ${n}`);
  for (let n = 1; n < FRAMES; n++) assert.ok(Math.abs(pace[n] - pace[n - 1]) < top / 8, `it jerks at frame ${n}`);
  assert.ok(peak > FRAMES * 0.25 && peak < FRAMES * 0.5, 'the door turns fastest before the middle, so the landing is the longer part');
  assert.ok(top * FRAMES > 1.6 && top * FRAMES < 2.2, 'the fastest frame is about twice the average: neither a ramp nor a lunge');
  assert.ok(pace[0] < top / 10 && pace[FRAMES - 1] < top / 10, 'the first and last frames barely move');
  assert.ok(ease(0.1) < 0.05);
  assert.ok(1 - ease(0.9) < 0.02);
});

test('on the screen the free edge eases both ways too: no dead start, half way near the middle, a soft landing', () => {
  const WIDTH = 390;
  const place: number[] = [];
  for (let n = 0; n <= FRAMES; n++) place.push(edge(turn(ease(n / FRAMES)), walk(ease(n / FRAMES))) * WIDTH);
  const speed = place.slice(1).map((now, n) => place[n] - now);
  const top = Math.max(...speed);
  const after = (test: (at: number) => boolean) => place.findIndex(test) / FRAMES;
  assert.ok(after((at) => at < WIDTH - 2) < 0.15, 'the edge has not left its post after 15% of the swing');
  const half = after((at) => at < WIDTH / 2);
  assert.ok(half > 0.4 && half < 0.6, `the edge is half way at ${half} of the swing`);
  assert.ok(top < WIDTH / 20, 'the edge crosses more than a twentieth of the screen in one frame');
  for (let n = 1; n < FRAMES; n++) assert.ok(Math.abs(speed[n] - speed[n - 1]) < top / 6, `the edge jerks at frame ${n}`);
  assert.ok(speed[0] < 0.5 && speed[FRAMES - 1] < 0.5, 'the edge starts or stops with a jump');
  const landing = 1 - after((at) => at < 10);
  assert.ok(landing > 0.08 && landing < 0.2, `the last ten points take ${landing} of the swing`);
});

test('the door and the eye move on that one clock: the door ends square as the home fills the screen', () => {
  assert.equal(turn(0), 0);
  assert.equal(turn(1), SQUARE);
  assert.equal(turn(2), SQUARE);
  assert.equal(turn(-1), 0);
  assert.equal(walk(0), 0);
  assert.equal(walk(1), 1);
  let [angle, step, size, seen] = [0, 0, BACK, 0];
  for (let n = 1; n <= FRAMES; n++) {
    const at = ease(n / FRAMES);
    assert.ok(turn(at) > angle && walk(at) > step && near(walk(at)) > size, `something waits at frame ${n}`);
    const now = Math.max(0, (1 + near(walk(at))) / 2 - edge(turn(at), walk(at)));
    assert.ok(now >= seen, `the door takes back some of the home at frame ${n}`);
    [angle, step, size, seen] = [turn(at), walk(at), near(walk(at)), now];
  }
  close(size, 1);
  close(seen, 1);
  const last = edge(turn(ease(1 - 1 / FRAMES)), walk(ease(1 - 1 / FRAMES)));
  assert.ok(last * 390 < 1, 'the last frame before the door is taken away has under a point of it left');
});

test('the face darkens as it turns away, and is darkest square to the wall', () => {
  assert.equal(away(0), 0);
  close(away(60), 0.5);
  close(away(SQUARE), 1);
  close(away(SQUARE + 20), 1);
});

test('the whole move is one swing after a short pause, between 0.7 and 1 second', () => {
  const step = plan(false);
  assert.deepEqual(step, { settle: SETTLE, swing: SWING, fade: 0, open: SETTLE + SWING });
  assert.ok(step.settle > 0 && step.settle <= 80, 'the pause is a few frames, not a beat');
  assert.ok(step.open >= 700 && step.open <= 1000);
});

test('with Reduce Motion there is no pause, no swing and no travel: a short fade, then it is open', () => {
  assert.deepEqual(plan(true), { settle: 0, swing: 0, fade: FADE, open: FADE });
  assert.ok(FADE > 0 && FADE <= 200);
});

test('the leaf is whole for most of the swing and fades out over its last degrees, with no step', () => {
  for (let angle = 0; angle <= LEAVE; angle += 6) assert.equal(gone(angle), 1);
  assert.equal(gone(SQUARE), 0);
  assert.ok(LEAVE >= 60 && LEAVE < SQUARE);
  let last = 1;
  for (let angle = LEAVE; angle <= SQUARE; angle += 0.5) {
    const now = gone(angle);
    assert.ok(now <= last && last - now < 0.06, `no step at ${angle}`);
    last = now;
  }
});
