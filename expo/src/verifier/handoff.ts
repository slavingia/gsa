import { equalBytes } from '@noble/curves/utils.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { concatBytes, randomBytes } from '@noble/hashes/utils.js';

import { b64u, fromUtf8, unb64u, utf8 } from '../online/b64';
import { Reader, read32, uint32 } from './bytes';
import { attributeBits, attributeKey, factByCode, pickerOrder, type AgencyId, type Fact } from './facts';
import keys from './issuers.json';
import { commit, decode, F } from './pedersen';
import { signed } from './proof';
import type { Attribute, Records } from './questions';
import { sign, verifyOne } from './signature';

export const RETURNS = ['https://slavingia.github.io/gsa/prototype/'];
const domain = utf8('Login sample / agency return / v1');

export type Ask = { agency: AgencyId; nonce: Uint8Array; subject: string; facts: number[]; back: string };
export type Status = 'facts' | 'declined' | 'none' | 'refused';
const STATUS: Status[] = ['facts', 'declined', 'none', 'refused'];

export function newAsk(agency: AgencyId, subject: string, facts: Fact[], back = RETURNS[0]): Ask {
  const seen = new Set<string>();
  const codes = facts.filter((f) => f.agency === agency && !seen.has(attributeKey(f)) && seen.add(attributeKey(f))).map((f) => f.code);
  return { agency, nonce: randomBytes(16), subject, facts: codes, back };
}

export function askBytes({ agency, nonce, subject, facts, back }: Ask) {
  const address = utf8(back);
  if (!facts.length || facts.length > 12 || address.length > 200 || nonce.length !== 16) throw new Error('Cannot ask');
  return concatBytes(Uint8Array.of(1, pickerOrder.indexOf(agency)), nonce, decode(subject, 8), Uint8Array.of(facts.length, ...facts), Uint8Array.of(address.length), address);
}

export function readAsk(bytes: Uint8Array): Ask | null {
  try {
    const r = new Reader(bytes);
    if (r.byte() !== 1) return null;
    const agency = pickerOrder[r.byte()];
    const nonce = r.take(16).slice();
    const subject = b64u(r.take(8));
    const facts = [...r.take(r.byte())];
    const back = fromUtf8(r.take(r.byte()));
    r.end();
    const known = facts.map(factByCode);
    if (!agency || !facts.length || known.some((f) => !f || f.agency !== agency) || new Set(known.map((f) => attributeKey(f!))).size !== facts.length) return null;
    return { agency, nonce, subject, facts, back };
  } catch {
    return null;
  }
}

export const askLink = (app: string, ask: Ask) => `${app}?ask=${b64u(askBytes(ask))}`;
export const backLink = (ask: Ask, reply: Uint8Array) => `${ask.back}#back=${b64u(reply)}`;

export function readBack(hash: string) {
  const match = /^#?back=([A-Za-z0-9_-]{20,2400})$/.exec(hash);
  if (!match) return null;
  try {
    const bytes = unb64u(match[1]);
    return b64u(bytes) === match[1] ? bytes : null;
  } catch {
    return null;
  }
}

const bound = (ask: Ask, body: Uint8Array) => concatBytes(domain, sha256(askBytes(ask)), body);

export function answer(ask: Ask, records: Records | null, secret: string, status: Status = 'facts') {
  const head = (s: Status) => concatBytes(Uint8Array.of(1, pickerOrder.indexOf(ask.agency), STATUS.indexOf(s)), ask.nonce);
  if (status === 'declined') return head('declined');
  const finish = (body: Uint8Array) => concatBytes(body, sign(bound(ask, body), F.fromBytes(decode(secret, 32))));
  if (!RETURNS.includes(ask.back) || status === 'refused') return finish(head('refused'));
  const found = records && records.subject === ask.subject
    ? ask.facts.map((code) => ({ code, attribute: records.attributes[attributeKey(factByCode(code)!)] })) : [];
  if (!found.length || found.some((item) => !item.attribute)) return finish(head('none'));
  return finish(concatBytes(head('facts'), Uint8Array.of(found.length), ...found.map(({ code, attribute }) => concatBytes(
    Uint8Array.of(code), uint32(attribute.value), decode(attribute.blind, 32), decode(attribute.commitment, 32), decode(attribute.signature, 64),
  ))));
}

export type Back =
  | { ok: true; status: 'facts'; agency: AgencyId; attributes: Record<string, Attribute> }
  | { ok: true; status: 'declined' | 'none' | 'refused'; agency: AgencyId }
  | { ok: false };

export function readReturn(bytes: Uint8Array, ask: Ask): Back {
  try {
    if (bytes.length > 1800) return { ok: false };
    const r = new Reader(bytes);
    if (r.byte() !== 1 || pickerOrder[r.byte()] !== ask.agency) return { ok: false };
    const status = STATUS[r.byte()];
    if (!status || !equalBytes(r.take(16), ask.nonce)) return { ok: false };
    if (status === 'declined') {
      r.end();
      return { ok: true, status, agency: ask.agency };
    }
    const attributes: Record<string, Attribute> = {};
    if (status === 'facts') {
      const count = r.byte();
      if (count !== ask.facts.length) return { ok: false };
      for (const code of ask.facts) {
        const f = factByCode(code)!;
        if (r.byte() !== code) return { ok: false };
        const value = read32(r);
        const attribute = { value, blind: b64u(r.take(32)), commitment: b64u(r.take(32)), signature: b64u(r.take(64)) };
        if (value >= 2 ** attributeBits(f) || commit(value, attribute.blind).commitment !== attribute.commitment || !signed(f, ask.subject, attribute)) return { ok: false };
        attributes[attributeKey(f)] = attribute;
      }
    }
    const body = r.prefix().slice();
    const signature = r.take(64);
    r.end();
    if (!verifyOne(signature, bound(ask, body), decode(keys[ask.agency], 32))) return { ok: false };
    return status === 'facts' ? { ok: true, status, agency: ask.agency, attributes } : { ok: true, status, agency: ask.agency };
  } catch {
    return { ok: false };
  }
}
