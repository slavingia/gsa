export const N = 19;
export const M = 16;
export const K = 7;
export const HH = 0.71;
export const TC = 0.012;
export const DZ = 0.0028;
export const FAR = 1e9;
export const FIRST = 1.5;
export const GAP = 0.15;
export const FLIGHT = 0.95;
export const BRISK = 1.6;
export const BOARD = { w: 414, h: 588 };
export const R = 2;

const OX = 540;
const OY = 900;
const PI = Math.PI;

export type Cam = { ax: number; ay: number; bx: number; by: number; bz: number; z: number; tx: number; ty: number };
export type Fit = { s: number; x: number; y: number };
export type Plan = { open: number; cam: number; turn: number; phone: number; read: number; done: number; taus: number[]; close: number; glow: boolean };

export type Phase = 'opening' | 'ask' | 'page' | 'found' | 'reading' | 'sent' | 'accepted' | 'settle';
export type Leaf = { on: boolean; recto: boolean; m: number[][]; base: number[]; tilt: number[]; cast: number[] | null };
export type Shape = { a: number[]; b: number[]; ex: number; ez: number; recto: boolean };
export type Frame = {
  t: number;
  near: number;
  cover: number[];
  face: boolean;
  angle: number;
  board: number[];
  base: number[];
  blocks: (number[] | null)[];
  casts: (number[] | null)[];
  leaves: Leaf[];
  k: number;
  l: number;
  glint: number;
  lit: number;
  rings: { scale: number; opacity: number }[];
  phone: number[];
  held: number;
  small: number;
  ground: number;
  pool: number;
  wind: number;
};

export function clamp(v: number, lo = 0, hi = 1) {
  'worklet';
  return Math.min(hi, Math.max(lo, v));
}

export function seg(t: number, a: number, b: number) {
  'worklet';
  return clamp((t - a) / (b - a));
}

