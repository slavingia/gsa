// The trust lists a reader checks an issuer against: AAMVA's Verified Issuer Certificate Authority List (VICAL, ISO
// 18013-5 Annex C), when one has been fetched with `npm run vical`, and the prototype's own sample issuers.
import { unhex } from '../chip/bytes';
import { decode, embedded, Tagged } from './cbor';
import { readSign1, verifySign1 } from './cose';
import { SAMPLE_ISSUERS } from './sample-keys';
import type { TrustAnchor, TrustList } from './types';
import { VICAL_HEX } from './vical';
import { ecKey, jurisdiction, readCert } from './x509';

/** The sample issuers' IACA roots. They vouch only for the sample IDs the prototype makes. */
export const SAMPLE_TRUST: TrustList = {
  source: 'sample',
  anchors: Object.entries(SAMPLE_ISSUERS).map(([code, i]) => ({ certificate: unhex(i.root), name: i.name, country: 'US', state: `US-${code}` })),
};

export type ParsedVical = TrustList & { provider: string; signatureOk: boolean; signer?: Uint8Array };

const text = (v: unknown) => (typeof v === 'string' ? v : undefined);
const date = (v: unknown) => (v instanceof Tagged && typeof v.value === 'string' ? new Date(v.value).toISOString() : text(v));

/**
 * Reads a VICAL: a COSE_Sign1 whose payload lists each issuer's IACA root with its jurisdiction. Checks the signature
 * against the first certificate in the list's own x5chain (whether that signer is AAMVA's is up to the caller).
 */
export function parseVical(bytes: Uint8Array): ParsedVical {
  const sign1 = readSign1(decode(bytes));
  if (!sign1.payload) throw new Error('The VICAL has no payload');
  const inner = decode(sign1.payload);
  const vical = embedded(inner) ? decode(embedded(inner)!) : inner;
  if (!(vical instanceof Map)) throw new Error('The VICAL payload is not a map');
  const chain = sign1.unprotectedHeader.get(33) ?? sign1.protectedHeader.get(33);
  const signer = chain instanceof Uint8Array ? chain : Array.isArray(chain) && chain[0] instanceof Uint8Array ? (chain[0] as Uint8Array) : undefined;
  let signatureOk = false;
  if (signer)
    try {
      signatureOk = verifySign1(sign1, ecKey(readCert(signer)));
    } catch {
      signatureOk = false;
    }
  const anchors: TrustAnchor[] = [];
  const infos = vical.get('certificateInfos');
  for (const info of Array.isArray(infos) ? infos : []) {
    if (!(info instanceof Map) || !(info.get('certificate') instanceof Uint8Array)) continue;
    const certificate = info.get('certificate') as Uint8Array;
    let names: Record<string, string> = {};
    try {
      names = readCert(certificate).subjectNames;
    } catch {
      continue;
    }
    const country = text(info.get('issuingCountry')) ?? names.C;
    anchors.push({
      certificate,
      name: names.O ?? names.CN ?? text(info.get('issuingAuthority')) ?? 'Unnamed issuer',
      country,
      state: jurisdiction(country, text(info.get('stateOrProvinceName')) ?? names.ST),
    });
  }
  return {
    source: 'vical',
    anchors,
    provider: text(vical.get('vicalProvider')) ?? '',
    issued: date(vical.get('date')),
    version: text(vical.get('version')) ?? (typeof vical.get('vicalIssueID') === 'number' ? String(vical.get('vicalIssueID')) : undefined),
    signatureOk,
    signer,
  };
}

/** AAMVA's list, if one was fetched into this build with `npm run vical`. Otherwise undefined. */
export const VICAL: TrustList | undefined = VICAL_HEX ? parseVical(unhex(VICAL_HEX)) : undefined;

/** Every trust list this build has: AAMVA's when present, then the sample issuers. */
export const TRUST_LISTS: TrustList[] = VICAL ? [VICAL, SAMPLE_TRUST] : [SAMPLE_TRUST];
