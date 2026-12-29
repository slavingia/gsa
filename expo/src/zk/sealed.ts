// A sealed fact: what an agency's app seals, what Login with America signs without seeing, what the wallet holds, what a
// checker asks and what the wallet answers. It began with an income amount and the IRS app. Every fact is a whole
// number, and a yes or no is the number 1 or 0. The contract is in SEALED.md.
import { p256 } from '@noble/curves/nist.js';
import { fromByteArray, toByteArray } from 'base64-js';

import { isDemoPublicKey, json, lifetime, program } from '../proof/income';
import { decode45, encode45 } from './base45';
import { bases, BITS, concat, mod, msm, randomScalar, readPoint, toBig, toBytes, utf8 } from './group';
import { prove, PROOF_BYTES, verify } from './range';

/** The facts an agency's app can seal, and the public detail that travels with each: a return type, or `current`. */
export const FACTS = {
  agi: ['single', 'joint'],
  ssa_earnings: ['current'],
  va_rating: ['current'],
  medicare_b: ['current'],
  medicaid_ut: ['current'],
} as const;
export type Fact = keyof typeof FACTS;
export const isFact = (value: unknown): value is Fact => typeof value === 'string' && Object.hasOwn(FACTS, value);
/** Seals made at a time. Each is shown once, so two showings cannot be matched by their seal. */
export const SEALS = 8;
export const ASK = 'LGR1:';
export const ANSWER = 'LGP1:';
/**
 * A question the wallet will answer. `yes` says which side of the limit is a yes: under it, or at it and over.
 * The words are here, with the limit, so the wallet and the checker say the same thing and neither takes its
 * wording from a code.
 */
export type Program = {
  verifier: string; purpose: string; fact: Fact; year: number; limit: number; yes: 'under' | 'over';
  source: string; asked: string; question: string; words: readonly [yes: string, no: string];
};
/**
 * One question for each fact, each with a fixed limit, so nobody can move a limit about to find a number. The programs and their rules
 * are real (.github/pr/verify/SOURCES.md); the checkers are unnamed counters where a program has many. A proof says “under”, so a rule
 * that says “not over” has the next whole dollar as its limit.
 */
export const PROGRAMS: readonly Program[] = [
  {
    verifier: 'Marshall White Center', ...program, fact: 'agi', yes: 'under', source: 'IRS', asked: '2025 AGI $46,771 or less?',
    question: 'Was your 2025 adjusted gross income $46,771 or less?', words: ['Yes, $46,771 or less', 'No, over $46,771'],
  },
  {
    verifier: 'Apartment manager', purpose: 'HOME apartment income review', fact: 'ssa_earnings', year: 2025, limit: 52401, yes: 'under', source: 'SSA',
    asked: '2025 earnings $52,400 or less?', question: 'Were your 2025 earnings on record at Social Security $52,400 or less?',
    words: ['Yes, $52,400 or less', 'No, over $52,400'],
  },
  {
    verifier: 'County office', purpose: 'Veteran property tax exemption', fact: 'va_rating', year: 2026, limit: 10, yes: 'over', source: 'VA',
    asked: 'VA rating 10% or more?', question: 'Is your VA disability rating 10% or more?',
    words: ['Yes, 10% or more', 'No, not 10% or more'],
  },
  {
    verifier: 'Medigap insurer', purpose: 'Medigap application', fact: 'medicare_b', year: 2026, limit: 1, yes: 'over', source: 'Medicare',
    asked: 'Enrolled in Medicare Part B?', question: 'Are you enrolled in Medicare Part B?',
    words: ['Yes, enrolled in Part B', 'No, not enrolled in Part B'],
  },
  {
    verifier: 'Phone company', purpose: 'Lifeline phone discount', fact: 'medicaid_ut', year: 2026, limit: 1, yes: 'over', source: 'Utah DWS',
    asked: 'Covered by Utah Medicaid?', question: 'Are you covered by Utah Medicaid?',
    words: ['Yes, covered by Medicaid', 'No, not covered by Medicaid'],
  },
];
export const programFor = (told: { fact: Fact; purpose: string; limit: number; year: number }) =>
  PROGRAMS.find((p) => p.fact === told.fact && p.purpose === told.purpose && p.limit === told.limit && p.year === told.year);
