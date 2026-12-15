// Checks a signature made by the key in a certificate, for the schemes passports use: RSA with PKCS #1 v1.5
// padding, RSA-PSS, and ECDSA over a named curve or one spelled out in the certificate, each with SHA-1, SHA-224,
// SHA-256, SHA-384 or SHA-512. Also reads the parts of a certificate and of a revocation list the checks need.
import { sha224 } from '@noble/hashes/sha2.js';
import forge from 'node-forge';

import { fromBinary, toBinary, unhex, type Bytes } from './bytes';
import { NAMED_CURVES } from './curves';
import { big, verifyEcdsa, type Curve } from './ec';

const { asn1 } = forge;
export type Node = forge.asn1.Asn1;
export const kids = (n: Node) => n.value as Node[];
export const oid = (n: Node) => asn1.derToOid(n.value as string);
export const bin = (n: Node) => n.value as string;
export const der = (n: Node) => asn1.toDer(n).getBytes();
export const parse = (bytes: string) => asn1.fromDer(bytes, { decodeBitStrings: false } as never);

/** The hashes forge provides as objects, which RSA-PSS needs. SHA-224 is not among them. */
export const DIGESTS: Record<string, () => forge.md.MessageDigest> = {
  '1.3.14.3.2.26': () => forge.md.sha1.create(),
  '2.16.840.1.101.3.4.2.1': () => forge.md.sha256.create(),
  '2.16.840.1.101.3.4.2.2': () => forge.md.sha384.create(),
  '2.16.840.1.101.3.4.2.3': () => forge.md.sha512.create(),
};
export const SHA = { 1: '1.3.14.3.2.26', 224: '2.16.840.1.101.3.4.2.4', 256: '2.16.840.1.101.3.4.2.1', 384: '2.16.840.1.101.3.4.2.2', 512: '2.16.840.1.101.3.4.2.3' };

export function digest(algorithm: string, data: string): string {
  if (algorithm === SHA[224]) return toBinary(sha224(fromBinary(data)));
  const make = DIGESTS[algorithm];
  if (!make) throw new Error(`Unsupported hash ${algorithm}`);
  return make().update(data).digest().getBytes();
}

const RSA_WITH: Record<string, string | null> = {
  '1.2.840.113549.1.1.1': null,
  '1.2.840.113549.1.1.5': SHA[1],
  '1.2.840.113549.1.1.11': SHA[256],
  '1.2.840.113549.1.1.12': SHA[384],
  '1.2.840.113549.1.1.13': SHA[512],
  '1.2.840.113549.1.1.14': SHA[224],
};
const ECDSA_WITH: Record<string, string> = {
  '1.2.840.10045.4.1': SHA[1],
  '1.2.840.10045.4.3.1': SHA[224],
  '1.2.840.10045.4.3.2': SHA[256],
  '1.2.840.10045.4.3.3': SHA[384],
  '1.2.840.10045.4.3.4': SHA[512],
};
/** ECDSA with the signature as r and s side by side (BSI TR-03111), as some signers and Active Authentication use. */
export const ECDSA_PLAIN_WITH: Record<string, string> = {
  '0.4.0.127.0.7.1.1.4.1.1': SHA[1],
  '0.4.0.127.0.7.1.1.4.1.2': SHA[224],
  '0.4.0.127.0.7.1.1.4.1.3': SHA[256],
  '0.4.0.127.0.7.1.1.4.1.4': SHA[384],
  '0.4.0.127.0.7.1.1.4.1.5': SHA[512],
};
const PSS = '1.2.840.113549.1.1.10';
const EC_KEY = '1.2.840.10045.2.1';

export type Scheme = 'RSA' | 'RSA-PSS' | 'ECDSA' | 'unsupported';

export function schemeOf(signatureAlgorithm: string): Scheme {
  if (signatureAlgorithm in RSA_WITH) return 'RSA';
  if (signatureAlgorithm === PSS) return 'RSA-PSS';
  if (signatureAlgorithm in ECDSA_WITH || signatureAlgorithm in ECDSA_PLAIN_WITH) return 'ECDSA';
  return 'unsupported';
}

