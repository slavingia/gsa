// What the mobile ID checks need from an X.509 certificate: its key, its names, its dates, and whether a root
// signed it. The signature check itself is the passport reader's (chip/sig.ts), which handles RSA and ECDSA.
import forge from 'node-forge';

import { fromBinary, toBinary } from '../chip/bytes';
import { bin, issued, kids, oid, parse, readCertificate, type Certificate, type Node } from '../chip/sig';
import { CURVE_OIDS, type PublicKey } from './cose';

const NAMES = { '2.5.4.3': 'CN', '2.5.4.6': 'C', '2.5.4.8': 'ST', '2.5.4.10': 'O', '2.5.4.7': 'L' } as Record<string, string>;

export type Cert = Certificate & {
  der: Uint8Array;
  subjectNames: Record<string, string>;
  issuerNames: Record<string, string>;
  notBefore: Date;
  notAfter: Date;
};

function names(n: Node): Record<string, string> {
  const out: Record<string, string> = {};
  for (const rdn of kids(n))
    for (const pair of kids(rdn)) {
      const key = NAMES[oid(kids(pair)[0])];
      if (key && !out[key]) out[key] = forge.util.decodeUtf8(bin(kids(pair)[1]));
    }
  return out;
}

function time(n: Node): Date {
  const s = bin(n);
  return n.type === forge.asn1.Type.UTCTIME ? forge.asn1.utcTimeToDate(s) : forge.asn1.generalizedTimeToDate(s);
}

/** Reads a DER certificate. Throws if it is not one. */
export function readCert(der: Uint8Array): Cert {
  const node = parse(toBinary(der));
  const base = readCertificate(node);
  const f = kids(kids(node)[0]);
  const at = f[0].tagClass === forge.asn1.Class.CONTEXT_SPECIFIC ? 1 : 0;
  const [notBefore, notAfter] = kids(f[at + 3]).map(time);
  return { ...base, der, subjectNames: names(f[at + 4]), issuerNames: names(f[at + 2]), notBefore, notAfter };
}

/** The certificate's EC public key, for checking a COSE signature. Throws for a key that is not EC. */
export function ecKey(cert: Cert): PublicKey {
  const alg = kids(kids(cert.spki)[0]);
  const curve = CURVE_OIDS[oid(alg[1])];
  if (oid(alg[0]) !== '1.2.840.10045.2.1' || !curve) throw new Error('The signer’s key is not on a supported curve');
  return { curve, point: fromBinary(bin(kids(cert.spki)[1]).slice(1)) };
}

/** True if `root` signed `cert`. */
export const signedBy = (cert: Cert, root: Cert) => issued(root, cert);

/** A jurisdiction as ISO 3166-2 ("US-MD"), from the country and state a certificate names. */
export function jurisdiction(country?: string, state?: string): string | undefined {
  if (!state) return undefined;
  if (/^[A-Z]{2}-/.test(state)) return state;
  return country && /^[A-Z]{1,3}$/.test(state) ? `${country}-${state}` : state;
}