/** The answer in words that cannot be read the wrong way round. */
export const inWords = (program: Program, under: boolean) => program.words[(program.yes === 'under') === under ? 0 : 1];

export type Status = (typeof FACTS)[Fact][number];
export type Claims = { iss: string; fact: Fact; year: number; status: Status; seal: string; iat: number; exp: number };
/** Who signs seals, and the keys they sign with. */
export type Trust = { issuer: string; keys: Record<string, JsonWebKey> };
export type Opening = { r: string; seal: string };
export type Held = { r: string; token: string };
/** What the wallet keeps: the amount, and the seals Login with America signed that have not been shown yet. */
export type Sealed = { fact: Fact; amount: number; year: number; status: Status; trust: Trust; seals: Held[]; made: number; iat: number; exp: number };
export type Ask = { v: 1; verifier: string; purpose: string; fact: Fact; year: number; limit: number; nonce: string; iat: number };
export type Answer = { under: boolean; verifier: string; purpose: string; fact: Fact; limit: number; year: number; status: Status; iat: number; exp: number };
export type Refusal = 'invalid' | 'mismatch' | 'untrusted' | 'expired';

const seconds = () => Math.floor(Date.now() / 1000);
const strict = new TextDecoder('utf-8', { fatal: true });
export const b64 = (bytes: Uint8Array) => fromByteArray(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export function unb64(value: unknown, length?: number) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]*$/.test(value)) throw new Error('Invalid encoding');
  const bytes = Uint8Array.from(toByteArray(value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=')));
  if (b64(bytes) !== value || (length !== undefined && bytes.length !== length)) throw new Error('Invalid encoding');
  return bytes;
}

export const header = (kid: string) => json({ alg: 'ES256', typ: 'sealed-fact+jwt', kid });
const validKid = (kid: unknown): kid is string => typeof kid === 'string' && /^[A-Za-z0-9._-]{1,40}$/.test(kid);
/** Login with America dates a seal by the day, so the date cannot tell two people's seals apart. */
export const sealDay = (now = seconds()) => now - (now % 86400);

/** The agency app's part: hide the amount in `count` seals. Only the holder of `r` can prove anything about one. */
export function sealAmount(amount: number, count = SEALS): Opening[] {
  if (!Number.isSafeInteger(amount)) throw new Error('Not a whole amount');
  const { G, H } = bases();
  return Array.from({ length: count }, () => {
    const r = randomScalar();
    return { r: b64(toBytes(r)), seal: b64(msm([G, H], [BigInt(amount), r]).toBytes(true)) };
  });
}

function readClaims(bytes: Uint8Array): Claims {
  const text = strict.decode(bytes);
  const c = JSON.parse(text);
  const claims: Claims = { iss: c.iss, fact: c.fact, year: c.year, status: c.status, seal: c.seal, iat: c.iat, exp: c.exp };
  if (text !== JSON.stringify(claims) || typeof c.iss !== 'string' || !isFact(c.fact) || !Number.isSafeInteger(c.year) ||
      !(FACTS[c.fact as Fact] as readonly string[]).includes(c.status) || !Number.isSafeInteger(c.iat) || !Number.isSafeInteger(c.exp) ||
      c.iat < 0 || c.iat % 86400 || c.exp !== c.iat + lifetime) throw new Error('Invalid claims');
  readPoint(unb64(c.seal, 33));
  return claims;
}

function signedBy(trust: Trust, kid: string, input: string, signature: Uint8Array) {
  const key = validKid(kid) && Object.hasOwn(trust.keys, kid) ? trust.keys[kid] : undefined;
  if (!key || !isDemoPublicKey(key) || signature.length !== 64) return false;
  return p256.verify(signature, utf8(input), concat([4], unb64(key.x, 32), unb64(key.y, 32)), { lowS: false });
}

function readToken(token: string) {
  const parts = token.split('.');
  if (parts.length !== 3 || token.length > 1024) throw new Error('Invalid token');
  const kid = JSON.parse(strict.decode(unb64(parts[0]))).kid;
  if (!validKid(kid) || parts[0] !== header(kid)) throw new Error('Invalid header');
  const body = unb64(parts[1]);
  return { kid, body, claims: readClaims(body), input: parts[0] + '.' + parts[1], signature: unb64(parts[2], 64) };
}

/**
 * The agency app's check before it hands anything over: Login with America signed exactly the seals it was sent, for this
 * fact, year and status, with a key on Login with America's list. Anything else and nothing is kept.
 */
export function acceptSeals(fact: Fact, amount: number, year: number, status: Status, openings: Opening[], tokens: string[], trust: Trust, now = seconds()): Sealed | undefined {
  try {
    if (!openings.length || openings.length !== tokens.length) return;
    const { G, H } = bases();
    const read = tokens.map((token, i) => {
      const { kid, claims, input, signature } = readToken(token);
      const mine = b64(msm([G, H], [BigInt(amount), toBig(unb64(openings[i].r, 32))]).toBytes(true));
      if (!signedBy(trust, kid, input, signature) || claims.iss !== trust.issuer || claims.seal !== mine || claims.seal !== openings[i].seal ||
          claims.fact !== fact || claims.year !== year || claims.status !== status || claims.iat > now || claims.exp <= now) throw new Error('Not what was asked');
      return claims;
    });
    if (new Set(read.map((c) => c.seal)).size !== read.length || read.some((c) => c.iat !== read[0].iat)) return;
    return { fact, amount, year, status, trust, seals: openings.map(({ r }, i) => ({ r, token: tokens[i] })), made: tokens.length, iat: read[0].iat, exp: read[0].exp };
  } catch {
    return;
  }
}

const isNonce = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_-]{21}[AQgw]$/.test(value);
const askText = (ask: Ask) => ASK + encode45(utf8(JSON.stringify(ask)));

