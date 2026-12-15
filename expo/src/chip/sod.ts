// Passive authentication (ICAO Doc 9303, Part 11, section 5.1). The chip's security object lists a hash of each
// file and is signed by the issuing country's document signer. Checking it shows the files are the ones that
// country wrote, without asking that country anything. The same signed envelope carries EF.CardSecurity, the list
// of the chip's keys that the Chip Authentication mapping of PACE relies on.
import forge from 'node-forge';

import { fromBinary, readLength, same, toBinary, type Bytes } from './bytes';
import { alpha2 } from './countries';
import { parseSecurityInfos, type SecurityInfos } from './secinfo';
import { bin, certificateFromPem, der, digest, issued, kids, oid, parse, readCertificate, readCrl, revocation, schemeOf, verifySignature, type Certificate, type Node, type Scheme } from './sig';

const { asn1 } = forge;

const OID = {
  signedData: '1.2.840.113549.1.7.2',
  ldsSecurityObject: '2.23.136.1.1.1',
  cardSecurityObject: '0.4.0.127.0.7.3.2.1',
  messageDigest: '1.2.840.113549.1.9.4',
};

/**
 * A country signing certificate (CSCA) the reader trusts: PEM or base64 DER, the country it belongs to (ISO 3166
 * alpha-2) and the list it came from. A bare PEM string is a trust anchor with no country, as the sample one is.
 */
export type Csca = { certificate: string; country: string; source: string };
export type Anchor = string | Csca;

/** Which country signing certificate vouched for the document signer. */
export type Vouch = { country: string; source: string; csca: string };

const parsed = new Map<string, Certificate>();
function cscaCertificate(certificate: string): Certificate {
  let c = parsed.get(certificate);
  if (!c) {
    c = certificateFromPem(certificate);
    parsed.set(certificate, c);
  }
  return c;
}

/** What the signature on a signed envelope, and the certificate behind it, came to. */
export type SignerResult = {
  /** The document signer's signature holds. Null if the scheme is not one this reader checks. */
  signatureOk: boolean | null;
  scheme: Scheme;
  /** The document signer's certificate was issued by one of the trusted country signing certificates. */
  chainOk: boolean;
  /** The country certificate that issued the document signer, or null if none of the trusted ones did. */
  vouchedBy: Vouch | null;
  /** The issuing state's two-letter code the trust check looked for, from the zone, else the signer's certificate. */
  issuingCountry: string;
  /** The document signer, and the country it says it signs for. */
  signer: string;
  signerCountry: string;
  /** The dates between which the document signer's certificate is valid, and whether the check fell between them. */
  signerValidity: { from: Date; until: Date };
  signerValid: boolean;
  /** The country certificate that vouched was itself within its dates. Null if none vouched. */
  cscaValid: boolean | null;
  /** What a revocation list from the issuing country says about the signer. Not checked unless a current list is given. */
  revocation: 'revoked' | 'not revoked' | 'not checked';
};

export type PassiveResult = SignerResult & {
  /** Each file the security object lists, and whether the file read from the chip has that hash. Null if it was not read. */
  hashes: { dataGroup: number; ok: boolean | null }[];
  /** Every file that was read matches. */
  hashesOk: boolean;
  /** The version of the logical data structure the security object declares (1.8 documents do), else null. */
  ldsVersion: string | null;
  /** All of the above: hashes, signature, chain, dates, and not revoked. */
  ok: boolean;
};

export type CheckOptions = {
  /** The moment to check certificate dates against. Now, unless a test says otherwise. */
  now?: Date;
  /** DER certificate revocation lists, as the issuing country or the ICAO PKD publishes them. */
  crls?: Bytes[];
};

