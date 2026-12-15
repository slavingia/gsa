// Checks a mobile ID's DeviceResponse (ISO/IEC 18013-5, 8.3.2.1.2.2 and 9.1.2-9.1.3): the issuer's signature on the
// security object, each returned element against its digest, the document type and dates, the document signer's
// chain to a root on a trust list, and the phone's signature over this session.
import { sha256, sha384, sha512 } from '@noble/hashes/sha2.js';

import { same } from '../chip/bytes';
import { CborError, decode, embedded, encode, Raw, Tagged } from './cbor';
import { readCoseKey, readSign1, verifyDeviceMac, verifySign1, type PublicKey } from './cose';
import type { Check, Issuer, TrustList, Verified, VerifyDeviceResponse } from './types';
import { ecKey, jurisdiction, readCert, signedBy, type Cert } from './x509';

const DIGESTS: Partial<Record<string, (b: Uint8Array) => Uint8Array>> = { 'SHA-256': sha256, 'SHA-384': sha384, 'SHA-512': sha512 };

/** The check names, in the order they run, so a screen can list them before the answer comes back. */
export const CHECKS = {
  read: 'Reads as a mobile ID',
  issuerSignature: 'Signed by the issuer',
  digests: 'Each detail is the one the issuer signed',
  docType: 'The kind of ID matches what was signed',
  validity: 'In date',
  signerDates: 'The issuer’s certificate is in date',
  trust: 'Issuer is on the trust list',
  device: 'Shown from the phone it was issued to',
} as const;

const NO_ISSUER: Issuer = { name: '', trusted: false, trustSource: 'none' };

/** A tdate (tag 0) or epoch (tag 1) as an ISO string. */
function dateOf(v: unknown): string | undefined {
  if (v instanceof Tagged && v.tag === 0 && typeof v.value === 'string') return new Date(v.value).toISOString();
  if (v instanceof Tagged && v.tag === 1 && typeof v.value === 'number') return new Date(v.value * 1000).toISOString();
  return undefined;
}

/** An element value as a plain value: maps to objects, full-date and tdate to strings, bytes left as bytes. */
export function plain(v: unknown): unknown {
  if (v instanceof Tagged) {
    if (v.tag === 0 || v.tag === 1) return dateOf(v) ?? plain(v.value);
    if (v.tag === 24 && v.value instanceof Uint8Array) {
      try {
        return plain(decode(v.value));
      } catch {
        return v.value;
      }
    }
    return plain(v.value);
  }
  if (Array.isArray(v)) return v.map(plain);
  if (v instanceof Map) return Object.fromEntries([...v].map(([k, x]) => [String(k), plain(x)]));
  if (typeof v === 'bigint') return Number(v);
  return v;
}

const asMap = (v: unknown, what: string) => {
  if (!(v instanceof Map)) throw new Error(`${what} is missing`);
  return v;
};

const bytesOf = (v: unknown): Uint8Array[] => {
  if (v instanceof Uint8Array) return [v];
  if (Array.isArray(v) && v.every((x) => x instanceof Uint8Array)) return v as Uint8Array[];
  return [];
};

function issuerFrom(signer: Cert, trust: TrustList[]): { issuer: Issuer; detail?: string } {
  for (const list of trust)
    for (const anchor of list.anchors) {
      let root: Cert;
      try {
        root = readCert(anchor.certificate);
      } catch {
        continue;
      }
      if (signedBy(signer, root))
        return {
          issuer: { name: anchor.name, country: anchor.country ?? root.subjectNames.C, state: anchor.state ?? jurisdiction(root.subjectNames.C, root.subjectNames.ST), trusted: true, trustSource: list.source },
          detail: `${root.subjectNames.CN ?? anchor.name}${list.source === 'vical' ? ', on AAMVA’s list' : list.source === 'state' ? ', from the issuer’s own site' : ', the sample issuer'}`,
        };
    }
  const n = signer.subjectNames;
  return { issuer: { name: n.O || n.CN || 'Unknown issuer', country: n.C, state: jurisdiction(n.C, n.ST), trusted: false, trustSource: 'none' } };
}

/**
 * Builds DeviceAuthenticationBytes: tag 24 of ["DeviceAuthentication", SessionTranscript, DocType,
 * DeviceNameSpacesBytes], with the transcript and the namespaces spliced in as the bytes that were sent.
 */
export function deviceAuthenticationBytes(sessionTranscript: Uint8Array, docType: string, deviceNameSpacesBytes: Uint8Array): Uint8Array {
  return encode(new Tagged(24, encode(['DeviceAuthentication', new Raw(sessionTranscript), docType, new Raw(deviceNameSpacesBytes)])));
}