/** The checker's part: one question from the list, with a number used once so an old answer cannot be replayed. */
export function newAsk(program: Program = PROGRAMS[0], now = seconds()) {
  const { verifier, purpose, fact, year, limit } = program;
  const ask: Ask = { v: 1, verifier, purpose, fact, year, limit, nonce: b64(crypto.getRandomValues(new Uint8Array(16))), iat: now };
  return { ask, text: askText(ask) };
}

/** Reads a question. `unknown` is a well-formed question that is not on the list. */
export function parseAsk(text: string): Ask | 'invalid' | 'unknown' {
  try {
    if (!text.startsWith(ASK) || text.length > 720) return 'invalid';
    const a = JSON.parse(strict.decode(decode45(text.slice(ASK.length))));
    const ask: Ask = { v: a.v, verifier: a.verifier, purpose: a.purpose, fact: a.fact, year: a.year, limit: a.limit, nonce: a.nonce, iat: a.iat };
    if (text !== askText(ask) || a.v !== 1 || !isFact(a.fact) || typeof a.verifier !== 'string' || typeof a.purpose !== 'string' ||
        !Number.isSafeInteger(a.year) || !Number.isSafeInteger(a.limit) || !isNonce(a.nonce) || !Number.isSafeInteger(a.iat)) return 'invalid';
    const listed = PROGRAMS.some((p) => p.verifier === ask.verifier && p.purpose === ask.purpose && p.fact === ask.fact && p.year === ask.year && p.limit === ask.limit);
    return listed ? ask : 'unknown';
  } catch {
    return 'invalid';
  }
}