const int = (n: Node) => big(fromBinary(bin(n)));

export function curveOf(params: Node): Curve {
  if (params.type === asn1.Type.OID) {
    const named = NAMED_CURVES[oid(params)];
    if (!named) throw new Error(`Unknown curve ${oid(params)}`);
    const [p, a, b, gx, gy, n] = named.map((h) => big(unhex(h)));
    return { p, a, b, gx, gy, n };
  }
  const [, field, curve, base, order] = kids(params);
  const g = fromBinary(bin(base));
  if (g[0] !== 0x04) throw new Error('The curve’s base point is compressed');
  const half = (g.length - 1) / 2;
  return { p: int(kids(field)[1]), a: int(kids(curve)[0]), b: int(kids(curve)[1]), gx: big(g.subarray(1, 1 + half)), gy: big(g.subarray(1 + half)), n: int(order) };
}

function rsaKey(spki: Node): forge.pki.rsa.PublicKey {
  const key = kids(parse(bin(kids(spki)[1]).slice(1)));
  return forge.pki.setRsaPublicKey(new forge.jsbn.BigInteger(forge.util.bytesToHex(bin(key[0])), 16), new forge.jsbn.BigInteger(forge.util.bytesToHex(bin(key[1])), 16));
}

/**
 * True if `signature` over `data` was made by the key in `spki`. `fallbackHash` is used when the signature
 * algorithm does not name a hash itself. Throws if the scheme is not one of the three above.
 */
export function verifySignature(spki: Node, algorithm: Node, data: string, signature: string, fallbackHash?: string): boolean {
  const alg = oid(kids(algorithm)[0]);
  const keyAlg = kids(kids(spki)[0]);
  if (alg in RSA_WITH) {
    const hash = RSA_WITH[alg] ?? fallbackHash;
    if (!hash) throw new Error('No hash named for an RSA signature');
    return rsaKey(spki).verify(digest(hash, data), signature);
  }
  if (alg === PSS) {
    const params = kids(algorithm)[1] ? kids(kids(algorithm)[1]) : [];
    const field = (n: number) => params.find((x) => x.tagClass === asn1.Class.CONTEXT_SPECIFIC && x.type === n);
    const hash = field(0) ? oid(kids(kids(field(0)!)[0])[0]) : SHA[1];
    const mgfHash = field(1) ? oid(kids(kids(kids(field(1)!)[0])[1])[0]) : SHA[1];
    const saltLength = field(2) ? Number(int(kids(field(2)!)[0])) : 20;
    if (!DIGESTS[hash] || !DIGESTS[mgfHash]) throw new Error(`Unsupported hash ${hash} for RSA-PSS`);
    const pss = forge.pss.create({ md: DIGESTS[hash](), mgf: forge.mgf.mgf1.create(DIGESTS[mgfHash]()), saltLength });
    return rsaKey(spki).verify(digest(hash, data), signature, pss);
  }
  if (alg in ECDSA_WITH) {
    if (oid(keyAlg[0]) !== EC_KEY) return false;
    const [r, s] = kids(parse(signature)).map(int);
    return verifyEcdsa(curveOf(keyAlg[1]), fromBinary(bin(kids(spki)[1]).slice(1)), fromBinary(digest(ECDSA_WITH[alg], data)), r, s);
  }
  if (alg in ECDSA_PLAIN_WITH) {
    if (oid(keyAlg[0]) !== EC_KEY) return false;
    const raw = fromBinary(signature);
    return verifyEcdsa(curveOf(keyAlg[1]), fromBinary(bin(kids(spki)[1]).slice(1)), fromBinary(digest(ECDSA_PLAIN_WITH[alg], data)), big(raw.subarray(0, raw.length / 2)), big(raw.subarray(raw.length / 2)));
  }
  throw new Error(`Unsupported signature scheme ${alg}`);
}

