import { p256 } from '@noble/curves/nist.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { concatBytes, randomBytes } from '@noble/hashes/utils.js';

import type { PersonaId } from '../data';
import { b64u, utf8 } from '../online/b64';
import { hpkeOpen, hpkeSeal } from '../online/hpke';
import { newKeyPair } from '../online/keys';
import { Reader } from './bytes';
import { attributeBits, FACTS, fact, type Fact } from './facts';
import keys from './issuers.json';
import { checkOpenings, commit, decode, proveOpenings, type Shown } from './pedersen';
import { attributeInput, held, matches, type Answer, type Attestation, type Question, type Records, type Request } from './questions';
import { join, verifyJoined, verifyOne, type Signed } from './signature';
import { checkRange, proveRange, type Opening, type Range } from './range';
import { current, requestBytes, sign } from './request';

const issuerKey = (f: Fact) => decode(keys[f.agency], 32);

export function signed(f: Fact, subject: string, { commitment, signature }: Attestation) {
  return verifyOne(decode(signature, 64), attributeInput(f, subject, commitment), issuerKey(f));
}

const stamp = (subject: string, question: Question, commitment: string, nonce: Uint8Array): Signed => {
  const f = fact(question.fact);
  return { nonce, publicKey: issuerKey(f), message: attributeInput(f, subject, commitment) };
};

export function checkedRecords(records: Records) {
  const { subject, attributes } = records;
  decode(subject, 8);
  const known = new Map(FACTS.map((f) => [`${f.agency}.${f.attribute}`, f]));
  for (const [key, a] of Object.entries(attributes)) {
    const f = known.get(key);
    if (!f || !Number.isSafeInteger(a.value) || a.value < 0 || a.value >= 2 ** attributeBits(f) ||
        !signed(f, subject, a) || commit(a.value, a.blind).commitment !== a.commitment) {
      throw new Error('Invalid sample record');
    }
  }
  return records;
}

export function rangeFor(q: Question, commitment: string, yes: boolean): Range {
  const f = fact(q.fact);
  if (f.shape !== 'threshold' || q.limit === undefined) throw new Error('Not a threshold');
  return { commitment, bits: f.bits, limit: q.limit, below: q.under ? yes : !yes };
}

export type Claim = { question: Question; yes: boolean; value: number; blind: string; commitment: string; signature: string };

export function credential({ question, value, commitment, signature }: Claim) {
  const shown = fact(question.fact).shape === 'value' ? Uint8Array.of(value) : new Uint8Array();
  return concatBytes(decode(commitment, 32), decode(signature, 64).subarray(0, 32), shown);
}

export function prove(context: Uint8Array, subject: string, claims: Claim[]) {
  const joined = join(claims.map(({ question, commitment, signature }) => {
    const bytes = decode(signature, 64);
    return { ...stamp(subject, question, commitment, bytes.subarray(0, 32)), response: bytes.subarray(32) };
  }));
  const shown: (Shown & { blind: string })[] = [];
  const ranges: Opening[] = [];
  for (const { question, yes, value, blind, commitment } of claims) {
    const { shape } = fact(question.fact);
    if (shape === 'threshold') ranges.push({ ...rangeFor(question, commitment, yes), value, blind });
    else shown.push({ commitment, blind, value: shape === 'value' ? value : Number(yes) });
  }
  return concatBytes(joined, shown.length ? proveOpenings(context, shown) : new Uint8Array(), ranges.length ? proveRange(context, ranges) : new Uint8Array());
}

export type Seen = { question: Question; yes: boolean; commitment: string; nonce: Uint8Array; value?: number };

export function readCredential(reader: Reader, question: Question, yes: boolean): Seen {
  const commitment = b64u(reader.take(32));
  const nonce = reader.take(32);
  return fact(question.fact).shape === 'value' ? { question, yes, commitment, nonce, value: reader.byte() } : { question, yes, commitment, nonce };
}

export function check(context: Uint8Array, subject: string, seen: Seen[], reader: Reader) {
  const shown: Shown[] = [];
  const ranges: Range[] = [];
  if (!verifyJoined(seen.map((s) => stamp(subject, s.question, s.commitment, s.nonce)), reader.take(32))) return false;
  for (const item of seen) {
    const f = fact(item.question.fact);
    if (f.shape === 'threshold') ranges.push(rangeFor(item.question, item.commitment, item.yes));
    else shown.push({ commitment: item.commitment, value: f.shape === 'value' ? item.value! : Number(item.yes) });
  }
  if (shown.length && !checkOpenings(context, shown, reader.take(64))) return false;
  if (ranges.length) return checkRange(context, ranges, reader.rest());
  reader.end();
  return true;
}

const context = (request: Request, header: Uint8Array) =>
  sha256(concatBytes(utf8('Login sample / answers / v3'), requestBytes(request), header));

export function answer(request: Request, records: Records, selected: boolean[]) {
  if (!current(request) || selected.length !== request.questions.length || !selected.some(Boolean)) throw new Error('No answer');
  const claims: Claim[] = [];
  let mask = 0;
  for (const [i, question] of request.questions.entries()) {
    if (!selected[i]) continue;
    const attribute = held(records, question);
    if (!attribute) throw new Error('No record');
    const yes = matches(question, attribute.value);
    mask |= (yes ? 1 : 2) << (2 * i);
    claims.push({ question, yes, ...attribute });
  }
  const header = concatBytes(Uint8Array.of(mask), decode(records.subject, 8), ...claims.map(credential));
  return concatBytes(header, prove(context(request, header), records.subject, claims));
}

export function verify(request: Request, response: Uint8Array): Answer[] | null {
  try {
    if (!current(request)) return null;
    const reader = new Reader(response);
    const mask = reader.byte();
    const flags = request.questions.map((_, i) => (mask >> (2 * i)) & 3);
    if (mask >= 4 ** flags.length || flags.includes(3) || !flags.some(Boolean)) return null;
    const subject = b64u(reader.take(8));
    const seen: Seen[] = [];
    const results: Answer[] = request.questions.map((question, i) => {
      if (!flags[i]) return { question, result: null };
      const item = readCredential(reader, question, flags[i] === 1);
      seen.push(item);
      return item.value === undefined ? { question, result: item.yes } : { question, result: item.yes, value: item.value };
    });
    if (seen.some((s) => s.value !== undefined && !s.yes)) return null;
    return check(context(request, reader.prefix()), subject, seen, reader) ? results : null;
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
      if (used || !current(request) || bytes.length < 49 || bytes.length > 1200) return null;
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
