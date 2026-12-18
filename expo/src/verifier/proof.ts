import { p256 } from '@noble/curves/nist.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { randomBytes } from '@noble/hashes/utils.js';

import type { PersonaId } from '../data';
import { b64u, utf8 } from '../online/b64';
import { jweDecrypt, jweEncrypt } from '../online/jwe';
import { newKeyPair } from '../online/keys';
import keys from './issuers.json';
import { ages, bits, grant, incomes, kinds, matches, signingInput, type Answer, type Attestation, type Attribute, type Kind, type Question, type Records, type Request } from './questions';
import { checkBit, checkRange, commit, decode, proveBit, proveRange } from './range';

export const lifetime = 5 * 60 * 1000;
const options = [{ kind: 'veteran' }, ...ages, ...incomes];

function shape(data: unknown, ...fields: string[]) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  const keys = Object.keys(data);
  return keys.length === fields.length && keys.every((key, i) => key === fields[i]);
}

export function current(request: Request, now = Date.now()) {
  try {
    if (!shape(request, 'asker', 'purpose', 'nonce', 'issued', 'key', 'questions') ||
        !['casey', 'jordan', 'ana'].includes(request.asker) ||
        !(request.purpose === null || (request.asker === 'casey' && request.purpose === grant)) ||
        !Number.isSafeInteger(request.issued) || now < request.issued || now - request.issued >= lifetime) return false;
    decode(request.nonce, 32);
    if (!p256.utils.isValidPublicKey(decode(request.key, 65))) return false;
    const qs = request.questions;
    return Array.isArray(qs) && qs.length > 0 && qs.length <= kinds.length && qs.every((q, i) =>
      options.some((option) => JSON.stringify(option) === JSON.stringify(q)) &&
      (!i || kinds.indexOf(qs[i - 1].kind) < kinds.indexOf(q.kind)));
  } catch {
    return false;
  }
}

function signed(kind: Kind, batch: string, { issuer, commitment, signature }: Attestation) {
  const allowed = kind === 'veteran' ? issuer === 'va' : kind === 'age' ? issuer === 'utah' || issuer === 'passport' : issuer === 'irs';
  return allowed && p256.verify(decode(signature, 64), signingInput(kind, issuer, batch, commitment), decode(keys[issuer], 33));
}

export function checkedRecords(records: Records) {
  decode(records.batch, 32);
  for (const kind of kinds) {
    const a = records.attributes[kind];
    if (!Number.isSafeInteger(a.value) || a.value < 0 || a.value >= 2 ** bits[kind] ||
        !signed(kind, records.batch, a) || commit(a.value, a.blind).commitment !== a.commitment) {
      throw new Error('Invalid sample record');
    }
  }
  return records;
}

type Statement = Attestation & { answer: 'Y' | 'N' };
type Response = { batch: string; statements: (Statement | null)[]; proofs: (string | null)[] };

const context = (request: Request, batch: string, statements: Response['statements'], index: number) =>
  sha256(utf8(JSON.stringify(['Login sample / answers / v1', request, batch, statements, index])));

function statement(q: Question, { issuer, commitment, signature, value }: Attribute): Statement {
  return { issuer, commitment, signature, answer: matches(q, value) ? 'Y' : 'N' };
}

const below = (q: Question, yes: boolean) => q.kind === 'age' && !q.under ? !yes : yes;

export function answer(request: Request, records: Records, selected: boolean[]): Response {
  if (!current(request) || selected.length !== request.questions.length || !selected.some(Boolean)) throw new Error('No answer');
  const { batch, attributes } = records;
  const statements = request.questions.map((q, i) => selected[i] ? statement(q, attributes[q.kind]) : null);
  const proofs = request.questions.map((q, i) => {
    const claim = statements[i];
    if (!claim) return null;
    const { value, blind } = attributes[q.kind];
    const ctx = context(request, batch, statements, i);
    const yes = claim.answer === 'Y';
    if (q.kind === 'veteran') return proveBit(ctx, claim.commitment, yes, blind);
    const under = below(q, yes);
    return proveRange(ctx, bits[q.kind], under ? q.limit - 1 - value : value - q.limit, blind, under);
  });
  return { batch, statements, proofs };
}

export function verify(request: Request, response: unknown): Answer[] | null {
  try {
    if (!current(request) || !shape(response, 'batch', 'statements', 'proofs')) return null;
    const { batch, statements, proofs } = response as Response;
    decode(batch, 32);
    if (!Array.isArray(statements) || !Array.isArray(proofs) || !statements.some(Boolean) ||
        statements.length !== request.questions.length || proofs.length !== statements.length) return null;
    const results: Answer[] = [];
    for (const [i, question] of request.questions.entries()) {
      const claim = statements[i];
      const proof = proofs[i];
      if (claim === null && proof === null) {
        results.push({ question, result: null });
        continue;
      }
      if (!claim || !shape(claim, 'issuer', 'commitment', 'signature', 'answer') || (claim.answer !== 'Y' && claim.answer !== 'N') ||
          typeof proof !== 'string' || !signed(question.kind, batch, claim)) return null;
      const ctx = context(request, batch, statements, i);
      const yes = claim.answer === 'Y';
      const valid = question.kind === 'veteran'
        ? checkBit(ctx, claim.commitment, yes, proof)
        : checkRange(ctx, bits[question.kind], claim.commitment, question.limit, below(question, yes), proof);
      if (!valid) return null;
      results.push({ question, result: yes, issuer: claim.issuer });
    }
    return results;
  } catch {
    return null;
  }
}

export function seal(request: Request, response: Response | 'declined') {
  return jweEncrypt(decode(request.key, 65), { nonce: request.nonce, response });
}

export function ask(asker: PersonaId, questions: Question[], purpose: Request['purpose'] = null) {
  const key = newKeyPair(randomBytes);
  const request: Request = { asker, purpose, nonce: b64u(randomBytes(32)), issued: Date.now(), key: b64u(key.publicKey), questions };
  if (!current(request)) throw new Error('Invalid request');
  let used = false;
  return {
    request,
    open(envelope: string): Answer[] | 'declined' | null {
      if (used || !current(request) || typeof envelope !== 'string' || envelope.length > 16000) return null;
      used = true;
      try {
        const { payload } = jweDecrypt(key, envelope);
        if (!shape(payload, 'nonce', 'response')) return null;
        const { nonce, response } = payload as { nonce: string; response: unknown };
        if (nonce !== request.nonce) return null;
        return response === 'declined' ? response : verify(request, response);
      } catch {
        return null;
      }
    },
  };
}
