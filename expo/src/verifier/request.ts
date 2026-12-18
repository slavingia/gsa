import { p256 } from '@noble/curves/nist.js';
import { equalBytes } from '@noble/curves/utils.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { concatBytes, randomBytes } from '@noble/hashes/utils.js';

import { PERSONAS, type PersonaId } from '../data';
import { fromUtf8, utf8 } from '../online/b64';
import { Reader, read32, uint32 } from './bytes';
import { ages, grant, incomes, type Question, type Request } from './questions';

export const lifetime = 5 * 60 * 1000;
const domain = utf8('Login sample / signed request / v1');
const sampleSecret = (id: PersonaId) => sha256(utf8('Public sample key for ' + id));
const sampleKeys = new Map(Object.values(PERSONAS).map(({ id }) => [id, p256.getPublicKey(sampleSecret(id))]));
const menu: Question[] = [{ kind: 'veteran' }, ...ages, ...incomes];

function question(q: Question) {
  if (q.kind === 'veteran') return Uint8Array.of(1);
  if (q.kind === 'age') return Uint8Array.of(q.under ? 2 : 3, q.limit);
  return concatBytes(Uint8Array.of(4), uint32(q.limit));
}

function readQuestion(reader: Reader): Question {
  const kind = reader.byte();
  if (kind === 1) return { kind: 'veteran' };
  if (kind === 2 || kind === 3) return { kind: 'age', under: kind === 2, limit: reader.byte() };
  if (kind === 4) return { kind: 'income', limit: read32(reader) };
  throw new Error('Unknown question');
}

function text(value: string) {
  const bytes = utf8(value);
  return concatBytes(Uint8Array.of(bytes.length), bytes);
}

function body({ asker, purpose, issued, expires, nonce, key, questions }: Omit<Request, 'signature'>) {
  if (!sampleKeys.has(asker) || !(purpose === null || (asker === 'casey' && purpose === grant)) ||
      expires - issued !== lifetime || nonce.length !== 32 || key.length !== 33 || !p256.utils.isValidPublicKey(key) ||
      !questions.length || questions.length > 3) throw new Error('Invalid request');
  let previous = 0;
  const items = questions.map((q) => {
    const item = menu.find((option) => JSON.stringify(q) === JSON.stringify(option));
    const topic = q.kind === 'veteran' ? 1 : q.kind === 'age' ? 2 : 3;
    if (!item || topic <= previous) throw new Error('Unknown or repeated question');
    previous = topic;
    return question(item);
  });
  return concatBytes(Uint8Array.of(1), text(PERSONAS[asker].name), text(purpose ?? ''),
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
    if (r.byte() !== 1) return null;
    const name = fromUtf8(r.take(r.byte()));
    const asker = Object.values(PERSONAS).find((p) => p.name === name)?.id;
    const purpose = fromUtf8(r.take(r.byte()));
    if (!asker || (purpose !== '' && purpose !== grant)) return null;
    const issued = read32(r) * 1000, expires = read32(r) * 1000;
    const nonce = r.take(32), key = r.take(33);
    const count = r.byte();
    if (count < 1 || count > 3) return null;
    const questions = Array.from({ length: count }, () => readQuestion(r));
    const request: Request = { asker, purpose: purpose || null, issued, expires, nonce, key, questions, signature: r.take(64) };
    r.end();
    return current(request, now) && equalBytes(requestBytes(request), bytes) ? request : null;
  } catch {
    return null;
  }
}
