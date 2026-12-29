import { p256 } from '@noble/curves/nist.js';
import { equalBytes } from '@noble/curves/utils.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { concatBytes, randomBytes } from '@noble/hashes/utils.js';

import { PERSONAS, type PersonaId } from '../data';
import { fromUtf8, utf8 } from '../online/b64';
import { Reader, read32, uint32 } from './bytes';
import { everyLine, fact, factByCode } from './facts';
import { CAP, fits, relief, PURPOSES, topicKey, type Question, type Request } from './questions';

export const lifetime = 5 * 60 * 1000;
const domain = utf8('Login sample / signed request / v2');
const sampleSecret = (id: PersonaId) => sha256(utf8('Public sample key for ' + id));
const sampleKeys = new Map(Object.values(PERSONAS).map(({ id }) => [id, p256.getPublicKey(sampleSecret(id))]));

function question(q: Question) {
  const f = fact(q.fact);
  if (f.shape !== 'threshold') {
    if (q.limit !== undefined || q.under !== undefined) throw new Error('Unknown question');
    return Uint8Array.of(f.code, 0);
  }
  const line = everyLine(f).findIndex((l) => l.limit === q.limit && l.under === !!q.under);
  if (line < 0) throw new Error('Unknown question');
  return Uint8Array.of(f.code, line + 1);
}

function readQuestion(reader: Reader): Question {
  const f = factByCode(reader.byte());
  const line = reader.byte();
  if (!f) throw new Error('Unknown question');
  if (f.shape !== 'threshold') {
    if (line) throw new Error('Unknown question');
    return { fact: f.id };
  }
  const found = everyLine(f)[line - 1];
  if (!found) throw new Error('Unknown question');
  return { fact: f.id, limit: found.limit, under: found.under };
}

function text(value: string) {
  const bytes = utf8(value);
  return concatBytes(Uint8Array.of(bytes.length), bytes);
}

function body({ asker, purpose, issued, expires, nonce, key, questions }: Omit<Request, 'signature'>) {
  if (!sampleKeys.has(asker) || !(purpose === null || (PURPOSES.includes(purpose) && (purpose !== relief || asker === 'casey'))) ||
      expires - issued !== lifetime || nonce.length !== 32 || key.length !== 33 || !p256.utils.isValidPublicKey(key) ||
      !questions.length || !fits(questions)) throw new Error('Invalid request');
  let previous = 0;
  const topics = new Set<string>();
  const items = questions.map((q) => {
    const { code } = fact(q.fact);
    if (code <= previous || topics.has(topicKey(q))) throw new Error('Unknown or repeated question');
    previous = code;
    topics.add(topicKey(q));
    return question(q);
  });
  return concatBytes(Uint8Array.of(2), text(PERSONAS[asker].name), text(purpose ?? ''),
    uint32(issued / 1000), uint32(expires / 1000), nonce, key, Uint8Array.of(items.length), ...items);
}

export function sign(asker: PersonaId, key: Uint8Array, questions: Question[], purpose: Request['purpose']): Request {
  const issued = Math.floor(Date.now() / 1000) * 1000;
  const request = { asker, purpose, nonce: randomBytes(32), issued, expires: issued + lifetime, key, questions };
  const signature = p256.sign(concatBytes(domain, body(request)), sampleSecret(asker));
  return { ...request, signature };
}

export function requestBytes(request: Request) {
  return concatBytes(body(request), request.signature);
}

export function current(request: Request, now = Date.now()) {
  try {
    const key = sampleKeys.get(request.asker);
    return !!key && now >= request.issued && now < request.expires &&
      p256.verify(request.signature, concatBytes(domain, body(request)), key);
  } catch {
    return false;
  }
}

export function readRequest(bytes: Uint8Array, now = Date.now()): Request | null {
  try {
    const r = new Reader(bytes);
    if (r.byte() !== 2) return null;
    const name = fromUtf8(r.take(r.byte()));
    const asker = Object.values(PERSONAS).find((p) => p.name === name)?.id;
    const purpose = fromUtf8(r.take(r.byte()));
    if (!asker || (purpose !== '' && !PURPOSES.includes(purpose))) return null;
    const issued = read32(r) * 1000, expires = read32(r) * 1000;
    const nonce = r.take(32), key = r.take(33);
    const count = r.byte();
    if (count < 1 || count > CAP) return null;
    const questions = Array.from({ length: count }, () => readQuestion(r));
    const request: Request = { asker, purpose: purpose || null, issued, expires, nonce, key, questions, signature: r.take(64) };
    r.end();
    return current(request, now) && equalBytes(requestBytes(request), bytes) ? request : null;
  } catch {
    return null;
  }
}
