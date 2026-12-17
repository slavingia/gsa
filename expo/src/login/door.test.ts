import assert from 'node:assert/strict';
import { test } from 'node:test';

import { away, BACK, BOUND, CAST, cleared, DIM, edge, entry, FADE, far, gloom, gone, GRIP, hinge, KEYS, latch, lean, LEAD, LET, near, OPEN, PAINT, plan, pressed, ready, REST, shadow, SHADE, SIGHT, SQUARE, STEP, TOTAL, turn, WAIT, walk, wide } from './hinge';

const close = (got: number, want: number, by = 1e-9) => assert.ok(Math.abs(got - want) <= by, `${got} is not ${want}`);
const radians = (angle: number) => (angle * Math.PI) / 180;
const FRAME = 1000 / 60;
const WIDTH = 390;
const HEIGHT = 844;
const frames = (until: number) => Array.from({ length: Math.floor(until / FRAME) + 1 }, (_, n) => n * FRAME);
const leaves = () => {
  let low = 0;
  let high = TOTAL;
  for (let n = 0; n < 60; n++) {
    const mid = (low + high) / 2;
    if (gone(mid)) high = mid;
    else low = mid;
  }
  return high;
};
const peak = () => {
  let best = 0;
  for (let t = 0; t <= TOTAL; t += 0.25) if (near(t) > near(best)) best = t;
  return best;
};

test('shut, the leaf is the whole screen and nothing has moved', () => {
  assert.equal(turn(0), 0);
  assert.equal(walk(0), 0);
  assert.equal(wide(0), 1);
  assert.equal(hinge(0), 0);
  assert.equal(far(0), 1);
  assert.equal(edge(0), 1);
  assert.equal(near(0), BACK);
  assert.equal(away(0), 0);
  assert.equal(latch(0), 0);
  assert.equal(shadow(0), 0);
  assert.equal(gloom(0), 1);
  assert.equal(gone(0), false);
  for (const t of [-100, -1]) {
    assert.equal(turn(t), 0);
    assert.equal(edge(t), 1);
    assert.equal(near(t), BACK);
  }
});

test('the door hangs on the left: the hinge stays off the screen and the latch side of the frame does not move', () => {
  for (const t of frames(TOTAL)) {
    assert.ok(hinge(t) <= 0, `the hinge came onto the screen at ${t}`);
    close(hinge(t) + wide(t), 1);
    assert.ok(wide(t) >= 1 && wide(t) <= 1 + STEP);
  }
});

test('one turn about the hinge, seen from in front of it, puts the free edge where the shadow and the dim think it is', () => {
  for (const t of frames(leaves())) {
    const a = radians(lean(t));
    const depth = SIGHT / (SIGHT + Math.sin(a));
    close(depth, far(t));
    close(hinge(t) + wide(t) * Math.cos(a) * depth, edge(t));
    assert.ok(lean(t) >= 0 && lean(t) < SQUARE, `the back of the door shows at ${t}`);
  }
  assert.ok(lean(TOTAL) < SQUARE);
  assert.ok(turn(TOTAL) > SQUARE && turn(TOTAL) < OPEN, 'the push runs on past square so the door is still moving when it leaves');
});

test('the door starts from rest with no jump in speed, and is plainly moving within a few frames', () => {
  const place = frames(leaves()).map((t) => edge(t) * WIDTH);
  const speed = place.slice(1).map((now, n) => place[n] - now);
  const top = Math.max(...speed);
  assert.ok(speed[0] > 0 && speed[0] < 0.5, `the first frame moves the edge ${speed[0]} points`);
  assert.ok(speed.every((step) => step > 0), 'the edge stalls or comes back');
  for (let n = 1; n < speed.length; n++) assert.ok(Math.abs(speed[n] - speed[n - 1]) < top / 8, `the edge jerks at frame ${n}`);
  assert.ok(WIDTH - edge(50) * WIDTH > 2, 'nothing has moved after three frames');
  assert.ok(WIDTH - edge(100) * WIDTH > 12, 'the door is not plainly moving after six frames');
  assert.ok(top < WIDTH / 16, 'the edge crosses more than a sixteenth of the screen in one frame');
  const fastest = speed.indexOf(top) * FRAME;
  assert.ok(fastest > 200 && fastest < 350, `the edge is fastest at ${fastest} ms`);
});

