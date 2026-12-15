// The trust lists a reader checks an issuer against: AAMVA's Verified Issuer Certificate Authority List (VICAL, ISO
// 18013-5 Annex C), when someone has downloaded one and loaded it into a local build with `npm run vical`, and the
// prototype's own sample issuers.
import { unhex } from '../chip/bytes';
import { decode, embedded, Tagged } from './cbor';
import { readSign1, verifySign1 } from './cose';
import { stateTrust } from './iaca';
import { SAMPLE_ID_PASS_ISSUER, SAMPLE_ISSUERS } from './sample-keys';
import type { TrustAnchor, TrustList } from './types';
import { ecKey, jurisdiction, readCert } from './x509';

/** The sample issuers' IACA roots. They vouch only for the sample IDs the prototype makes. */
export const SAMPLE_TRUST: TrustList = {
  source: 'sample',
  anchors: [...Object.entries(SAMPLE_ISSUERS).map(([code, i]) => ({ certificate: unhex(i.root), name: i.name, country: 'US', state: `US-${code}` })), { certificate: unhex(SAMPLE_ID_PASS_ISSUER.root), name: SAMPLE_ID_PASS_ISSUER.name, country: 'US' }],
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

/**
 * The VICAL written by `npm run vical` into vical.local.ts, which git ignores. Metro's require.context finds it only
 * when it is there, so a build without it (the web build, and every build from the repository) has no AAMVA list.
 */
type MetroRequire = { context?: (dir: string, deep: boolean, match: RegExp) => { keys(): string[]; (key: string): unknown } };

function localVical(): string | undefined {
  try {
    // A plain require.context call, so Metro sees it when it bundles and resolves the files it names at build time.
    // Outside Metro (Node, the tests) there is no require.context, and the catch below leaves the list out.
    // @ts-expect-error: require.context is Metro's, and the Require type from @types/node does not declare it.
    const context: ReturnType<NonNullable<MetroRequire['context']>> = require.context('./', false, /vical\.local\.ts$/);
    const key = context.keys()[0];
    return key ? (context(key) as { VICAL_HEX?: string }).VICAL_HEX : undefined;
  } catch {
    return undefined;
  }
}

function loadVical(): TrustList | undefined {
  const local = localVical();
  if (!local) return undefined;
  try {
    const v = parseVical(unhex(local));
    return v.signatureOk ? v : undefined;
  } catch {
    return undefined;
  }
}

/** AAMVA's list, when one was loaded into this build with `npm run vical`. Otherwise undefined. */
export const VICAL: TrustList | undefined = loadVical();

function localIaca(): { state?: string; name: string; hex: string }[] | undefined {
  try {
    // @ts-expect-error: require.context is Metro's, and the Require type from @types/node does not declare it.
    const context: ReturnType<NonNullable<MetroRequire['context']>> = require.context('./', false, /iaca\.local\.ts$/);
    const key = context.keys()[0];
    return key ? (context(key) as { IACA_LOCAL?: { state?: string; name: string; hex: string }[] }).IACA_LOCAL : undefined;
  } catch {
    return undefined;
  }
}

export const STATE_TRUST: TrustList | undefined = stateTrust(localIaca());

export const TRUST_LISTS: TrustList[] = [VICAL, STATE_TRUST, SAMPLE_TRUST].filter((l): l is TrustList => !!l);