/** Opens a CMS SignedData of the expected content type and checks its signature and its signer's chain to an anchor. */
function checkSigned(contentInfoBytes: Bytes, contentType: string, anchors: Anchor[], issuingState: string | undefined, options: CheckOptions): SignerResult & { eContent: string } {
  const contentInfo = parse(toBinary(contentInfoBytes));
  if (oid(kids(contentInfo)[0]) !== OID.signedData) throw new Error('The security object is not signed data');
  const signed = kids(kids(kids(contentInfo)[1])[0]);
  const encap = kids(signed[2]);
  if (oid(encap[0]) !== contentType) throw new Error('The signed content is not the kind of security object expected');
  const octets = kids(encap[1])[0];
  const eContent = octets.constructed ? kids(octets).map(bin).join('') : bin(octets);
  const certs = signed.find((n) => n.tagClass === asn1.Class.CONTEXT_SPECIFIC && n.type === 0);
  if (!certs) throw new Error('The security object carries no document signer certificate');
  const signerCert = readCertificate(kids(certs)[0]);
  const signerInfo = kids(kids(signed[signed.length - 1])[0]);
  const digestAlgorithm = oid(kids(signerInfo[2])[0]);
  const attrs: Node | undefined = signerInfo[3].tagClass === asn1.Class.CONTEXT_SPECIFIC ? signerInfo[3] : undefined;
  const algorithm = signerInfo[attrs ? 4 : 3];
  const signature = bin(signerInfo[attrs ? 5 : 4]);

  let signedBytes = eContent;
  let contentOk = true;
  if (attrs) {
    const messageDigest = kids(attrs).find((a) => oid(kids(a)[0]) === OID.messageDigest);
    contentOk = !!messageDigest && bin(kids(kids(messageDigest)[1])[0]) === digest(digestAlgorithm, eContent);
    signedBytes = der(asn1.create(asn1.Class.UNIVERSAL, asn1.Type.SET, true, kids(attrs)));
  }
  const scheme = schemeOf(oid(kids(algorithm)[0]));
  let signatureOk: boolean | null = null;
  if (scheme !== 'unsupported') {
    try {
      signatureOk = contentOk && verifySignature(signerCert.spki, algorithm, signedBytes, signature, digestAlgorithm);
    } catch {
      signatureOk = false;
    }
  }

  const now = options.now ?? new Date();
  const within = (c: Certificate) => c.validity.from <= now && now <= c.validity.until;
  const signerCountry = signerCert.name('C').toUpperCase();
  const issuingCountry = (issuingState && alpha2(issuingState)) || signerCountry;
  let vouchedBy: Vouch | null = null;
  let cscaValid: boolean | null = null;
  let revoked: SignerResult['revocation'] = 'not checked';
  for (const anchor of anchors) {
    const a: Csca = typeof anchor === 'string' ? { certificate: anchor, country: '', source: 'sample' } : anchor;
    if (a.country && a.country !== issuingCountry) continue;
    try {
      const csca = cscaCertificate(a.certificate);
      if (issued(csca, signerCert)) {
        vouchedBy = { country: a.country || csca.name('C').toUpperCase(), source: a.source, csca: csca.name('CN') };
        cscaValid = within(csca);
        const crls = (options.crls ?? []).flatMap((c) => {
          try {
            return [readCrl(toBinary(c))];
          } catch {
            return [];
          }
        });
        revoked = revocation(crls, csca, signerCert, now);
        break;
      }
    } catch {}
  }
  return { eContent, signatureOk, scheme, chainOk: vouchedBy !== null, vouchedBy, issuingCountry, signer: signerCert.name('CN'), signerCountry: signerCert.name('C'), signerValidity: signerCert.validity, signerValid: within(signerCert), cscaValid, revocation: revoked };
}

const signerOk = (r: SignerResult) => r.signatureOk === true && r.chainOk && r.signerValid && r.cscaValid !== false && r.revocation !== 'revoked';

/**
 * Checks a security object against the files read. `issuingState` is the zone's three-letter code: when given, the
 * signer must chain to a country certificate of that state (anchors with no country, like the sample one, always count).
 */
export function verifySod(sod: Bytes, files: Record<number, Bytes>, anchors: Anchor[], issuingState?: string, options: CheckOptions = {}): PassiveResult {
  const { length, start } = readLength(sod, 1);
  if (sod[0] !== 0x77) throw new Error('Not a document security object');
  const { eContent, ...signer } = checkSigned(sod.subarray(start, start + length), OID.ldsSecurityObject, anchors, issuingState, options);
  const lds = kids(parse(eContent));
  const fileHash = oid(kids(lds[1])[0]);
  const hashes = kids(lds[2]).map((entry) => {
    const dataGroup = bin(kids(entry)[0]).charCodeAt(0);
    const file = files[dataGroup];
    return { dataGroup, ok: file ? same(fromBinary(digest(fileHash, toBinary(file))), fromBinary(bin(kids(entry)[1]))) : null };
  });
  const hashesOk = hashes.some((h) => h.ok) && hashes.every((h) => h.ok !== false);
  const version = lds[3] ? bin(kids(lds[3])[0]) : null;
  const ldsVersion = version && /^\d{4}$/.test(version) ? `${Number(version.slice(0, 2))}.${Number(version.slice(2))}` : null;
  return { ...signer, hashes, hashesOk, ldsVersion, ok: hashesOk && signerOk(signer) };
}

/** The data groups a security object lists, without checking anything. Says which files the chip holds. */
export function listedDataGroups(sod: Bytes): number[] {
  const { length, start } = readLength(sod, 1);
  const signed = kids(kids(kids(parse(toBinary(sod.subarray(start, start + length))))[1])[0]);
  const octets = kids(kids(signed[2])[1])[0];
  const lds = kids(parse(octets.constructed ? kids(octets).map(bin).join('') : bin(octets)));
  return kids(lds[2]).map((entry) => bin(kids(entry)[0]).charCodeAt(0));
}

/** Checks EF.CardSecurity and returns the SecurityInfos it signs. */
export function verifyCardSecurity(cardSecurity: Bytes, anchors: Anchor[], issuingState?: string, options: CheckOptions = {}): { infos: SecurityInfos; signer: SignerResult; ok: boolean } {
  const { eContent, ...signer } = checkSigned(cardSecurity, OID.cardSecurityObject, anchors, issuingState, options);
  return { infos: parseSecurityInfos(parse(eContent)), signer, ok: signerOk(signer) };
}
