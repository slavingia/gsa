import { p256 } from '@noble/curves/nist.js';
import { sha256, sha512 } from '@noble/hashes/sha2.js';
import { concatBytes, randomBytes } from '@noble/hashes/utils.js';

import type { PersonaId } from '../data';
import { b64u, utf8 } from '../online/b64';
import { hpkeOpen, hpkeSeal } from '../online/hpke';
import { newKeyPair } from '../online/keys';
import { ATTESTED, base, KEY, paired, P1, Q, readSignature, sign as bbsSign, SIGNATURE, TAG, UNTIL, VALUE, verify as bbsVerify, domain as bbsDomain, type Pair } from './bbs';
import { Reader } from './bytes';
import { attributeBits, dayOf, fact, freshness, type Fact } from './facts';
import keys from './issuers.json';
import { decode, F, G, H, Point, POINT, random, readElement, SCALAR, scalarFrom, times, type Element } from './pedersen';
import { factHeader, held, matches, type Answer, type Attribute, type Question, type Records, type Request } from './questions';
import { checkRange, proveRange, type Opening, type Range } from './range';
import { current, requestBytes, sign } from './request';

const issuerKey = (f: Fact) => decode(keys[f.agency].bbs, KEY);
const tagOf = (subject: string) => scalarFrom(decode(subject, 8)) + 1n;
const DATE_BITS = 8;
const UNTIL_BITS = 16;

function messages(f: Fact, tag: bigint, { value, attested, until }: Omit<Attribute, 'signature'>) {
  const dated = !!freshness(f).until;
  const numbers = [value, attested, ...(dated ? [until] : [])];
  if (dated !== (until !== undefined) || !numbers.every((n) => Number.isSafeInteger(n) && n! >= 0) || value >= 2 ** attributeBits(f) || attested >= 2 ** 16 || (until ?? 0) >= 2 ** 16) {
    throw new Error('Invalid fact');
  }
  return [tag, ...numbers.map((n) => BigInt(n!))];
}

export function issue(f: Fact, subject: string, dated: Omit<Attribute, 'signature'>, secret: bigint): Attribute {
  return { ...dated, signature: b64u(bbsSign(secret, factHeader(f), messages(f, tagOf(subject), dated))) };
}

export function signed(f: Fact, subject: string, attribute: Attribute) {
  try {
    return bbsVerify(issuerKey(f), factHeader(f), messages(f, tagOf(subject), attribute), decode(attribute.signature, SIGNATURE));
  } catch {
    return false;
  }
}

export function validOn(f: Fact, { attested, until }: Pick<Attribute, 'attested' | 'until'>, today: number) {
  const { window, until: dated } = freshness(f);
  if (window !== undefined && (attested < today - window || attested - (today - window) >= 2 ** DATE_BITS)) return false;
  return !dated || (until! >= today && until! - today < 2 ** UNTIL_BITS);
}

export function rangeFor(q: Question, commitment: Element, yes: boolean): Range {
  const f = fact(q.fact);
  if (f.shape !== 'threshold' || q.limit === undefined) throw new Error('Not a threshold');
  return { commitment, bits: f.bits, limit: q.limit, below: q.under ? yes : !yes };
}

export type Claim = Attribute & { question: Question; yes: boolean };
export type Seen = { question: Question; yes: boolean; value?: number };

export const credential = ({ question, value }: Claim) => (fact(question.fact).shape === 'value' ? Uint8Array.of(value) : new Uint8Array());

export function readCredential(reader: Reader, question: Question, yes: boolean): Seen {
  return fact(question.fact).shape === 'value' ? { question, yes, value: reader.byte() } : { question, yes };
}

const shownValue = (f: Fact, { yes, value }: Seen) => (f.shape === 'status' ? Number(yes) : value!);
const pedersen = (value: bigint, blind: bigint) => times(H, value).add(times(G, blind));
const stamp = (today: number) => Uint8Array.of(today >> 8, today & 255);

function challenge(context: Uint8Array, today: number, points: Element[], announcements: Element[]) {
  return scalarFrom(sha512(concatBytes(utf8('Login sample / presentation / v1'), context, stamp(today),
    Uint8Array.of(points.length, announcements.length), ...points.map((p) => p.toBytes()), ...announcements.map((p) => p.toBytes()))));
}

