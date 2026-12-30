// The prototype's own sample issuer and holder. It issues a mobile driver's license (ISO 18013-5) for a sample
// person in data.ts, signed by that state's sample issuer, and answers a reader's request the way a phone's wallet
// would: with only the elements asked for, and its own signature over the session. It runs in a browser and a
// simulator, where there is no real wallet, and in the tests. Never used for a real ID.
import { p256 } from '@noble/curves/nist.js';
import { sha256 } from '@noble/hashes/sha2.js';

import { ascii, unhex } from '../chip/bytes';
import { PERSONAS, type PersonaId } from '../data';
import { encode, Tagged } from './cbor';
import { coseKey, signSign1 } from './cose';
import { SAMPLE_DEVICE_KEYS, SAMPLE_ID_PASS_ISSUER, SAMPLE_ISSUERS } from './sample-keys';
import { AAMVA_NAMESPACE, ID_PASS_DOCTYPE, ID_PASS_NAMESPACE, MDL_DOCTYPE, MDL_NAMESPACE, PHOTO_ID_DOCTYPE, PHOTO_ID_NAMESPACE, type ItemsRequest, type SampleHolder } from './types';
import { deviceAuthenticationBytes } from './verify';

const fullDate = (iso: string) => new Tagged(1004, iso);
const tdate = (d: Date) => new Tagged(0, d.toISOString().replace(/\.\d{3}Z$/, 'Z'));
const usDate = (mdy: string) => {
  const [m, d, y] = mdy.split('/');
  return `${y}-${m}-${d}`;
};

/** Which state's sample issuer each sample person's license comes from, and what is printed on it. */
const LICENSES: Partial<Record<PersonaId, { state: 'OH' | 'TX' | 'CA'; family: string; given: string; address: string; city: string; zip?: string; veteran?: boolean; category?: string; number?: string; issued?: string; expires?: string }>> = {
  jordan: { state: 'OH', family: 'Rivera', given: 'Jordan', address: '12 Sample St', city: 'Columbus', veteran: true },
  // Casey's license still carries the name from before the change in data.ts (identity.oldName).
  casey: { state: 'TX', family: 'Whitfield', given: 'Casey', address: '56 Sample Rd', city: 'Killeen' },
  // Maya's says what the card in data.ts says, because the app verifies a person from this one.
  maya: { state: 'CA', family: 'Tran', given: 'Maya', address: '41 Larkmere Way', city: 'Fresno', zip: '93721', category: PERSONAS.maya.license.category, number: PERSONAS.maya.license.number, issued: '2025-03-01', expires: usDate(PERSONAS.maya.license.expires) },
};

/** The people who hold a sample license. Ana Lima has none: a request for hers gets no document back. */
export const SAMPLE_LICENSE_HOLDERS = Object.keys(LICENSES) as PersonaId[];

/** The elements on a sample person's license, by namespace. */
export function sampleElements(person: PersonaId): Record<string, Record<string, unknown>> | undefined {
  const l = LICENSES[person];
  if (!l) return undefined;
  const p = PERSONAS[person];
  const birth = usDate(p.born);
  const { issued = '2022-06-30', expires = '2030-06-30' } = l;
  return {
    [MDL_NAMESPACE]: {
      family_name: l.family,
      given_name: l.given,
      birth_date: fullDate(birth),
      issue_date: fullDate(issued),
      expiry_date: fullDate(expires),
      issuing_country: 'US',
      issuing_authority: SAMPLE_ISSUERS[l.state].name,
      issuing_jurisdiction: `US-${l.state}`,
      document_number: l.number ?? '000000000',
      driving_privileges: [new Map<string, unknown>([['vehicle_category_code', l.category ?? 'D'], ['issue_date', fullDate(issued)], ['expiry_date', fullDate(expires)]])],
      un_distinguishing_sign: 'USA',
      resident_address: l.address,
      resident_city: l.city,
      resident_state: l.state,
      ...(l.zip ? { resident_postal_code: l.zip } : {}),
      resident_country: 'US',
      age_birth_year: Number(birth.slice(0, 4)),
      age_over_18: true,
      age_over_21: true,
    },
    [AAMVA_NAMESPACE]: {
      DHS_compliance: 'F',
      family_name_truncation: 'N',
      given_name_truncation: 'N',
      ...(l.veteran ? { veteran: 1 } : {}),
    },
  };
}

const ID_PASSES: Partial<Record<PersonaId, { family: string; given: string }>> = {
  jordan: { family: 'Rivera', given: 'Jordan' },
};

export const SAMPLE_ID_PASS_HOLDERS = Object.keys(ID_PASSES) as PersonaId[];

