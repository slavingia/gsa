import { equalBytes } from '@noble/curves/utils.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { concatBytes, randomBytes } from '@noble/hashes/utils.js';

import { b64u, fromUtf8, unb64u, utf8 } from '../online/b64';
import { Reader, read32, uint32 } from './bytes';
import { attributeKey, factByCode, freshness, pickerOrder, type AgencyId, type Fact } from './facts';
import keys from './issuers.json';
import { SIGNATURE } from './bbs';
import { decode } from './pedersen';
import { signed } from './proof';
import type { Attribute, Records } from './questions';
import { sign, SIGNED, verifyOne } from './signature';

export const RETURNS = ['https://slavingia.github.io/gsa/prototype/'];
const domain = utf8('Login sample / agency return / v2');
const two = (n: number) => Uint8Array.of(n >> 8, n & 255);
const read16 = (r: Reader) => r.byte() * 256 + r.byte();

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

export function answer(ask: Ask, records: Records | null, secret: bigint, status: Status = 'facts') {
  const head = (s: Status) => concatBytes(Uint8Array.of(RETURN_VERSION, pickerOrder.indexOf(ask.agency), STATUS.indexOf(s)), ask.nonce);
  if (status === 'declined') return head('declined');
  const finish = (body: Uint8Array) => concatBytes(body, sign(bound(ask, body), secret));
  if (!RETURNS.includes(ask.back) || status === 'refused') return finish(head('refused'));
  const found = records && records.subject === ask.subject
    ? ask.facts.map((code) => ({ code, attribute: records.attributes[attributeKey(factByCode(code)!)] })) : [];
  if (!found.length || found.some((item) => !item.attribute)) return finish(head('none'));
  return finish(concatBytes(head('facts'), Uint8Array.of(found.length), ...found.map(({ code, attribute }) => concatBytes(
    Uint8Array.of(code), uint32(attribute.value), two(attribute.attested), two(attribute.until ?? 0), decode(attribute.signature, SIGNATURE),
  ))));
}

export type Back =
  | { ok: true; status: 'facts'; agency: AgencyId; attributes: Record<string, Attribute> }
  | { ok: true; status: 'declined' | 'none' | 'refused'; agency: AgencyId }
  | { ok: false };

export const RETURN_VERSION = 2;

export function readReturn(bytes: Uint8Array, ask: Ask): Back {
  try {
    if (bytes.length > 1400) return { ok: false };
    const r = new Reader(bytes);
    if (r.byte() !== RETURN_VERSION || pickerOrder[r.byte()] !== ask.agency) return { ok: false };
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
        const attested = read16(r);
        const until = read16(r);
        const dated = !!freshness(f).until;
        const attribute: Attribute = { value, attested, ...(dated ? { until } : {}), signature: b64u(r.take(SIGNATURE)) };
        if ((!dated && until) || !signed(f, ask.subject, attribute)) return { ok: false };
        attributes[attributeKey(f)] = attribute;
      }
    }
    const body = r.prefix().slice();
    const signature = r.take(SIGNED);
    r.end();
    if (!verifyOne(signature, bound(ask, body), decode(keys[ask.agency].transport, 48))) return { ok: false };
    return status === 'facts' ? { ok: true, status, agency: ask.agency, attributes } : { ok: true, status, agency: ask.agency };
  } catch {
    return { ok: false };
  }
}
