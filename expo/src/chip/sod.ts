// Passive authentication (ICAO Doc 9303, Part 11, section 5.1). The chip's security object lists a hash of each
// file and is signed by the issuing country's document signer. Checking it shows the files are the ones that
// country wrote, without asking that country anything.
import forge from 'node-forge';

import { fromBinary, readLength, same, toBinary, type Bytes } from './bytes';
import { alpha2 } from './countries';
import { bin, certificateFromPem, der, digest, issued, kids, oid, parse, readCertificate, schemeOf, verifySignature, type Certificate, type Node, type Scheme } from './sig';

const { asn1 } = forge;

const OID = {
  signedData: '1.2.840.113549.1.7.2',
  ldsSecurityObject: '2.23.136.1.1.1',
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

export type PassiveResult = {
  /** Each file the security object lists, and whether the file read from the chip has that hash. Null if it was not read. */
  hashes: { dataGroup: number; ok: boolean | null }[];
  /** Every file that was read matches. */
  hashesOk: boolean;
  /** The document signer's signature over the security object holds. Null if the scheme is not one this reader checks. */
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
  /** All of the above. */
  ok: boolean;
};

/**
 * Checks a security object against the files read. `issuingState` is the zone's three-letter code: when given, the
 * signer must chain to a country certificate of that state (anchors with no country, like the sample one, always count).
 */
export function verifySod(sod: Bytes, files: Record<number, Bytes>, anchors: Anchor[], issuingState?: string): PassiveResult {
  const { length, start } = readLength(sod, 1);
  if (sod[0] !== 0x77) throw new Error('Not a document security object');
  const contentInfo = parse(toBinary(sod.subarray(start, start + length)));
  if (oid(kids(contentInfo)[0]) !== OID.signedData) throw new Error('The security object is not signed data');
  const signed = kids(kids(kids(contentInfo)[1])[0]);
  const encap = kids(signed[2]);
  if (oid(encap[0]) !== OID.ldsSecurityObject) throw new Error('The signed content is not a passport security object');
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

  const lds = kids(parse(eContent));
  const fileHash = oid(kids(lds[1])[0]);
  const hashes = kids(lds[2]).map((entry) => {
    const dataGroup = bin(kids(entry)[0]).charCodeAt(0);
    const file = files[dataGroup];
    return { dataGroup, ok: file ? same(fromBinary(digest(fileHash, toBinary(file))), fromBinary(bin(kids(entry)[1]))) : null };
  });
  const hashesOk = hashes.some((h) => h.ok) && hashes.every((h) => h.ok !== false);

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

  const signerCountry = signerCert.name('C').toUpperCase();
  const issuingCountry = (issuingState && alpha2(issuingState)) || signerCountry;
  let vouchedBy: Vouch | null = null;
  for (const anchor of anchors) {
    const a: Csca = typeof anchor === 'string' ? { certificate: anchor, country: '', source: 'sample' } : anchor;
    if (a.country && a.country !== issuingCountry) continue;
    try {
      const csca = cscaCertificate(a.certificate);
      if (issued(csca, signerCert)) {
        vouchedBy = { country: a.country || csca.name('C').toUpperCase(), source: a.source, csca: csca.name('CN') };
        break;
      }
    } catch {}
  }
  const chainOk = vouchedBy !== null;
  return { hashes, hashesOk, signatureOk, scheme, chainOk, vouchedBy, issuingCountry, signer: signerCert.name('CN'), signerCountry: signerCert.name('C'), ok: hashesOk && signatureOk === true && chainOk };
}
