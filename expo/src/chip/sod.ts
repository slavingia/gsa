// Passive authentication (ICAO Doc 9303, Part 11, section 5.1). The chip's security object lists a hash of each
// file and is signed by the issuing country's document signer. Checking it shows the files are the ones that
// country wrote, without asking that country anything.
import forge from 'node-forge';

import { fromBinary, readLength, same, toBinary, type Bytes } from './bytes';

const { asn1, pki } = forge;

const OID = {
  signedData: '1.2.840.113549.1.7.2',
  ldsSecurityObject: '2.23.136.1.1.1',
  messageDigest: '1.2.840.113549.1.9.4',
};

const DIGESTS: Record<string, () => forge.md.MessageDigest> = {
  '1.3.14.3.2.26': () => forge.md.sha1.create(),
  '2.16.840.1.101.3.4.2.1': () => forge.md.sha256.create(),
  '2.16.840.1.101.3.4.2.2': () => forge.md.sha384.create(),
  '2.16.840.1.101.3.4.2.3': () => forge.md.sha512.create(),
};

/** Signature schemes this reader can check: RSA with PKCS #1 v1.5 padding. Many passports use RSA-PSS or ECDSA instead. */
const RSA_PKCS1 = new Set(['1.2.840.113549.1.1.1', '1.2.840.113549.1.1.5', '1.2.840.113549.1.1.11', '1.2.840.113549.1.1.12', '1.2.840.113549.1.1.13']);

export type PassiveResult = {
  /** Each file the security object lists, and whether the file read from the chip has that hash. Null if it was not read. */
  hashes: { dataGroup: number; ok: boolean | null }[];
  /** Every file that was read matches. */
  hashesOk: boolean;
  /** The document signer's signature over the security object holds. Null if the scheme is not one this reader checks. */
  signatureOk: boolean | null;
  signatureScheme: string;
  /** The document signer's certificate was issued by one of the trusted country signing certificates. */
  chainOk: boolean;
  signer: string;
  /** All of the above. */
  ok: boolean;
};

type Node = forge.asn1.Asn1;
const kids = (n: Node) => n.value as Node[];
const oid = (n: Node) => asn1.derToOid(n.value as string);
const bin = (n: Node) => n.value as string;

function hashOf(algorithm: string, data: string): Bytes {
  const make = DIGESTS[algorithm];
  if (!make) throw new Error(`Unsupported hash ${algorithm}`);
  return fromBinary(make().update(data).digest().getBytes());
}

export function verifySod(sod: Bytes, files: Record<number, Bytes>, anchorsPem: string[]): PassiveResult {
  const { length, start } = readLength(sod, 1);
  if (sod[0] !== 0x77) throw new Error('Not a document security object');
  const contentInfo = asn1.fromDer(toBinary(sod.subarray(start, start + length)));
  if (oid(kids(contentInfo)[0]) !== OID.signedData) throw new Error('The security object is not signed data');
  const signed = kids(kids(kids(contentInfo)[1])[0]);
  const encap = kids(signed[2]);
  if (oid(encap[0]) !== OID.ldsSecurityObject) throw new Error('The signed content is not a passport security object');
  const eContent = bin(kids(encap[1])[0]);
  const certs = signed.find((n) => n.tagClass === asn1.Class.CONTEXT_SPECIFIC && n.type === 0);
  if (!certs) throw new Error('The security object carries no document signer certificate');
  const signerCert = pki.certificateFromAsn1(kids(certs)[0]);
  const signerInfo = kids(kids(signed[signed.length - 1])[0]);
  const digestAlgorithm = oid(kids(signerInfo[2])[0]);
  const attrs = signerInfo[3];
  const signatureAlgorithm = oid(kids(signerInfo[4])[0]);
  const signature = bin(signerInfo[5]);

  const lds = kids(asn1.fromDer(eContent));
  const fileHash = oid(kids(lds[1])[0]);
  const hashes = kids(lds[2]).map((entry) => {
    const dataGroup = bin(kids(entry)[0]).charCodeAt(0);
    const file = files[dataGroup];
    return { dataGroup, ok: file ? same(hashOf(fileHash, toBinary(file)), fromBinary(bin(kids(entry)[1]))) : null };
  });
  const hashesOk = hashes.some((h) => h.ok) && hashes.every((h) => h.ok !== false);

  const messageDigest = kids(attrs).find((a) => oid(kids(a)[0]) === OID.messageDigest);
  const contentOk = !!messageDigest && same(fromBinary(bin(kids(kids(messageDigest)[1])[0])), hashOf(digestAlgorithm, eContent));
  let signatureOk: boolean | null = null;
  if (RSA_PKCS1.has(signatureAlgorithm)) {
    const attrsDer = asn1.toDer(asn1.create(asn1.Class.UNIVERSAL, asn1.Type.SET, true, kids(attrs))).getBytes();
    const digest = DIGESTS[digestAlgorithm]().update(attrsDer).digest().getBytes();
    try {
      signatureOk = contentOk && (signerCert.publicKey as forge.pki.rsa.PublicKey).verify(digest, signature);
    } catch {
      signatureOk = false;
    }
  }

  const chainOk = anchorsPem.some((pem) => {
    try {
      return pki.certificateFromPem(pem).verify(signerCert);
    } catch {
      return false;
    }
  });
  const signer = String(signerCert.subject.getField('CN')?.value ?? '');
  return { hashes, hashesOk, signatureOk, signatureScheme: signatureAlgorithm, chainOk, signer, ok: hashesOk && signatureOk === true && chainOk };
}