export function sampleIdPassElements(person: PersonaId, docType: string): Record<string, Record<string, unknown>> | undefined {
  const pass = ID_PASSES[person];
  const ns = docType === PHOTO_ID_DOCTYPE ? PHOTO_ID_NAMESPACE : docType === ID_PASS_DOCTYPE ? ID_PASS_NAMESPACE : undefined;
  if (!pass || !ns) return undefined;
  return {
    [ns]: {
      family_name: pass.family,
      given_name: pass.given,
      birth_date: fullDate(usDate(PERSONAS[person].born)),
      issue_date: fullDate('2025-03-01'),
      expiry_date: fullDate('2030-03-01'),
      issuing_country: 'US',
      issuing_authority: SAMPLE_ID_PASS_ISSUER.name,
      document_number: '000000000',
      nationality: 'US',
      age_over_18: true,
      age_over_21: true,
    },
  };
}

/** One element as the issuer signs it: IssuerSignedItemBytes. The salt is fixed per element so issuing is repeatable. */
function item(person: string, ns: string, digestID: number, id: string, value: unknown) {
  const random = sha256(ascii(`sample salt/${person}/${ns}/${id}`)).slice(0, 16);
  return new Tagged(24, encode(new Map<string, unknown>([['digestID', digestID], ['random', random], ['elementIdentifier', id], ['elementValue', value]])));
}

/** Issues a sample person's license: every element, and the issuer's signed security object over all of them. */
export function issueSample(person: PersonaId, now = new Date(), docType: string = MDL_DOCTYPE) {
  const l = LICENSES[person];
  const elements = docType === MDL_DOCTYPE ? sampleElements(person) : sampleIdPassElements(person, docType);
  const issuer = docType === MDL_DOCTYPE ? (l ? SAMPLE_ISSUERS[l.state] : undefined) : SAMPLE_ID_PASS_ISSUER;
  if (!elements || !issuer) return undefined;
  const items: Record<string, Record<string, Tagged>> = {};
  const digests = new Map<string, Map<number, Uint8Array>>();
  for (const [ns, values] of Object.entries(elements)) {
    items[ns] = {};
    const d = new Map<number, Uint8Array>();
    Object.entries(values).forEach(([id, value], i) => {
      const t = item(person, ns, i, id, value);
      items[ns][id] = t;
      d.set(i, sha256(encode(t)));
    });
    digests.set(ns, d);
  }
  const devicePoint = p256.getPublicKey(unhex(SAMPLE_DEVICE_KEYS[person]), false);
  const signed = new Date(Math.floor(now.getTime() / 1000) * 1000 - 60_000);
  const mso = new Map<string, unknown>([
    ['version', '1.0'],
    ['digestAlgorithm', 'SHA-256'],
    ['valueDigests', digests],
    ['deviceKeyInfo', new Map([['deviceKey', coseKey(devicePoint)]])],
    ['docType', docType],
    ['validityInfo', new Map([['signed', tdate(signed)], ['validFrom', tdate(signed)], ['validUntil', tdate(new Date(signed.getTime() + 365 * 86_400_000))]])],
  ]);
  const payload = encode(new Tagged(24, encode(mso)));
  const issuerAuth = signSign1(unhex(issuer.signerKey), payload, new Map([[33, unhex(issuer.signer)]]));
  return { items, issuerAuth };
}

/** A SessionTranscript for tests and the sample path: [DeviceEngagementBytes, EReaderKeyBytes, Handover] with no keys. */
export const sampleTranscript = (handover: unknown = 'sample session') => encode([null, null, handover]);

/** Answers a request as a sample person's phone would. Asking for someone with no license gets an empty response. */
export const sampleHolder: SampleHolder = async ({ request, sessionTranscript, person = 'jordan' }) => respond(request, sessionTranscript, person as PersonaId);

export function respond(request: ItemsRequest, sessionTranscript: Uint8Array, person: PersonaId, now = new Date()): Uint8Array {
  const issued = issueSample(person, now, request.docType);
  if (!issued) return encode(new Map<string, unknown>([['version', '1.0'], ['documentErrors', [new Map([[request.docType, 0]])]], ['status', 0]]));
  const nameSpaces = new Map<string, Tagged[]>();
  for (const [ns, wanted] of Object.entries(request.nameSpaces)) {
    const chosen = Object.keys(wanted)
      .map((id) => issued.items[ns]?.[id])
      .filter((t): t is Tagged => !!t);
    if (chosen.length) nameSpaces.set(ns, chosen);
  }
  const deviceNameSpaces = encode(new Tagged(24, encode(new Map())));
  const payload = deviceAuthenticationBytes(sessionTranscript, request.docType, deviceNameSpaces);
  const deviceSignature = signSign1(unhex(SAMPLE_DEVICE_KEYS[person]), payload, new Map(), true);
  const document = new Map<string, unknown>([
    ['docType', request.docType],
    ['issuerSigned', new Map<string, unknown>([['nameSpaces', nameSpaces], ['issuerAuth', issued.issuerAuth]])],
    ['deviceSigned', new Map<string, unknown>([['nameSpaces', new Tagged(24, encode(new Map()))], ['deviceAuth', new Map([['deviceSignature', deviceSignature]])]])],
  ]);
  return encode(new Map<string, unknown>([['version', '1.0'], ['documents', [document]], ['status', 0]]));
}
