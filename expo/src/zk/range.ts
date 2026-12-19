// A Bulletproofs range proof (Bünz et al., 2018) over P-256: it shows that a sealed number is between 0 and
// 2^32 − 1 and shows nothing else about it. Written for this concept and not reviewed. See SEALED.md.
import { bases, BITS, concat, DOMAIN, dot, inv, mod, msm, randomScalar, readPoint, readScalar, toBytes, Transcript, type Pt } from './group';

const ROUNDS = Math.log2(BITS);
/** Four points, three numbers, two points a round and two last numbers: 622 bytes at 32 bits. */
export const PROOF_BYTES = 33 * (4 + 2 * ROUNDS) + 32 * 5;

const powers = (base: bigint, count = BITS) => {
  const out = [1n];
  for (let i = 1; i < count; i++) out.push(mod(out[i - 1] * base));
  return out;
};
const TWOS = powers(2n);

function start(sealed: Pt, context: Uint8Array) {
  const transcript = new Transcript(`${DOMAIN} range ${BITS}`);
  transcript.absorb('context', context);
  transcript.point('V', sealed);
  return transcript;
}

/**
 * Proves that the number sealed as value·G + blinding·H is in range. `context` is everything the proof is for: it
 * goes into every challenge, so the proof is worthless anywhere else.
 */
export function prove(value: bigint, blinding: bigint, context: Uint8Array): Uint8Array {
  if (value < 0n || value >> BigInt(BITS)) throw new Error('Out of range');
  const { G, H, U, Gs, Hs } = bases();
  const transcript = start(msm([G, H], [value, blinding]), context);

  const aL = Array.from({ length: BITS }, (_, i) => (value >> BigInt(i)) & 1n);
  const aR = aL.map((bit) => mod(bit - 1n));
  const alpha = randomScalar();
  const A = msm([H, ...Gs, ...Hs], [alpha, ...aL, ...aR]);
  const sL = aL.map(randomScalar);
  const sR = aL.map(randomScalar);
  const rho = randomScalar();
  const S = msm([H, ...Gs, ...Hs], [rho, ...sL, ...sR]);
  transcript.point('A', A);
  transcript.point('S', S);
  const y = transcript.challenge('y');
  const z = transcript.challenge('z');
  const zz = mod(z * z);
  const ys = powers(y);

  // l(x) = l0 + l1·x and r(x) = r0 + r1·x. Their inner product is t0 + t1·x + t2·x², and t0 is fixed by the range.
  const l0 = aL.map((a) => mod(a - z));
  const r0 = aR.map((a, i) => mod(ys[i] * (a + z) + zz * TWOS[i]));
  const r1 = sR.map((s, i) => mod(ys[i] * s));
  const t1 = mod(dot(l0, r1) + dot(sL, r0));
  const t2 = dot(sL, r1);
  const tau1 = randomScalar();
  const tau2 = randomScalar();
  const T1 = msm([G, H], [t1, tau1]);
  const T2 = msm([G, H], [t2, tau2]);
  transcript.point('T1', T1);
  transcript.point('T2', T2);
  const x = transcript.challenge('x');

  let a = l0.map((l, i) => mod(l + sL[i] * x));
  let b = r0.map((r, i) => mod(r + r1[i] * x));
  const tHat = dot(a, b);
  const taux = mod(tau2 * x * x + tau1 * x + zz * blinding);
  const mu = mod(alpha + rho * x);
  transcript.scalar('t', tHat);
  transcript.scalar('taux', taux);
  transcript.scalar('mu', mu);
  const Q = U.multiply(transcript.challenge('w'));

  // The inner product argument: halve the vectors until one number is left on each side.
  const yInverse = powers(inv(y));
  let g = Gs;
  let h = Hs.map((point, i) => point.multiply(yInverse[i]));
  const rounds: Uint8Array[] = [];
  while (a.length > 1) {
    const half = a.length / 2;
    const [aLo, aHi, bLo, bHi] = [a.slice(0, half), a.slice(half), b.slice(0, half), b.slice(half)];
    const [gLo, gHi, hLo, hHi] = [g.slice(0, half), g.slice(half), h.slice(0, half), h.slice(half)];
    const L = msm([...gHi, ...hLo, Q], [...aLo, ...bHi, dot(aLo, bHi)]);
    const R = msm([...gLo, ...hHi, Q], [...aHi, ...bLo, dot(aHi, bLo)]);
    transcript.point('L', L);
    transcript.point('R', R);
    rounds.push(L.toBytes(true), R.toBytes(true));
    const u = transcript.challenge('u');
    const ui = inv(u);
    g = gLo.map((point, i) => msm([point, gHi[i]], [ui, u]));
    h = hLo.map((point, i) => msm([point, hHi[i]], [u, ui]));
    a = aLo.map((lo, i) => mod(lo * u + aHi[i] * ui));
    b = bLo.map((lo, i) => mod(lo * ui + bHi[i] * u));
  }
  return concat(
    A.toBytes(true), S.toBytes(true), T1.toBytes(true), T2.toBytes(true),
    toBytes(tHat), toBytes(taux), toBytes(mu), ...rounds, toBytes(a[0]), toBytes(b[0]),
  );
}