test('the button that was pressed lets go on the door’s clock: as it was on the first frame, free before the leaf has gone far', () => {
  assert.equal(pressed(-50), 1);
  assert.equal(pressed(0), 1);
  assert.equal(pressed(LET), 0);
  assert.equal(pressed(TOTAL), 0);
  let last = 1;
  for (const t of frames(LET)) {
    assert.ok(pressed(t) <= last, `the press came back at ${t}`);
    assert.ok(last - pressed(t) < 0.25, `the press let go in a jump at ${t}`);
    last = pressed(t);
  }
  assert.ok(pressed(FRAME) > 0.9, 'the button changed on the door’s first frame');
  assert.ok((1 - edge(LET)) * WIDTH < WIDTH / 12, 'the leaf was well on its way before the button let go');
});

test('the door leaves by the left side while still moving: no soft landing on the screen, no sliver, no fade', () => {
  const out = leaves();
  assert.ok(out > 400 && out < 500, `the door leaves at ${out} ms`);
  const before = (edge(out - FRAME) - edge(out)) * WIDTH;
  const top = Math.max(...frames(out).map((t) => (edge(t) - edge(t + FRAME)) * WIDTH));
  assert.ok(before > 10, `the last frame on the screen moves the edge only ${before} points`);
  assert.ok(before > top * 0.6, 'the door has slowed to a crawl before it leaves');
  assert.ok(turn(out) > 75 && turn(out) < SQUARE, `the door is at ${turn(out)} degrees when it leaves`);
  assert.ok(wide(out) * Math.cos(radians(turn(out))) * far(out) * WIDTH > 40, 'the leaf is edge-on when it leaves, so its last frames are a line');
  for (let t = out; t <= TOTAL + 200; t += 1) assert.ok(gone(t), `the door comes back at ${t}`);
  let last = 1;
  for (let t = 1; t <= out; t += 1) {
    assert.ok(edge(t) < last, `the edge stops at ${t}`);
    last = edge(t);
  }
});

test('what belongs to the door has cleared by the time it leaves', () => {
  const out = leaves();
  close(shadow(out), 0, 1e-6);
  close(gloom(out), 0, 1e-6);
  for (const t of frames(out)) {
    assert.ok(shadow(t) >= 0 && shadow(t) <= 1);
    assert.ok(gloom(t) >= 0 && gloom(t) <= 1);
    assert.ok(away(t) >= 0 && away(t) <= 1);
  }
  for (let t = out; t <= TOTAL; t += FRAME) {
    assert.equal(shadow(t), 0);
    assert.equal(gloom(t), 0);
  }
  const before = out - FRAME;
  assert.ok(CAST * shadow(before) < 0.1 && DIM * gloom(before) < 0.01, 'the shadow or the dim is still plain on the last frame');
  let [dark, lit] = [0, 1];
  for (const t of frames(out)) {
    assert.ok(away(t) >= dark && gloom(t) <= lit, `the light goes the wrong way at ${t}`);
    [dark, lit] = [away(t), gloom(t)];
  }
  assert.ok(SHADE * away(out) > 0.4 && SHADE * away(out) < 0.75);
  assert.equal(latch(TOTAL), 1);
});

test('the home comes forward on the same clock: full size as the door clears, a little past it, then exactly at rest', () => {
  const out = leaves();
  const top = peak();
  let full = 0;
  while (near(full) < 1) full += 0.25;
  assert.ok(full > WAIT && full < out, `the home is full size at ${full} ms, the door leaves at ${out}`);
  assert.ok(Math.abs(top - out) < 40, `the home is largest at ${top} ms, the door leaves at ${out}`);
  assert.ok(near(top) > 1.01 && near(top) < 1.02, `the home goes ${near(top)} of its size`);
  assert.ok(GRIP >= 0.5 && GRIP < 0.75, 'one overshoot, no wobble');
  for (let t = FRAME; t <= top; t += FRAME) assert.ok(near(t) >= near(t - FRAME), `the home shrinks at ${t}`);
  for (let t = top + FRAME; t <= TOTAL; t += FRAME) {
    assert.ok(near(t) <= near(t - FRAME) + 1e-4, `the home bounces at ${t}`);
    assert.ok((1 - near(t)) * (HEIGHT / 2) < 0.1, `the home falls short at ${t}`);
  }
  assert.equal(near(TOTAL), 1);
  assert.equal(near(TOTAL + 500), 1);
  assert.ok(Math.abs(near(TOTAL - FRAME) - 1) * (HEIGHT / 2) < 0.05, 'the home is still moving on its last frame');
  assert.ok(REST < TOTAL - out, 'the home is held back before the door has left');
  const pace = frames(TOTAL).map((t) => (near(t + FRAME) - near(t)) * (HEIGHT / 2));
  const quick = Math.max(...pace.map(Math.abs));
  assert.ok(pace[Math.ceil(WAIT / FRAME)] < 0.3, 'the home starts with a jump');
  for (let n = 1; n < pace.length; n++) assert.ok(Math.abs(pace[n] - pace[n - 1]) < quick / 4, `the home jerks at frame ${n}`);
});

