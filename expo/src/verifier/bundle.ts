import { equalBytes } from '@noble/curves/utils.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { concatBytes, randomBytes } from '@noble/hashes/utils.js';

import { b64u, unb64u, utf8 } from '../online/b64';
import { Reader, read32, uint32 } from './bytes';
import { fact } from './facts';
import { decode } from './pedersen';
import { check, credential, prove, readCredential, type Claim, type Seen } from './proof';
import { OFFICES, programByCode, resolve, type Program } from './programs';
import { CAP, held, matches, type Answer, type Records } from './questions';

export const shown = 5 * 60 * 1000;
export const linked = 24 * 60 * 60 * 1000;
const domain = utf8('Login sample / prepared proof / v1');

export type Desk = { office: number; challenge: Uint8Array; issued: number };

export function deskCode(office: number, now = Date.now()): Desk {
  return { office, challenge: randomBytes(16), issued: Math.floor(now / 1000) * 1000 };
}

export function deskBytes({ office, challenge, issued }: Desk) {
  return concatBytes(Uint8Array.of(1, office), challenge, uint32(issued / 1000));
}

export function readDesk(bytes: Uint8Array, now = Date.now()): Desk | null {
  try {
    const r = new Reader(bytes);
    if (r.byte() !== 1) return null;
    const office = r.byte();
    const challenge = r.take(16).slice();
    const issued = read32(r) * 1000;
    r.end();
    return OFFICES[office] && office > 0 && now >= issued && now < issued + shown ? { office, challenge, issued } : null;
  } catch {
    return null;
  }
}

export type Make = { program: Program; route: number; office: number; link: boolean; desk?: Desk | null; now?: number };

export function prepare(records: Records, { program, route, office, link, desk, now = Date.now() }: Make) {
  const people = records.attributes['irs.household']?.value;
  const questions = resolve(program.routes[route], people);
  if (!questions || questions.length > CAP || !OFFICES[office] || (desk && link)) throw new Error('Cannot prepare');
  const claims: Claim[] = questions.map((question) => {
    const attribute = held(records, question);
    if (!attribute || !matches(question, attribute.value)) throw new Error('Not met');
    return { question, yes: true, ...attribute };
  });
  const minted = Math.floor(now / 1000);
  const header = concatBytes(
    Uint8Array.of(1, program.code, route, desk ? desk.office : office, link ? 1 : 0), uint32(minted), randomBytes(16),
    desk ? concatBytes(Uint8Array.of(1), desk.challenge) : Uint8Array.of(0),
    decode(records.subject, 8), ...claims.map(credential),
  );
  return concatBytes(header, prove(sha256(concatBytes(domain, header)), records.subject, claims));
}

export type Checked =
  | { ok: true; program: Program; route: number; office: number; link: boolean; minted: number; expires: number; fresh: boolean; answers: Answer[]; nonce: string }
  | { ok: false; why: 'expired' | 'replayed' | 'other-desk' | 'invalid' };

export function checkProof(bytes: Uint8Array, { now = Date.now(), desk, seen, office: here }: { now?: number; desk?: Desk | null; seen?: Set<string>; office?: number } = {}): Checked {
  try {
    if (bytes.length > 1200) return { ok: false, why: 'invalid' };
    const reader = new Reader(bytes);
    if (reader.byte() !== 1) return { ok: false, why: 'invalid' };
    const program = programByCode(reader.byte());
    const route = reader.byte();
    const office = reader.byte();
    const kind = reader.byte();
    const minted = read32(reader) * 1000;
    const nonce = b64u(reader.take(16));
    const bound = reader.byte();
    if (!program || !program.routes[route] || !OFFICES[office] || kind > 1 || bound > 1 || (bound && kind)) return { ok: false, why: 'invalid' };
    const challenge = bound ? reader.take(16) : null;
    const subject = b64u(reader.take(8));
    const first = program.routes[route].needs[0];
    const items: Seen[] = [];
    let people: number | undefined;
    if (fact(first.fact).shape === 'value') {
      const item = readCredential(reader, { fact: first.fact }, true);
      people = item.value;
      items.push(item);
    }
    const questions = resolve(program.routes[route], people);
    if (!questions || (people !== undefined && (people < 1 || people > 20))) return { ok: false, why: 'invalid' };
    for (const question of questions.slice(items.length)) items.push(readCredential(reader, question, true));
    if (!check(sha256(concatBytes(domain, reader.prefix())), subject, items, reader)) return { ok: false, why: 'invalid' };
    const expires = minted + (kind ? linked : shown);
    if (now < minted - 60000 || now >= expires) return { ok: false, why: 'expired' };
    if (challenge && !(desk && desk.office === office && equalBytes(desk.challenge, challenge))) return { ok: false, why: 'other-desk' };
    if (here !== undefined && office !== 0 && office !== here) return { ok: false, why: 'other-desk' };
    if (seen?.has(nonce)) return { ok: false, why: 'replayed' };
    seen?.add(nonce);
    const answers = items.map(({ question, value }) => value === undefined ? { question, result: true } : { question, result: true, value });
    return { ok: true, program, route, office, link: kind === 1, minted, expires, fresh: !!challenge, answers, nonce };
  } catch {
    return { ok: false, why: 'invalid' };
  }
}

export const linkFragment = (bytes: Uint8Array) => 'p=' + b64u(bytes);

export function readFragment(hash: string) {
  const match = /^#?p=([A-Za-z0-9_-]{40,1700})$/.exec(hash);
  if (!match) return null;
  try {
    const bytes = unb64u(match[1]);
    return b64u(bytes) === match[1] ? bytes : null;
  } catch {
    return null;
  }
}
