import { p256 } from '@noble/curves/nist.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { concatBytes, randomBytes } from '@noble/hashes/utils.js';

import type { PersonaId } from '../data';
import { b64u, utf8 } from '../online/b64';
import { hpkeOpen, hpkeSeal } from '../online/hpke';
import { newKeyPair } from '../online/keys';
import { Reader } from './bytes';
import keys from './issuers.json';
import { checkBit, commit, decode, proveBit, setDigest } from './pedersen';
import { bits, kinds, matches, signingInput, type Answer, type Attestation, type Kind, type Question, type Records, type Request } from './questions';
import { checkRange, proveRange, type Opening, type Range } from './range';
import { current, requestBytes, sign } from './request';

const ageIssuers = ['utah', 'passport', 'ny'] as const;

function signed(kind: Kind, batch: string, { issuer, commitment, signature }: Attestation) {
  const allowed = kind === 'veteran' ? issuer === 'va' : kind === 'age' ? ageIssuers.some((source) => issuer === source) : issuer === 'irs';
  return allowed && p256.verify(decode(signature, 64), signingInput(kind, issuer, batch, commitment), decode(keys[issuer], 33));
}

export function checkedRecords(records: Records) {
  const { batch, attributes } = records;
  if (batch !== b64u(setDigest(kinds.map((k) => attributes[k].commitment)))) throw new Error('Mixed records');
  for (const kind of kinds) {
    const a = attributes[kind];
    if (!Number.isSafeInteger(a.value) || a.value < 0 || a.value >= 2 ** bits[kind] ||
        !signed(kind, batch, a) || commit(a.value, a.blind).commitment !== a.commitment) {
      throw new Error('Invalid sample record');
    }
  }
  return records;
}

const context = (request: Request, header: Uint8Array) =>
  sha256(concatBytes(utf8('Login sample / answers / v2'), requestBytes(request), header));

function range(q: Exclude<Question, { kind: 'veteran' }>, commitment: string, yes: boolean): Range {
  const below = q.kind === 'age' && !q.under ? !yes : yes;
  return { commitment, bits: bits[q.kind], limit: q.limit, below };
}

export function answer(request: Request, records: Records, selected: boolean[]) {
  if (!current(request) || selected.length !== request.questions.length || !selected.some(Boolean)) throw new Error('No answer');
  const credentials: Uint8Array[] = [];
  const ranges: Opening[] = [];
  let status: boolean | undefined;
  let mask = 0;
  for (const [i, q] of request.questions.entries()) {
    if (!selected[i]) continue;
    const { issuer, commitment, signature, value, blind } = records.attributes[q.kind];
    const yes = matches(q, value);
    mask |= (yes ? 1 : 2) << (2 * i);
    if (q.kind === 'age') mask |= ageIssuers.findIndex((source) => issuer === source) << 6;
    credentials.push(concatBytes(decode(commitment, 32), decode(signature, 64)));
    if (q.kind === 'veteran') status = yes;
    else ranges.push({ ...range(q, commitment, yes), value, blind });
  }
  const digest = credentials.length === kinds.length ? new Uint8Array() : decode(records.batch, 32);
  const header = concatBytes(Uint8Array.of(mask), digest, ...credentials);
  const ctx = context(request, header);
  const { veteran } = records.attributes;
  const bit = status === undefined ? new Uint8Array() : proveBit(ctx, veteran.commitment, status, veteran.blind);
  return concatBytes(header, bit, ranges.length ? proveRange(ctx, ranges) : new Uint8Array());
}

export function verify(request: Request, response: Uint8Array): Answer[] | null {
  try {
    if (!current(request)) return null;
    const reader = new Reader(response);
    const mask = reader.byte();
    const ageIssuer = ageIssuers[mask >> 6];
    const flags = request.questions.map((_, i) => (mask >> (2 * i)) & 3);
    if (!ageIssuer || (mask & 63) >= 4 ** flags.length || flags.includes(3) || !flags.some(Boolean)) return null;
    if (ageIssuer !== 'utah' && !request.questions.some((q, i) => q.kind === 'age' && flags[i])) return null;
    const digest = flags.filter(Boolean).length === kinds.length ? null : reader.take(32);
    const claims: Attestation[] = [];
    const results: Answer[] = [];
    const ranges: Range[] = [];
    for (const [i, question] of request.questions.entries()) {
      if (!flags[i]) {
        results.push({ question, result: null });
        continue;
      }
      const issuer = question.kind === 'veteran' ? 'va' : question.kind === 'income' ? 'irs' : ageIssuer;
      const commitment = b64u(reader.take(32));
      claims.push({ issuer, commitment, signature: b64u(reader.take(64)) });
      const result = flags[i] === 1;
      results.push({ question, result, issuer });
      if (question.kind !== 'veteran') ranges.push(range(question, commitment, result));
    }
    const batch = b64u(digest ?? setDigest(claims.map((c) => c.commitment)));
    const answered = results.filter((a) => a.result !== null);
    if (!claims.every((c, i) => signed(answered[i].question.kind, batch, c))) return null;
    const ctx = context(request, reader.prefix());
    const first = answered[0];
    if (first.question.kind === 'veteran' && !checkBit(ctx, claims[0].commitment, !!first.result, reader.take(64))) return null;
    if (ranges.length) {
      if (!checkRange(ctx, ranges, reader.rest())) return null;
    } else reader.end();
    return results;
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