/** Whether `proof` shows that the number sealed in `sealed` is in range, for this context and no other. */
export function verify(sealed: Pt, proof: Uint8Array, context: Uint8Array): boolean {
  try {
    if (proof.length !== PROOF_BYTES) return false;
    let at = 0;
    const point = () => readPoint(proof.subarray(at, (at += 33)));
    const scalar = () => readScalar(proof.subarray(at, (at += 32)));
    const [A, S, T1, T2] = [point(), point(), point(), point()];
    const [tHat, taux, mu] = [scalar(), scalar(), scalar()];
    const Ls: Pt[] = [];
    const Rs: Pt[] = [];
    for (let round = 0; round < ROUNDS; round++) {
      Ls.push(point());
      Rs.push(point());
    }
    const [a, b] = [scalar(), scalar()];

    const { G, H, U, Gs, Hs } = bases();
    const transcript = start(sealed, context);
    transcript.point('A', A);
    transcript.point('S', S);
    const y = transcript.challenge('y');
    const z = transcript.challenge('z');
    transcript.point('T1', T1);
    transcript.point('T2', T2);
    const x = transcript.challenge('x');
    transcript.scalar('t', tHat);
    transcript.scalar('taux', taux);
    transcript.scalar('mu', mu);
    const w = transcript.challenge('w');
    const us = Ls.map((L, round) => {
      transcript.point('L', L);
      transcript.point('R', Rs[round]);
      return transcript.challenge('u');
    });
    const uis = us.map(inv);

    // 1. The polynomial the prover committed to has the constant term the range demands.
    const zz = mod(z * z);
    const ys = powers(y);
    const sum = (list: bigint[]) => mod(list.reduce((total, value) => total + value, 0n));
    const delta = mod((z - zz) * sum(ys) - zz * z * sum(TWOS));
    const first = msm([G, H, sealed, T1, T2], [tHat - delta, taux, -zz, -x, -x * x]);
    if (!first.is0()) return false;

    // 2. The two vectors behind tHat exist: fold the generators the way the prover folded the vectors.
    const yInverse = powers(inv(y));
    const s = Array.from({ length: BITS }, (_, i) =>
      us.reduce((product, u, round) => mod(product * ((i >> (ROUNDS - 1 - round)) & 1 ? u : uis[round])), 1n));
    const second = msm(
      [A, S, H, U, ...Gs, ...Hs, ...Ls, ...Rs],
      [
        1n, x, -mu, w * mod(tHat - a * b),
        ...s.map((si) => -z - a * si),
        ...s.map((si, i) => z + yInverse[i] * mod(zz * TWOS[i] - b * inv(si))),
        ...us.map((u) => u * u),
        ...uis.map((ui) => ui * ui),
      ],
    );
    return second.is0();
  } catch {
    return false;
  }
}