/** The SessionTranscript itself, whether it was given bare or as SessionTranscriptBytes (wrapped in tag 24). */
function bareTranscript(t: Uint8Array): Uint8Array {
  try {
    return embedded(decode(t)) ?? t;
  } catch {
    return t;
  }
}

/**
 * The options verifyDeviceResponse takes. Beyond the shared contract, an in-person reader can pass the private half of
 * its ephemeral key (EReaderKey, P-256, raw 32 bytes), so a phone that answers with a MAC instead of a signature can be checked.
 */
export type VerifyOptions = NonNullable<Parameters<VerifyDeviceResponse>[2]> & { readerKey?: Uint8Array };

export const verifyDeviceResponse = async (deviceResponse: Uint8Array, givenTranscript: Uint8Array, options: VerifyOptions = {}): Promise<Verified> => {
  const sessionTranscript = bareTranscript(givenTranscript);
  const now = options.now ?? new Date();
  const trust = options.trust ?? [];
  const checks: Check[] = [];
  const out: Verified = { ok: false, docType: '', issuer: NO_ISSUER, elements: {}, validity: { signed: '', validFrom: '', validUntil: '' }, checks };
  const fail = (name: string, detail: string) => {
    checks.push({ name, ok: false, detail });
    return out;
  };

  // 1. Read the response and its first document.
  let doc: Map<unknown, unknown>;
  let mso: Map<unknown, unknown>;
  let issuerAuth: ReturnType<typeof readSign1>;
  let signer: Cert;
  let issuerItems: Map<unknown, unknown>;
  try {
    const response = asMap(decode(deviceResponse), 'The response');
    const docs = response.get('documents');
    if (!Array.isArray(docs) || !docs.length) {
      const status = response.get('status');
      return fail(CHECKS.read, `The response holds no ID${typeof status === 'number' && status ? ` (status ${status})` : ''}`);
    }
    doc = asMap(docs[0], 'The document');
    const issuerSigned = asMap(doc.get('issuerSigned'), 'The issuer’s part');
    const ns = issuerSigned.get('nameSpaces');
    issuerItems = ns instanceof Map ? ns : new Map();
    issuerAuth = readSign1(issuerSigned.get('issuerAuth'));
    const payload = embedded(decode(issuerAuth.payload ?? new Uint8Array(0)));
    if (!payload) throw new Error('The security object is not wrapped as tag 24');
    mso = asMap(decode(payload), 'The security object');
    const chain = bytesOf(issuerAuth.unprotectedHeader.get(33) ?? issuerAuth.protectedHeader.get(33));
    if (!chain.length) throw new Error('The issuer’s certificate is missing');
    signer = readCert(chain[0]);
    out.docType = typeof doc.get('docType') === 'string' ? (doc.get('docType') as string) : '';
  } catch (e) {
    return fail(CHECKS.read, e instanceof CborError ? `Not CBOR: ${e.message}` : e instanceof Error ? e.message : 'Unreadable');
  }
  checks.push({ name: CHECKS.read, ok: true, detail: out.docType });

  // 2. The issuer's signature on the security object.
  let signerKey: PublicKey | undefined;
  try {
    signerKey = ecKey(signer);
  } catch {
    // An RSA signer is not allowed by ISO 18013-5 (9.1.2.4); the signature check below fails.
  }
  const signed = !!signerKey && verifySign1(issuerAuth, signerKey);
  checks.push({ name: CHECKS.issuerSignature, ok: signed, detail: signed ? signer.subjectNames.CN : 'The signature does not match the issuer’s certificate' });

  // 3. Each returned element against its digest. Elements are only reported when their digest matches.
  const algorithm = mso.get('digestAlgorithm');
  const hash = DIGESTS[algorithm as string];
  const valueDigests = mso.get('valueDigests');
  let digestsOk = !!hash && valueDigests instanceof Map;
  let count = 0;
  let digestDetail = hash ? '' : `Unsupported digest ${String(algorithm)}`;
  if (hash && valueDigests instanceof Map)
    for (const [ns, items] of issuerItems) {
      if (typeof ns !== 'string' || !Array.isArray(items)) {
        digestsOk = false;
        continue;
      }
      const expected = valueDigests.get(ns);
      for (const itemBytes of items) {
        try {
          if (!(itemBytes instanceof Tagged) || itemBytes.tag !== 24 || !itemBytes.raw) throw new Error();
          const item = asMap(decode(itemBytes.value as Uint8Array), 'item');
          const id = item.get('elementIdentifier') as string;
          const want = expected instanceof Map ? expected.get(item.get('digestID')) : undefined;
          if (!(want instanceof Uint8Array) || !same(hash(itemBytes.raw), want)) {
            digestsOk = false;
            digestDetail = `${id} does not match`;
            continue;
          }
          (out.elements[ns] ??= {})[id] = plain(item.get('elementValue'));
          count += 1;
        } catch {
          digestsOk = false;
          digestDetail = 'An element could not be read';
        }
      }
    }
  checks.push({ name: CHECKS.digests, ok: digestsOk, detail: digestsOk ? `${count} checked` : digestDetail });

  // 4. Document type.
  const msoDocType = mso.get('docType');
  const typeOk = msoDocType === out.docType;
  checks.push({ name: CHECKS.docType, ok: typeOk, detail: typeOk ? out.docType : `Signed as ${String(msoDocType)}` });

  // 5. The validity window.
  const info = mso.get('validityInfo');
  const v = info instanceof Map ? { signed: dateOf(info.get('signed')), validFrom: dateOf(info.get('validFrom')), validUntil: dateOf(info.get('validUntil')) } : {};
  if (v.signed && v.validFrom && v.validUntil) {
    out.validity = { signed: v.signed, validFrom: v.validFrom, validUntil: v.validUntil };
    const t = now.getTime();
    const inDate = t >= Date.parse(v.validFrom) && t <= Date.parse(v.validUntil);
    checks.push({ name: CHECKS.validity, ok: inDate, detail: inDate ? `Until ${v.validUntil.slice(0, 10)}` : t < Date.parse(v.validFrom) ? `Not valid until ${v.validFrom.slice(0, 10)}` : `Expired ${v.validUntil.slice(0, 10)}` });
  } else checks.push({ name: CHECKS.validity, ok: false, detail: 'The dates are missing' });

  const signerInDate = now >= signer.notBefore && now <= signer.notAfter;
  checks.push({ name: CHECKS.signerDates, ok: signerInDate, detail: signerInDate ? `Until ${signer.notAfter.toISOString().slice(0, 10)}` : 'Outside its dates' });

  // 6. The signer's chain to a trusted root.
  const { issuer, detail } = issuerFrom(signer, trust);
  out.issuer = issuer;
  checks.push({ name: CHECKS.trust, ok: issuer.trusted, detail: issuer.trusted ? detail : trust.length ? 'No root on the list signed this issuer' : 'No trust list given' });

  // 7. The phone's signature over this session.
  checks.push(deviceCheck(doc, mso, out.docType, sessionTranscript, options.readerKey));

  out.ok = checks.every((c) => c.ok);
  return out;
};