export type Certificate = { tbs: string; spki: Node; issuer: string; subject: string; serial: string; validity: { from: Date; until: Date }; algorithm: Node; signature: string; name: (attribute: string) => string };

const time = (n: Node) => (n.type === asn1.Type.UTCTIME ? asn1.utcTimeToDate(bin(n)) : asn1.generalizedTimeToDate(bin(n)));

const ATTRIBUTE = { CN: '2.5.4.3', C: '2.5.4.6', O: '2.5.4.10' } as Record<string, string>;

export function readCertificate(node: Node): Certificate {
  const [tbs, algorithm, signature] = kids(node);
  const f = kids(tbs);
  const at = f[0].tagClass === asn1.Class.CONTEXT_SPECIFIC ? 1 : 0;
  const subject = f[at + 4];
  const name = (attribute: string) => {
    for (const rdn of kids(subject)) for (const pair of kids(rdn)) if (oid(kids(pair)[0]) === ATTRIBUTE[attribute]) return forge.util.decodeUtf8(bin(kids(pair)[1]));
    return '';
  };
  const [from, until] = kids(f[at + 3]).map(time);
  return { tbs: der(tbs), spki: f[at + 5], issuer: der(f[at + 2]), subject: der(subject), serial: forge.util.bytesToHex(bin(f[at])).replace(/^(00)+(?=.)/, ''), validity: { from, until }, algorithm, signature: bin(signature).slice(1), name };
}

export function certificateFromPem(pem: string): Certificate {
  return readCertificate(parse(forge.util.decode64(pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, ''))));
}

/** True if `issuer` signed `certificate`. */
export function issued(issuer: Certificate, certificate: Certificate): boolean {
  if (issuer.subject !== certificate.issuer) return false;
  try {
    return verifySignature(issuer.spki, certificate.algorithm, certificate.tbs, certificate.signature);
  } catch {
    return false;
  }
}

/** A certificate revocation list: who issued it, when the next one is due, and the serial numbers it withdraws. */
export type Crl = { tbs: string; issuer: string; thisUpdate: Date; nextUpdate: Date | null; revoked: Set<string>; algorithm: Node; signature: string };

export function readCrl(derBytes: string): Crl {
  const [tbs, algorithm, signature] = kids(parse(derBytes));
  const f = kids(tbs);
  const at = f[0].type === asn1.Type.INTEGER ? 1 : 0;
  const isTime = (n?: Node) => !!n && n.tagClass === asn1.Class.UNIVERSAL && (n.type === asn1.Type.UTCTIME || n.type === asn1.Type.GENERALIZEDTIME);
  const next = isTime(f[at + 3]) ? f[at + 3] : undefined;
  const list = f[at + (next ? 4 : 3)];
  const entries = list && list.tagClass === asn1.Class.UNIVERSAL && list.type === asn1.Type.SEQUENCE ? kids(list) : [];
  const revoked = new Set(entries.map((e) => forge.util.bytesToHex(bin(kids(e)[0])).replace(/^(00)+(?=.)/, '')));
  return { tbs: der(tbs), issuer: der(f[at + 1]), thisUpdate: time(f[at + 2]), nextUpdate: next ? time(next) : null, revoked, algorithm, signature: bin(signature).slice(1) };
}

/**
 * What a revocation list says about a certificate. The list counts only if the certificate's issuer signed it and
 * it is still current; otherwise the answer is that nothing could be checked.
 */
export function revocation(crls: Crl[], issuer: Certificate, certificate: Certificate, now: Date): 'revoked' | 'not revoked' | 'not checked' {
  let answer: 'not revoked' | 'not checked' = 'not checked';
  for (const crl of crls) {
    if (crl.issuer !== issuer.subject) continue;
    try {
      if (!verifySignature(issuer.spki, crl.algorithm, crl.tbs, crl.signature)) continue;
    } catch {
      continue;
    }
    if (crl.revoked.has(certificate.serial)) return 'revoked';
    if (!crl.nextUpdate || crl.nextUpdate >= now) answer = 'not revoked';
  }
  return answer;
}

export type { Bytes };
