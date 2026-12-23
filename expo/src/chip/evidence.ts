import { activeAuthenticationKey, verifyActiveAuthentication } from './activeauth';
import { readLength, text, toBinary, type Bytes } from './bytes';
import { sha256 } from './crypto';
import { parseMrz } from './mrz';
import { expiry } from './proofing';
import type { ChipRead } from './reader';
import { parseSecurityInfos } from './secinfo';
import { parse } from './sig';
import { verifySod, type Anchor, type PassiveResult } from './sod';

export type Evidence = {
  nonce: string;
  sod: string;
  data_groups: Record<string, string>;
  device: { access: string; clone_checks: { method: string; ok: boolean }[] };
  active_authentication?: { signature: string };
};

const BOUND = 'login-passport-chip-active-authentication-v1:';

export const activeChallenge = (nonce: string): Bytes => sha256(Uint8Array.from(`${BOUND}${nonce}`, (c) => c.charCodeAt(0) & 0xff)).subarray(0, 8);

export type Verdict = {
  ok: boolean;
  reasons: string[];
  claims: { given_name: string; family_name: string; birthdate: string; document_expires: string; issuing_state: string } | null;
  passive: PassiveResult | null;
};

const SENT = [1, 14, 15];

const encode = (bytes: Bytes) => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''));
const decode = (value: string) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0));

export function evidenceFrom(read: Pick<ChipRead, 'raw' | 'access' | 'clone'>, nonce: string, portrait = false): Evidence {
  const groups: Record<string, string> = {};
  for (const number of portrait ? [...SENT, 2] : SENT) if (read.raw.files[number]) groups[String(number)] = encode(read.raw.files[number]);
  const signed = read.raw.activeSignature ? { active_authentication: { signature: encode(read.raw.activeSignature) } } : {};
  return { nonce, sod: encode(read.raw.sod), data_groups: groups, device: { access: read.access.method, clone_checks: read.clone.checks.map((c) => ({ method: c.method, ok: c.ok })) }, ...signed };
}

function zone(dg1: Bytes) {
  let at = readLength(dg1, 1).start;
  if (dg1[at] !== 0x5f || dg1[at + 1] !== 0x1f) throw new Error('The first data group holds no machine readable zone');
  const { length, start } = readLength(dg1, at + 2);
  at = start;
  return text(dg1.subarray(at, at + length));
}

const date = (yymmdd: string, now: Date, future: boolean) => {
  const year = Number(yymmdd.slice(0, 2));
  const century = future || year <= now.getUTCFullYear() % 100 ? 2000 : 1900;
  return `${century + year}-${yymmdd.slice(2, 4)}-${yymmdd.slice(4, 6)}`;
};

export function checkEvidence(evidence: Evidence, anchors: Anchor[], now = new Date(), options: { requireBound?: boolean } = {}): Verdict {
  const reasons: string[] = [];
  let passive: PassiveResult | null = null;
  let claims: Verdict['claims'] = null;
  try {
    const files: Record<number, Bytes> = {};
    for (const [number, value] of Object.entries(evidence.data_groups)) files[Number(number)] = decode(value);
    if (!files[1]) throw new Error('The first data group was not sent');
    const mrz = parseMrz(zone(files[1]));
    passive = verifySod(decode(evidence.sod), files, anchors, mrz.issuingState, { now });
    if (!passive.hashesOk || passive.hashes.find((h) => h.dataGroup === 1)?.ok !== true) reasons.push('A file does not match the security object');
    if (passive.signatureOk !== true) reasons.push('The document signer’s signature does not hold');
    if (!passive.chainOk) reasons.push('No trusted country certificate issued the document signer');
    if (!passive.ok && !reasons.length) reasons.push('The security object did not pass its checks');
    if (!mrz.checksOk) reasons.push('The check digits in the zone are wrong');
    if (!/^\d{6}$/.test(mrz.expiryDate) || expiry(mrz.expiryDate) < now) reasons.push('The document has expired');
    if (files[15] && evidence.active_authentication) {
      const infos = files[14] ? parseSecurityInfos(parse(toBinary(files[14].subarray(readLength(files[14], 1).start)))) : undefined;
      const held = verifyActiveAuthentication(activeAuthenticationKey(files[15]), decode(evidence.active_authentication.signature), activeChallenge(evidence.nonce), infos);
      if (!held.ok || passive.hashes.find((h) => h.dataGroup === 15)?.ok !== true) reasons.push('The chip’s signature over this request does not hold');
    } else if (files[15] && options.requireBound) reasons.push('The chip’s signature over this request was not sent');
    claims = { given_name: mrz.givenNames, family_name: mrz.surname, birthdate: date(mrz.birthDate, now, false), document_expires: date(mrz.expiryDate, now, true), issuing_state: mrz.issuingState };
  } catch (error) {
    reasons.push(error instanceof Error ? error.message : 'The evidence could not be read');
  }
  if (!evidence.device.clone_checks.length) reasons.push('The phone ran no check that the chip is not a copy');
  else if (!evidence.device.clone_checks.every((c) => c.ok)) reasons.push('A check that the chip is not a copy failed');
  return { ok: reasons.length === 0, reasons, claims: reasons.length === 0 ? claims : null, passive };
}