function fixed(f: Fact, shown: bigint | null) {
  const point = P1.add(times(Q, bbsDomain(issuerKey(f), factHeader(f))));
  return shown === null ? point : point.add(times(VALUE, shown));
}

export function prove(context: Uint8Array, today: number, subject: string, claims: Claim[]) {
  const tag = tagOf(subject);
  const kTag = random();
  const points: Element[] = [];
  const announcements: Element[] = [];
  const secrets: bigint[] = [];
  const nonces: bigint[] = [];
  const ranges: Opening[] = [];
  const hide = (secret: bigint) => {
    const k = random();
    secrets.push(secret);
    nonces.push(k);
    return k;
  };
  for (const claim of claims) {
    const f = fact(claim.question.fact);
    const { window, until } = freshness(f);
    if (!validOn(f, claim, today)) throw new Error('Not valid today');
    const { A, e } = readSignature(decode(claim.signature, SIGNATURE));
    const B = base(issuerKey(f), factHeader(f), messages(f, tag, claim));
    const r1 = random();
    const Abar = times(A, r1);
    const Bbar = times(B, r1).subtract(times(Abar, e));
    const r3 = F.inv(r1);
    let T = times(Bbar, hide(r3)).add(times(Abar, hide(F.mul(e, r3)))).subtract(times(TAG, kTag));
    points.push(Abar, Bbar);
    if (f.shape === 'threshold') {
      const blind = random();
      const V = pedersen(BigInt(claim.value), blind);
      const k = hide(BigInt(claim.value));
      T = T.subtract(times(VALUE, k));
      announcements.push(pedersen(k, hide(blind)));
      points.push(V);
      ranges.push({ ...rangeFor(claim.question, V, claim.yes), value: claim.value, blind });
    }
    if (window === undefined) T = T.subtract(times(ATTESTED, hide(BigInt(claim.attested))));
    else {
      const blind = random();
      const D = pedersen(BigInt(claim.attested), blind);
      T = T.add(times(G, hide(blind)));
      points.push(D);
      ranges.push({ commitment: D, limit: today - window, below: false, bits: DATE_BITS, value: claim.attested, blind });
    }
    if (until) {
      const blind = random();
      const U = pedersen(BigInt(claim.until!), blind);
      const k = hide(BigInt(claim.until!));
      T = T.subtract(times(UNTIL, k));
      announcements.push(pedersen(k, hide(blind)));
      points.push(U);
      ranges.push({ commitment: U, limit: today, below: false, bits: UNTIL_BITS, value: claim.until!, blind });
    }
    announcements.push(T);
  }
  const c = challenge(context, today, points, announcements);
  const answer = (k: bigint, secret: bigint) => F.toBytes(F.add(k, F.mul(c, secret)));
  const body = concatBytes(...points.map((p) => p.toBytes()), F.toBytes(c), answer(kTag, tag), ...secrets.map((secret, i) => answer(nonces[i], secret)));
  return ranges.length ? concatBytes(body, proveRange(sha256(concatBytes(context, F.toBytes(c))), ranges)) : body;
}

export function check(context: Uint8Array, today: number, seen: Seen[], reader: Reader) {
  const point = () => {
    const element = readElement(reader.take(POINT));
    if (element.equals(Point.ZERO)) throw new Error('Invalid point');
    return element;
  };
  const scalar = () => F.fromBytes(reader.take(SCALAR));
  const read = seen.map((item) => {
    const f = fact(item.question.fact);
    const { window, until } = freshness(f);
    return { item, f, window, Abar: point(), Bbar: point(), V: f.shape === 'threshold' ? point() : null, D: window === undefined ? null : point(), U: until ? point() : null };
  });
  const c = scalar();
  const zTag = scalar();
  const points: Element[] = [];
  const announcements: Element[] = [];
  const ranges: Range[] = [];
  const pairs: Pair[] = [];
  for (const { item, f, window, Abar, Bbar, V, D, U } of read) {
    let T = times(Bbar, scalar()).add(times(Abar, scalar())).subtract(times(TAG, zTag));
    let known = fixed(f, V ? null : BigInt(shownValue(f, item)));
    points.push(Abar, Bbar);
    if (V) {
      const z = scalar();
      T = T.subtract(times(VALUE, z));
      announcements.push(pedersen(z, scalar()).subtract(times(V, c)));
      points.push(V);
      ranges.push(rangeFor(item.question, V, item.yes));
    }
    if (D) {
      T = T.add(times(G, scalar()));
      known = known.add(D);
      points.push(D);
      ranges.push({ commitment: D, limit: today - window!, below: false, bits: DATE_BITS });
    } else T = T.subtract(times(ATTESTED, scalar()));
    if (U) {
      const z = scalar();
      T = T.subtract(times(UNTIL, z));
      announcements.push(pedersen(z, scalar()).subtract(times(U, c)));
      points.push(U);
      ranges.push({ commitment: U, limit: today, below: false, bits: UNTIL_BITS });
    }
    announcements.push(T.subtract(times(known, c)));
    const weight = scalarFrom(randomBytes(16)) + 1n;
    pairs.push({ g1: times(Abar, weight), key: issuerKey(f) }, { g1: times(Bbar, weight).negate(), key: null });
  }
  if (challenge(context, today, points, announcements) !== c || !paired(pairs)) return false;
  if (ranges.length) return checkRange(sha256(concatBytes(context, F.toBytes(c))), ranges, reader.rest());
  reader.end();
  return true;
}