export function eio(u: number) {
  'worklet';
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

export function eo(u: number) {
  'worklet';
  return 1 - Math.pow(1 - u, 3);
}

export function lerp(a: number, b: number, r: number) {
  'worklet';
  return a + (b - a) * r;
}

export function fly(u: number) {
  'worklet';
  return 1 - Math.pow(1 - u * (0.4 + 0.6 * Math.min(1, u / 0.12)), 2.2);
}

export function aim(yaw: number, pitch: number): Cam {
  'worklet';
  const ax = 400 * Math.cos(yaw);
  const ay = 400 * Math.sin(yaw);
  return { ax, ay, bx: ay * Math.sin(pitch), by: ax * Math.sin(pitch), bz: 400 * Math.cos(pitch), z: 1, tx: 0, ty: 0 };
}

export function px(c: Cam, x: number, y: number) {
  'worklet';
  return c.z * (OX + c.ax * x + c.ay * y) + c.tx;
}

export function py(c: Cam, x: number, y: number, z: number) {
  'worklet';
  return c.z * (OY + c.bx * x - c.by * y - c.bz * z) + c.ty;
}

export function camera(near: number, drift: number, fit: Fit): Cam {
  'worklet';
  const c = aim(lerp(0.2443, 0, near), lerp(1.0123, 1.3265, near));
  const z = lerp(1.02 + 0.05 * drift, 1.4, near);
  const cx = lerp(OX + 8, px(c, 0.5175, 0), near);
  const cy = lerp(OY - 15, py(c, 0.5175, 0, 0.04), near);
  c.z = fit.s * z;
  c.tx = fit.s * (540 - cx * z) + fit.x;
  c.ty = fit.s * (860 - cy * z) + fit.y;
  return c;
}

export function warp(q: number[], w: number, h: number): number[] {
  'worklet';
  const ux = (q[2] - q[0] + q[4] - q[6]) / 2;
  const uy = (q[3] - q[1] + q[5] - q[7]) / 2;
  const vx = (q[6] - q[0] + q[4] - q[2]) / 2;
  const vy = (q[7] - q[1] + q[5] - q[3]) / 2;
  const mx = (q[0] + q[2] + q[4] + q[6]) / 4;
  const my = (q[1] + q[3] + q[5] + q[7]) / 4;
  const a = ux / w;
  const b = uy / w;
  const c = vx / h;
  const d = vy / h;
  return [a, b, c, d, mx - w / 2, my - h / 2];
}

export function plane(c: Cam, th: number, zh: number, w: number, h: number): number[] {
  'worklet';
  const cs = Math.cos(th);
  const sn = Math.sin(th);
  const ex = (w / 400) * cs;
  const ez = zh + (w / 400) * sn;
  const top = 0.735;
  const low = 0.735 - h / 400;
  return warp([px(c, 0, top), py(c, 0, top, zh), px(c, ex, top), py(c, ex, top, ez), px(c, ex, low), py(c, ex, low, ez), px(c, 0, low), py(c, 0, low, zh)], w, h);
}

export function slab(c: Cam, x: number, y: number, z: number, w: number, h: number): number[] {
  'worklet';
  const x1 = x + w / 400;
  const y1 = y - h / 400;
  return warp([px(c, x, y), py(c, x, y, z), px(c, x1, y), py(c, x1, y, z), px(c, x1, y1), py(c, x1, y1, z), px(c, x, y1), py(c, x, y1, z)], w, h);
}

function run(c: Cam, a0: number, kap: number, y: number, z0: number) {
  'worklet';
  const out = [px(c, 0, y), py(c, 0, y, z0)];
  let x = 0;
  let z = z0;
  for (let j = 0; j < K; j++) {
    const s = (j + 0.5) / K;
    const a = clamp(a0 + kap * s * s, 0, PI);
    x += Math.cos(a) / K;
    z += Math.sin(a) / K;
    out.push(px(c, x, y), py(c, x, y, z));
  }
  out.push(x, z);
  return out;
}

export function shape(c: Cam, th: number, kap: number, tw: number, z0: number): Shape {
  'worklet';
  const a = run(c, th + tw, kap, -HH, z0);
  const b = run(c, th - tw, kap, HH, z0);
  const e = 2 * K;
  const n = 2 * K + 2;
  return {
    a,
    b,
    ex: (a[n] + b[n]) / 2,
    ez: (a[n + 1] + b[n + 1]) / 2,
    recto: (a[e] - a[0]) * (b[1] - a[1]) - (a[e + 1] - a[1]) * (b[0] - a[0]) < 0,
  };
}

export function cover4(q: number[], w: number, h: number): number[] {
  'worklet';
  let ux = (q[2] - q[0] + q[4] - q[6]) / 2;
  let uy = (q[3] - q[1] + q[5] - q[7]) / 2;
  const vx = (q[6] - q[0] + q[4] - q[2]) / 2;
  const vy = (q[7] - q[1] + q[5] - q[3]) / 2;
  const mx = (q[0] + q[2] + q[4] + q[6]) / 4;
  const my = (q[1] + q[3] + q[5] + q[7]) / 4;
  const dx = (q[0] - q[2] + q[4] - q[6]) / 4;
  const dy = (q[1] - q[3] + q[5] - q[7]) / 4;
  const tall = Math.hypot(vx, vy) || 1;
  let det = ux * vy - uy * vx;
  if (Math.abs(det) < 0.05 * tall) {
    const turn = det < 0 ? -1 : 1;
    ux += (turn * 0.05 * vy) / tall;
    uy -= (turn * 0.05 * vx) / tall;
    det = ux * vy - uy * vx;
  }
  const wide = Math.min(3, 1 + 2 * Math.abs((dx * vy - dy * vx) / det));
  const high = Math.min(1.05, 1 + 2 * Math.abs((ux * dy - uy * dx) / det));
  return [(ux * wide) / w, (uy * wide) / w, (vx * high) / h, (vy * high) / h, mx - w / 2, my - h / 2];
}

export function strips(sh: Shape, w: number, h: number): number[][] {
  'worklet';
  const out: number[][] = [];
  for (let j = 0; j < K; j++) {
    const i = 2 * j;
    for (let r = 0; r < R; r++) {
      const p = r / R;
      const q = (r + 1) / R;
      out.push(
        cover4(
          [
            lerp(sh.b[i], sh.a[i], p),
            lerp(sh.b[i + 1], sh.a[i + 1], p),
            lerp(sh.b[i + 2], sh.a[i + 2], p),
            lerp(sh.b[i + 3], sh.a[i + 3], p),
            lerp(sh.b[i + 2], sh.a[i + 2], q),
            lerp(sh.b[i + 3], sh.a[i + 3], q),
            lerp(sh.b[i], sh.a[i], q),
            lerp(sh.b[i + 1], sh.a[i + 1], q),
          ],
          w,
          h / R,
        ),
      );
    }
  }
  return out;
}

export function shades(th: number, kap: number, recto: boolean, dim: number, reach: number) {
  'worklet';
  const at = (s: number) => {
    const a = clamp(th + kap * s * s, 0, PI);
    const lit = clamp((0.5 * Math.sin(a) + 0.81 * Math.cos(a)) * (recto ? 1.08 : -1.08)) * dim;
    const under = reach > 0 ? 0.17 * clamp((reach - s) / 0.14 + 0.5) : 0;
    return 1 - (1 - 0.34 * (1 - lit)) * (1 - under);
  };
  const base: number[] = [];
  const tilt: number[] = [];
  let left = at(0);
  for (let j = 0; j < K; j++) {
    const right = at((j + 1) / K);
    const low = Math.min(left, right);
    base.push(low);
    tilt.push((right - left) / (1 - low));
    left = right;
  }
  return { base, tilt };
}

function quad(c: Cam, xa: number, sa: number, xb: number, sb: number, hh: number) {
  'worklet';
  return warp([px(c, xa, sa + hh), py(c, xa, sa + hh, 0), px(c, xb, sb + hh), py(c, xb, sb + hh, 0), px(c, xb, sb - hh), py(c, xb, sb - hh, 0), px(c, xa, sa - hh), py(c, xa, sa - hh, 0)], 100, 100);
}

function edge(c: Cam, x0: number, y0: number, x1: number, y1: number, za: number, zb: number) {
  'worklet';
  return warp([px(c, x0, y0), py(c, x0, y0, zb), px(c, x1, y1), py(c, x1, y1, zb), px(c, x1, y1), py(c, x1, y1, za), px(c, x0, y0), py(c, x0, y0, za)], 100, 10);
}

function shadow(c: Cam, ex: number, ez: number) {
  'worklet';
  const xs = ex + 0.62 * ez;
  return xs >= 0 ? quad(c, 0, 0, xs, -0.37 * ez, 0.72) : quad(c, xs, -0.37 * ez, 0, 0, 0.72);
}

export const zRight = (i: number) => {
  'worklet';
  return TC + (N - i) * DZ;
};

export const zLeft = (i: number) => {
  'worklet';
  return TC + (i + 1) * DZ + 0.004;
};

const IDLE: Leaf = { on: false, recto: true, m: [], base: [], tilt: [], cast: null };

export function swing(u: number) {
  'worklet';
  return u * u * (3 - 2 * u);
}

export function cover(o: number, c: number) {
  'worklet';
  const ow = seg(o, 1.25, 1.6);
  const cw = seg(c, 1.36, 1.7);
  return clamp(PI * (swing(seg(o, 0.2, 1.25)) - swing(seg(c, 0.64, 1.36))) - 0.1 * Math.sin(PI * ow) * (1 - ow) + 0.07 * Math.sin(PI * cw) * (1 - cw), 0, PI);
}

export function turns(t: number, plan: Plan) {
  'worklet';
  const c = (t - plan.close) * (plan.glow ? 1 : BRISK);
  let last = -1;
  for (let i = 0; i < M; i++) if (plan.taus[i] < FAR) last = i;
  const th: number[] = [];
  const uu: number[] = [];
  const vv: number[] = [];
  let k = 0;
  let l = 0;
  for (let i = 0; i < M; i++) {
    const u = seg(t, plan.taus[i], plan.taus[i] + FLIGHT);
    const r = (last - i) * 0.04;
    const v = i <= last ? seg(c, r, r + 0.66) : 0;
    uu.push(u);
    vv.push(v);
    th.push(PI * clamp(fly(u) - eio(v)));
    if (u > 0 && v < 1) k = i + 1;
    if (u >= 1 && v <= 0) l = i + 1;
  }
  for (let i = l + 1; i < k; i++) th[i] = Math.min(th[i], th[i - 1]);
  return { th, uu, vv, k, l, c };
}

export function scene(t: number, plan: Plan, fit: Fit, page: { w: number; h: number }): Frame {
  'worklet';
  const o = t - plan.open;
  const { th, uu, vv, k, l, c } = turns(t, plan);
  const wind = eio(seg(o, 0, 1)) * (1 - eio(seg(c, 0, 0.7))) * (0.8 + 0.2 * Math.sin(t * 1.7));
  const trem = plan.turn < FAR ? wind * (0.05 + 0.04 * Math.sin(t * 8.3) + 0.03 * Math.sin(t * 19.1 + 1)) : 0;
  const quiet = eio(seg(t - plan.read, 0, 0.6)) * (1 - eio(seg(t - plan.done, 0, 0.5))) * (1 - seg(c, 0, 0.3));
  const near = clamp(1 - eio(seg(o, 0, 1.5)) + eio(seg(c, 0.75, 2.05)));
  const cam = camera(near, seg(o, 1.5, 7.5), fit);
  const tc = cover(o, c);
  const zr = zRight(k);
  const zh = lerp(TC + N * DZ + 0.006, 0.006, tc / PI);
  const casts: (number[] | null)[] = [quad(cam, 0, 0, 1.035 + 0.62 * zr, -0.37 * zr, 0.735), tc > 3 || l ? quad(cam, -1.035, -0.02, 0, -0.02, 0.735) : null, null];
  let reach = 0;
  const fall = (ex: number, ez: number) => {
    const h = ez - zr;
    const xt = Math.min(1, ex + 0.62 * h);
    if (h > 0.02 && xt > 0.03) reach = Math.max(reach, xt);
  };
  if (tc > 0.05 && tc < 3) {
    const ex = 1.035 * Math.cos(tc);
    const ez = zh + 1.035 * Math.sin(tc);
    casts[2] = shadow(cam, ex, ez);
    fall(ex, ez);
  }
  const leaves: Leaf[] = [];
  for (let i = 0; i < M; i++) leaves.push(IDLE);
  for (let i = Math.max(0, l - 1); i < Math.min(M, k + 2); i++) {
    if (i === k) continue;
    if (i < l) {
      const stir = i === l - 1 ? 1.5 * trem * quiet : 0;
      const sh = shape(cam, PI, stir, 0, zLeft(i));
      const light = shades(PI, stir, false, 1, 0);
      leaves[i] = { on: true, recto: false, m: strips(sh, page.w / K, page.h), base: light.base, tilt: light.tilt, cast: null };
    } else if (i > k) {
      const sh = shape(cam, 0, 0, 0, zRight(i));
      const light = shades(0, 0, true, 1, 0);
      leaves[i] = { on: true, recto: true, m: strips(sh, page.w / K, page.h), base: light.base, tilt: light.tilt, cast: null };
    } else {
      const u = uu[i];
      const v = vv[i];
      if (v > 0 && v < 1 && i % 2 === 1 && plan.taus[i] + FLIGHT <= plan.close) continue;
      const kap =
        v > 0
          ? 0.55 * Math.sin(PI * v)
          : 0.55 * Math.sin(PI * Math.min(1, u / 0.35)) - 0.62 * Math.sin(PI * Math.max(0, (u - 0.2) / 0.8)) + trem * (1 - Math.min(1, u * 5)) + 0.07 * Math.sin(t * 21 + i * 2.4) * Math.sin(PI * u);
      const tw = v > 0 ? -0.12 * Math.sin(PI * v) : 0.2 * Math.sin(PI * u) * (i % 2 ? 1 : 0.55);
      const sh = shape(cam, th[i], kap, tw, lerp(zRight(i), zLeft(i), th[i] / PI));
      const dim = sh.recto && i > l && th[i - 1] < 1.9 ? 0.8 : 1;
      const light = shades(th[i], kap, sh.recto, dim, 0);
      leaves[i] = { on: true, recto: sh.recto, m: strips(sh, page.w / K, page.h), base: light.base, tilt: light.tilt, cast: shadow(cam, sh.ex, sh.ez) };
      fall(sh.ex, sh.ez);
    }
  }
  if (k < M) {
    const since = k ? t - plan.taus[k - 1] : 9;
    const amp = clamp(since / 0.15);
    const sh = shape(cam, 0, trem * amp, 0, zr);
    const light = shades(0, trem * amp, true, 1, reach);
    leaves[k] = { on: true, recto: true, m: strips(sh, page.w / K, page.h), base: light.base, tilt: light.tilt, cast: null };
  }
  const board = plane(cam, 0, 0, BOARD.w, BOARD.h);
  const lid = plane(cam, tc, zh, BOARD.w, BOARD.h);
  const face = lid[0] * lid[3] - lid[1] * lid[2] > 0;
  const glow = plan.glow;
  const p0 = seg(t - plan.phone, 0, 0.36);
  const lift = Math.max(eio(seg(t - plan.done, 0, 0.4)), eio(seg(c, 0, 0.4)));
  return {
    t,
    near,
    cover: lid,
    face,
    angle: tc,
    board,
    base: slab(cam, 0, HH, zRight(M), 400, 568),
    blocks: [edge(cam, 0, -HH, 1, -HH, TC, zr), edge(cam, 1, -HH, 1, HH, TC, zr), l ? edge(cam, -1, -HH, 0, -HH, TC, zLeft(l - 1)) : null],
    casts,
    leaves,
    k,
    l,
    glint: c > 1.3 ? (glow ? eio(seg(c, 1.6, 2.8)) : 0) : o < 4 ? Math.min(1, tc / 1.5) : 0,
    lit: glow ? eo(seg(c, 1.55, 2)) * (0.78 + 0.22 * Math.sin((Math.min(c, 60) - 1.55) * 3)) : 0,
    rings: [0, 1].map((i) => {
      const p = glow ? seg(c, 1.6 + i * 0.55, 3 + i * 0.55) : 1;
      return { scale: 0.7 + 2.6 * eo(p), opacity: 0.75 * (1 - p) * Math.min(1, p * 8) };
    }),
    phone: slab(cam, 0.44 - 0.1 * near + 0.9 * (1 - eo(p0)) + 0.5 * lift, 0.1 + 0.36 * near - 0.25 * (1 - eo(p0)), zr + 0.02 + 0.3 * lift, 212, 420),
    held: Math.min(1, p0 * 3) * (1 - lift),
    small: eio(seg(t - plan.cam, 0, 0.5)) * (1 - eio(seg(t - plan.turn, 0, 0.5))),
    ground: Math.max(eio(seg(t - plan.turn, 0, 0.9)), eio(seg(t - plan.read, 0, 0.9))) * (1 - eio(glow ? seg(c, 2.2, 2.7) : seg(c, 0, 0.9))),
    pool: 0.86 + 0.1 * Math.sin(t * 0.7),
    wind,
  };
}

export function rest(): Plan {
  return { open: FAR, cam: FAR, turn: FAR, phone: FAR, read: FAR, done: FAR, taus: Array.from({ length: M }, () => FAR), close: FAR, glow: false };
}

const EARLY: Phase[] = ['opening', 'ask', 'page'];

export function settled(phase: Phase, now: number, back = true): Plan {
  const past = now - 100;
  const plan = rest();
  if (phase === 'opening') return plan;
  plan.open = past;
  if (phase === 'ask') return plan;
  if (phase === 'page') return { ...plan, cam: past };
  if (back) {
    plan.turn = past;
    plan.taus = plan.taus.map(() => past);
  }
  plan.phone = past;
  if (phase === 'found') return plan;
  plan.read = past;
  if (phase === 'reading') return plan;
  plan.done = past;
  if (phase === 'sent') return plan;
  return { ...plan, close: past, glow: phase === 'accepted' };
}

export function leafed(plan: Plan, now: number): Plan {
  if (plan.turn < FAR) return plan;
  const turn = Math.max(now, plan.open + FIRST);
  const taus = plan.taus.map((_, i) => turn + i * GAP);
  return { ...plan, turn, taus, phone: taus[M - 1] + 0.7 * FLIGHT };
}

export function advance(plan: Plan, phase: Phase, now: number, back = true, still = false): Plan {
  if (still) return settled(phase, 0, back);
  const early = EARLY.includes(phase);
  const ending = phase === 'accepted' || phase === 'settle';
  let next = plan;
  if (next.close < FAR && !ending) next = settled(early ? phase : 'found', now, back);
  if (early && next.turn < FAR) next = settled(phase, now, back);
  if (!early && !ending && next.phone < FAR && back !== (next.turn < FAR)) next = settled('found', now, back);
  if (next.open === FAR) next = early ? { ...next, open: now } : ending ? next : settled('found', now, back);
  if (phase === 'page' && next.cam === FAR) next = { ...next, cam: Math.max(now, next.open + FIRST) };
  if (!early && !ending) {
    if (back) next = leafed(next, now);
    else if (next.phone === FAR) next = { ...next, phone: Math.max(now, next.open + 0.9) };
  }
  if ((phase === 'reading' || phase === 'sent') && next.read === FAR) next = { ...next, read: now };
  if (phase === 'sent' && next.done === FAR) next = { ...next, done: now };
  if (phase === 'found' && next.read < FAR) next = { ...next, read: FAR, done: FAR };
  if (ending) next = shut(next, now, phase === 'accepted');
  return next;
}

export function rested(plan: Plan) {
  return plan.phone + 0.4;
}

export function shut(plan: Plan, now: number, glow: boolean): Plan {
  if (plan.close < FAR) return plan;
  if (plan.open === FAR) return { ...plan, close: now, glow };
  const taus = plan.taus.map((tau) => (tau <= now + 0.5 ? tau : FAR));
  const last = taus.reduce((best, tau) => (tau < FAR ? Math.max(best, tau) : best), -FAR);
  return { ...plan, taus, glow, close: Math.max(now + 0.1, plan.open + 1.9, last + 0.5) };
}

export function over(plan: Plan) {
  return plan.close + (plan.glow ? 2.7 : 1.36 / BRISK);
}

export const EAGLE = { u0: 0.62, v0: 0.76 };

export function eagle(i: number): number[][][] {
  const ph = ((i + 0.5) / 6) * 2 * PI;
  const f1 = 0.8 * Math.sin(ph);
  const f2 = 1.1 * f1 + 0.3 * Math.sin(ph - 1.1);
  const cb = Math.cos(-0.14);
  const sb = Math.sin(-0.14);
  const cu = 0.845 + 0.004 * Math.sin(ph);
  const cv = 0.905 - 0.012 * Math.sin(ph);
  const thin = 0.35 + 0.65 * Math.abs(Math.sin(f1));
  const put = (points: number[][]) => points.map((p) => [cu + p[0] * cb - p[1] * sb, cv + (p[0] * sb + p[1] * cb) / 1.42]);
  const wing = (side: number, len: number, chord: number, sx: number, sy: number) => {
    const d1 = [side * Math.cos(f1), Math.sin(f1)];
    const d2 = [side * Math.cos(f2), Math.sin(f2)];
    const n1 = [-side * Math.sin(f1), Math.cos(f1)];
    const n2 = [-side * Math.sin(f2), Math.cos(f2)];
    const c = chord * thin;
    const wx = sx + d1[0] * len * 0.5;
    const wy = sy + d1[1] * len * 0.5;
    const tx = wx + d2[0] * len * 0.55;
    const ty = wy + d2[1] * len * 0.55;
    const q = (bx: number, by: number, dd: number[], nn: number[], a: number, b: number) => [bx + dd[0] * a * len + nn[0] * b * c, by + dd[1] * a * len + nn[1] * b * c];
    return put([q(sx, sy, d1, n1, 0, 0.2), q(wx, wy, d1, n1, 0, 0.25), q(tx, ty, d2, n2, 0, 0.06), q(tx, ty, d2, n2, -0.16, -0.2), q(tx, ty, d2, n2, -0.05, -0.42), q(tx, ty, d2, n2, -0.26, -0.5), q(tx, ty, d2, n2, -0.16, -0.76), q(wx, wy, d1, n1, 0, -1), q(sx, sy, d1, n1, 0, -0.95)]);
  };
  return [
    wing(1, 0.105, 0.05, 0.016, -0.006),
    put([[-0.07, -0.012], [-0.03, 0.01], [0.02, 0.008], [0.05, -0.006], [0.07, -0.022], [0.05, -0.03], [0.015, -0.034], [-0.03, -0.03], [-0.062, -0.036], [-0.085, -0.03]]),
    wing(-1, 0.13, 0.062, -0.014, -0.004),
  ];
}

export function blob(points: number[][], w: number, h: number) {
  const at = (p: number[]) => [p[0] * w, (1 - p[1]) * h];
  const mid = (a: number[], b: number[]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const say = (p: number[]) => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`;
  const q = points.map(at);
  let d = `M${say(mid(q[q.length - 1], q[0]))}`;
  q.forEach((p, i) => {
    d += `Q${say(p)} ${say(mid(p, q[(i + 1) % q.length]))}`;
  });
  return `${d}Z`;
}

export const front = (i: number) => (i < 6 ? 'p09' : i < 12 ? 'p18' : 'p29');
export const back = (i: number) => (i < 5 ? 'p08' : i < 11 ? 'p17' : 'p28');