function deviceCheck(doc: Map<unknown, unknown>, mso: Map<unknown, unknown>, docType: string, sessionTranscript: Uint8Array, readerKey?: Uint8Array): Check {
  const name = CHECKS.device;
  try {
    const deviceSigned = asMap(doc.get('deviceSigned'), 'The phone’s part');
    const nameSpaces = deviceSigned.get('nameSpaces');
    if (!(nameSpaces instanceof Tagged) || nameSpaces.tag !== 24 || !(nameSpaces.value instanceof Uint8Array)) throw new Error('The phone’s namespaces are missing');
    const auth = asMap(deviceSigned.get('deviceAuth'), 'The phone’s signature');
    const keyInfo = asMap(mso.get('deviceKeyInfo'), 'The device key');
    const key = readCoseKey(keyInfo.get('deviceKey'));
    const payload = deviceAuthenticationBytes(sessionTranscript, docType, rawOf(nameSpaces));
    if (auth.has('deviceMac')) {
      if (!readerKey) return { name, ok: false, detail: 'The phone answered with a MAC, which needs the reader’s session key to check' };
      const ok = verifyDeviceMac(auth.get('deviceMac'), readerKey, key, sessionTranscript, payload);
      return { name, ok, detail: ok ? 'MAC made for this session' : 'The MAC is not for this session or this phone' };
    }
    const signature = readSign1(auth.get('deviceSignature'));
    const ok = verifySign1(signature, key, payload);
    return { name, ok, detail: ok ? 'Signed for this session' : 'The signature is not for this session or this phone' };
  } catch (e) {
    return { name, ok: false, detail: e instanceof Error ? e.message : 'Unreadable' };
  }
}

/** The bytes of a tag 24 item as they were sent, or re-encoded if they were built here. */
const rawOf = (t: Tagged) => t.raw ?? encode(t);