test('the whole move is one clock: the door is gone in under half a second and everything is still soon after', () => {
  assert.deepEqual(plan(false), { move: TOTAL, fade: 0, open: TOTAL });
  assert.ok(TOTAL >= 550 && TOTAL <= 700);
  assert.ok(TOTAL - leaves() >= 150, 'the home has no time to settle after the door');
});

test('with Reduce Motion nothing travels: a short fade, then it is open', () => {
  assert.deepEqual(plan(true), { move: 0, fade: FADE, open: FADE });
  assert.ok(FADE > 0 && FADE <= 200);
});

test('the door waits for the home to be laid out and drawn, for the keyboard to go, and never for long', () => {
  const wait = { laid: false, drawn: 0, typing: false, waited: 0 };
  assert.equal(ready(wait), false);
  assert.equal(ready({ ...wait, waited: BOUND - 1 }), false);
  assert.equal(ready({ ...wait, laid: true, waited: 16 }), false);
  assert.equal(ready({ ...wait, laid: true, drawn: PAINT - 1, waited: 33 }), false);
  assert.equal(ready({ ...wait, laid: true, drawn: PAINT, waited: 50 }), true);
  assert.equal(ready({ ...wait, drawn: PAINT, waited: 50 }), false);
  assert.equal(ready({ ...wait, waited: BOUND }), true);
  assert.equal(ready({ ...wait, laid: true, drawn: PAINT, typing: true, waited: 50 }), false);
  assert.equal(ready({ ...wait, laid: true, drawn: PAINT, typing: true, waited: KEYS - 1 }), false);
  assert.equal(ready({ ...wait, laid: true, drawn: PAINT, typing: true, waited: KEYS }), true);
  assert.equal(ready({ ...wait, typing: true, waited: KEYS }), true);
  assert.ok(PAINT >= 2 && BOUND <= 400 && KEYS <= 500);
  assert.equal(cleared(250), 250 * LEAD);
  assert.equal(cleared(0), 0);
  assert.equal(cleared(-20), 0);
  assert.equal(cleared(5000), KEYS);
  assert.ok(LEAD > 0.5 && LEAD < 1);
});

test('the door plays once for a sign-in: not on the way back from another page, and again after signing out', () => {
  const none = { arriving: false, home: false };
  const page = { turns: false, signedIn: true };
  const talk = { turns: true, signedIn: true };
  assert.deepEqual(entry(none, { turns: false, signedIn: false }), none);
  assert.deepEqual(entry(none, page), none);
  const first = entry(none, talk);
  assert.deepEqual(first, { arriving: true, home: true });
  assert.deepEqual(entry(first, talk), { arriving: true, home: true });
  const opened = { ...first, arriving: false };
  assert.deepEqual(entry(opened, talk), { arriving: false, home: true });
  const profile = entry(opened, page);
  assert.deepEqual(profile, { arriving: false, home: true });
  assert.deepEqual(entry(profile, talk), { arriving: false, home: true });
  const interrupted = entry(first, page);
  assert.deepEqual(interrupted, { arriving: false, home: true });
  assert.deepEqual(entry(interrupted, talk), { arriving: false, home: true });
  const out = entry(opened, { turns: false, signedIn: false });
  assert.deepEqual(out, none);
  assert.deepEqual(entry(entry(out, page), talk), { arriving: true, home: true });
});