/** A question is good for five minutes. A minute of slack covers two phones whose clocks disagree. */
export const askIsCurrent = (ask: Ask, now = seconds()) => ask.iat <= now + 60 && now - ask.iat < 300;

const context = (ask: string, input: string, under: boolean) => {
  const [a, t] = [utf8(ask), utf8(input)];
  return concat(utf8(ANSWER), toBytes(BigInt(a.length), 4), a, toBytes(BigInt(t.length), 4), t, [under ? 1 : 0]);
};

/** Whether the wallet can answer this question from this card at all. */
export function canAnswer(sealed: Sealed, ask: Ask, now = seconds()) {
  const gap = sealed.amount < ask.limit ? ask.limit - 1 - sealed.amount : sealed.amount - ask.limit;
  return ask.fact === sealed.fact && ask.year === sealed.year && sealed.seals.length > 0 && sealed.exp > now && gap < 2 ** BITS;
}

/**
 * The wallet's part: answer one question with one seal. The answer says under or not, carries Login with America's signature
 * on the seal, and proves the sealed amount is on that side of the limit. It holds for this question only.
 */
export function present(sealed: Sealed, question: string): string {
  const ask = parseAsk(question);
  const held = sealed.seals[0];
  if (typeof ask !== 'object' || !held || !canAnswer(sealed, ask)) throw new Error('Cannot answer');
  const { kid, body, input, signature } = readToken(held.token);
  const under = sealed.amount < ask.limit;
  const gap = under ? ask.limit - 1 - sealed.amount : sealed.amount - ask.limit;
  const r = toBig(unb64(held.r, 32));
  const proof = prove(BigInt(gap), mod(under ? -r : r), context(question, input, under));
  const name = utf8(kid);
  return ANSWER + encode45(concat(
    [1, under ? 1 : 0], unb64(ask.nonce, 16), [name.length], name, toBytes(BigInt(body.length), 2), body, signature, proof,
  ));
}

/**
 * The checker's part, with nothing but its own question, the answer it scanned and Login with America's public keys. It
 * contacts nobody. It learns under or not, the year, the return status and the seal's dates.
 */
export function check(answer: string, question: string, trust: Trust, now = seconds()): Answer | Refusal {
  try {
    const ask = parseAsk(question);
    if (typeof ask !== 'object' || !answer.startsWith(ANSWER) || answer.length > 2400) return 'invalid';
    const bytes = decode45(answer.slice(ANSWER.length));
    let at = 0;
    const take = (count: number) => {
      if (at + count > bytes.length) throw new Error('Too short');
      return bytes.subarray(at, (at += count));
    };
    const [version, flags] = take(2);
    if (version !== 1 || flags > 1) return 'invalid';
    const under = flags === 1;
    if (b64(take(16)) !== ask.nonce) return 'mismatch';
    const kid = strict.decode(take(take(1)[0]));
    const body = take(Number(toBig(take(2))));
    const signature = take(64);
    const proof = take(PROOF_BYTES);
    if (at !== bytes.length || !validKid(kid)) return 'invalid';
    const claims = readClaims(body);
    const input = header(kid) + '.' + b64(body);
    if (!signedBy(trust, kid, input, signature) || claims.iss !== trust.issuer) return 'untrusted';
    if (claims.fact !== ask.fact || claims.year !== ask.year) return 'mismatch';
    if (claims.iat > now) return 'invalid';
    if (claims.exp <= now) return 'expired';
    const C = readPoint(unb64(claims.seal, 33));
    const { G } = bases();
    const gap = under ? msm([G, C], [BigInt(ask.limit - 1), -1n]) : msm([C, G], [1n, BigInt(-ask.limit)]);
    if (!verify(gap, proof, context(question, input, under))) return 'invalid';
    return { under, verifier: ask.verifier, purpose: ask.purpose, fact: ask.fact, limit: ask.limit, year: claims.year, status: claims.status, iat: claims.iat, exp: claims.exp };
  } catch {
    return 'invalid';
  }
}