const context = (request: Request, header: Uint8Array) =>
  sha256(concatBytes(utf8('Login sample / answers / v4'), requestBytes(request), header));

export function answer(request: Request, records: Records, selected: boolean[]) {
  if (!current(request) || selected.length !== request.questions.length || !selected.some(Boolean)) throw new Error('No answer');
  const today = dayOf(request.issued);
  const claims: Claim[] = [];
  let mask = 0;
  for (const [i, question] of request.questions.entries()) {
    if (!selected[i]) continue;
    const attribute = held(records, question);
    if (!attribute || !validOn(fact(question.fact), attribute, today)) throw new Error('No record');
    const yes = matches(question, attribute.value);
    mask |= (yes ? 1 : 2) << (2 * i);
    claims.push({ question, yes, ...attribute });
  }
  const header = concatBytes(Uint8Array.of(mask), ...claims.map(credential));
  return concatBytes(header, prove(context(request, header), today, records.subject, claims));
}

export function verify(request: Request, response: Uint8Array): Answer[] | null {
  try {
    if (!current(request)) return null;
    const reader = new Reader(response);
    const mask = reader.byte();
    const flags = request.questions.map((_, i) => (mask >> (2 * i)) & 3);
    if (mask >= 4 ** flags.length || flags.includes(3) || !flags.some(Boolean)) return null;
    const seen: Seen[] = [];
    const results: Answer[] = request.questions.map((question, i) => {
      if (!flags[i]) return { question, result: null };
      const item = readCredential(reader, question, flags[i] === 1);
      seen.push(item);
      return item.value === undefined ? { question, result: item.yes } : { question, result: item.yes, value: item.value };
    });
    if (seen.some((s) => s.value !== undefined && !s.yes)) return null;
    return check(context(request, reader.prefix()), dayOf(request.issued), seen, reader) ? results : null;
  } catch {
    return null;
  }
}

const suite = utf8('Login sample / QR reply / v1');
const compress = (key: Uint8Array) => p256.Point.fromBytes(key).toBytes(true);
const expand = (key: Uint8Array) => p256.Point.fromBytes(key).toBytes(false);

export function seal(request: Request, response: Uint8Array | 'declined') {
  if (!current(request) || (response !== 'declined' && !response.length)) throw new Error('Invalid reply');
  const plain = response === 'declined' ? new Uint8Array() : response;
  const { enc, cipherText } = hpkeSeal(expand(request.key), suite, requestBytes(request), plain, newKeyPair(randomBytes));
  return concatBytes(compress(enc), cipherText);
}

export function ask(asker: PersonaId, questions: Question[], purpose: Request['purpose'] = null) {
  const key = newKeyPair(randomBytes);
  const request = sign(asker, compress(key.publicKey), questions, purpose);
  let used = false;
  return {
    request,
    open(bytes: Uint8Array): Answer[] | 'declined' | null {
      if (used || !current(request) || bytes.length < 49 || bytes.length > 2400) return null;
      try {
        const response = hpkeOpen(key, expand(bytes.subarray(0, 33)), suite, requestBytes(request), bytes.subarray(33));
        const result = response.length ? verify(request, response) : 'declined';
        if (result) used = true;
        return result;
      } catch {
        return null;
      }
    },
  };
}
