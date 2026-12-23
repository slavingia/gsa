import forge from 'node-forge';

import { fromBinary, hex, same, toBinary, type Bytes } from '../chip/bytes';
import { sha1 } from '../chip/crypto';
import { bin, der, issued, kids, oid, parse, readCertificate, verifySignature, type Node } from '../chip/sig';
import { describe, extendedKeyUsage, validity } from './x509';

const { asn1 } = forge;
const U = asn1.Class.UNIVERSAL;
const T = asn1.Type;
const CTX = asn1.Class.CONTEXT_SPECIFIC;
const seq = (...v: Node[]) => asn1.create(U, T.SEQUENCE, true, v);
const oidNode = (o: string) => asn1.create(U, T.OID, false, asn1.oidToDer(o).getBytes());
const octets = (s: string) => asn1.create(U, T.OCTETSTRING, false, s);
const nul = () => asn1.create(U, T.NULL, false, '');

export const OCSP = {
  basic: '1.3.6.1.5.5.7.48.1.1',
  nonce: '1.3.6.1.5.5.7.48.1.2',
  signing: '1.3.6.1.5.5.7.3.9',
  sha1: '1.3.14.3.2.26',
};

const SKEW = 5 * 60_000;
const STALE = 7 * 86_400_000;

export type Revocation = {
  state: 'good' | 'revoked' | 'unknown' | 'unreachable';
  via?: 'ocsp' | 'crl';
  url?: string;
  revokedAt?: Date;
  thisUpdate?: Date;
  nextUpdate?: Date;
  responder?: string;
  ms?: number;
  detail: string;
};

const tbsOf = (cert: Node) => kids(kids(cert)[0]);
const serialNode = (cert: Node) => {
  const tbs = tbsOf(cert);
  return tbs[tbs[0].tagClass === CTX ? 1 : 0];
};

export function certId(certificate: Node, issuer: Node): Node {
  const subject = readCertificate(certificate);
  const ca = readCertificate(issuer);
  const key = bin(kids(ca.spki)[1]).slice(1);
  return seq(seq(oidNode(OCSP.sha1), nul()), octets(toBinary(sha1(fromBinary(subject.issuer)))), octets(toBinary(sha1(fromBinary(key)))), serialNode(certificate));
}

export function ocspRequest(certificate: Bytes, issuer: Bytes, nonce?: Bytes): Bytes {
  const id = certId(parse(toBinary(certificate)), parse(toBinary(issuer)));
  const list = seq(seq(id));
  const extensions = nonce ? [asn1.create(CTX, 2, true, [seq(seq(oidNode(OCSP.nonce), octets(asn1.toDer(octets(toBinary(nonce))).getBytes())))])] : [];
  return fromBinary(asn1.toDer(seq(seq(list, ...extensions))).getBytes());
}

export function requested(request: Bytes): { id: Node; serial: string; nonce?: Bytes } {
  const tbs = kids(kids(parse(toBinary(request)))[0]);
  const list = tbs.find((n) => n.tagClass === U && n.type === T.SEQUENCE);
  if (!list) throw new Error('The request names no certificate');
  const id = kids(kids(list)[0])[0];
  const extensions = tbs.find((n) => n.tagClass === CTX && n.type === 2);
  const found = extensions ? kids(kids(extensions)[0]).find((e) => oid(kids(e)[0]) === OCSP.nonce) : undefined;
  const nonce = found ? fromBinary(bin(parse(bin(kids(found)[kids(found).length - 1])))) : undefined;
  return { id, serial: hex(fromBinary(bin(kids(id)[3]))), nonce };
}

const time = (n: Node) => (n.type === T.UTCTIME ? asn1.utcTimeToDate(bin(n)) : asn1.generalizedTimeToDate(bin(n)));
const REFUSED: Record<number, string> = { 1: 'malformed request', 2: 'internal error', 3: 'try later', 5: 'signature required', 6: 'unauthorized' };

export function checkOcsp(response: Bytes, certificate: Bytes, issuer: Bytes, now: Date, nonce?: Bytes): Revocation {
  const none = (detail: string): Revocation => ({ state: 'unreachable', via: 'ocsp', detail });
  let top: Node[];
  try {
    top = kids(parse(toBinary(response)));
  } catch {
    return none('The answer could not be read');
  }
  const status = bin(top[0]).charCodeAt(0);
  if (status !== 0 || !top[1]) return none(`The responder refused: ${REFUSED[status] ?? `status ${status}`}`);
  try {
    const bytes = kids(kids(top[1])[0]);
    if (oid(bytes[0]) !== OCSP.basic) return none('The answer is not a basic OCSP response');
    const [tbs, algorithm, signature, certs] = kids(parse(bin(bytes[1])));
    const issuerNode = parse(toBinary(issuer));
    const ca = readCertificate(issuerNode);
    const sent = certs ? kids(kids(certs)[0]) : [];
    let responder: Node | undefined;
    for (const candidate of [...sent, issuerNode]) {
      const c = readCertificate(candidate);
      let signed = false;
      try {
        signed = verifySignature(c.spki, algorithm, der(tbs), bin(signature).slice(1));
      } catch {
        signed = false;
      }
      if (!signed) continue;
      const own = der(candidate) === der(issuerNode);
      const { from, until } = validity(candidate);
      const delegated = issued(ca, c) && extendedKeyUsage(candidate).includes(OCSP.signing) && from <= now && until >= now;
      if (own || delegated) {
        responder = candidate;
        break;
      }
    }
    if (!responder) return none('The answer is not signed by the issuing CA or by a responder it named');
    const fields = kids(tbs);
    const at = fields[0].tagClass === CTX && fields[0].type === 0 ? 1 : 0;
    const extensions = fields.find((n, i) => i > at + 2 && n.tagClass === CTX && n.type === 1);
    if (nonce && extensions) {
      const echoed = kids(kids(extensions)[0]).find((e) => oid(kids(e)[0]) === OCSP.nonce);
      if (echoed && !same(fromBinary(bin(parse(bin(kids(echoed)[kids(echoed).length - 1])))), nonce)) return none('The answer is for a different question');
    }
    const wanted = der(certId(parse(toBinary(certificate)), issuerNode));
    const single = kids(fields[at + 2]).map(kids).find((s) => der(s[0]) === wanted);
    if (!single) return none('The answer is about a different certificate');
    const thisUpdate = time(single[2]);
    const next = single.find((n, i) => i > 2 && n.tagClass === CTX && n.type === 0);
    const nextUpdate = next ? time(kids(next)[0]) : undefined;
    const base = { via: 'ocsp' as const, thisUpdate, nextUpdate, responder: describe(responder) };
    if (thisUpdate.getTime() > now.getTime() + SKEW) return { ...base, state: 'unreachable', detail: 'The answer is dated in the future' };
    if (nextUpdate ? nextUpdate.getTime() + SKEW < now.getTime() : now.getTime() - thisUpdate.getTime() > STALE) return { ...base, state: 'unreachable', detail: 'The answer is out of date' };
    const state = single[1];
    if (state.tagClass !== CTX) return none('The answer gives no status');
    if (state.type === 0) return { ...base, state: 'good', detail: 'The issuer says the certificate is good' };
    if (state.type === 1) {
      const revokedAt = state.constructed ? time(kids(state)[0]) : undefined;
      return { ...base, state: 'revoked', revokedAt, detail: 'The issuer revoked the certificate' };
    }
    return { ...base, state: 'unknown', detail: 'The issuer does not know the certificate' };
  } catch {
    return none('The answer could not be read');
  }
}

export function ocspResponse(options: { id: Node; nonce?: Bytes; state: 'good' | 'unknown' | { revokedAt: Date }; now: Date; lifetime?: number; responder: Bytes; keyPem: string }): Bytes {
  const { id, nonce, state, now } = options;
  const responder = parse(toBinary(options.responder));
  const gen = (d: Date) => asn1.create(U, T.GENERALIZEDTIME, false, asn1.dateToGeneralizedTime(d));
  const status =
    state === 'good' ? asn1.create(CTX, 0, false, '') : state === 'unknown' ? asn1.create(CTX, 2, false, '') : asn1.create(CTX, 1, true, [gen(state.revokedAt)]);
  const single = seq(id, status, gen(now), asn1.create(CTX, 0, true, [gen(new Date(now.getTime() + (options.lifetime ?? 86_400_000)))]));
  const extensions = nonce ? [asn1.create(CTX, 1, true, [seq(seq(oidNode(OCSP.nonce), octets(asn1.toDer(octets(toBinary(nonce))).getBytes())))])] : [];
  const tbs = seq(asn1.create(CTX, 1, true, [tbsOf(responder)[tbsOf(responder)[0].tagClass === CTX ? 5 : 4]]), gen(now), seq(single), ...extensions);
  const key = forge.pki.privateKeyFromPem(options.keyPem) as forge.pki.rsa.PrivateKey;
  const signature = key.sign(forge.md.sha256.create().update(asn1.toDer(tbs).getBytes()));
  const basic = seq(tbs, seq(oidNode('1.2.840.113549.1.1.11'), nul()), asn1.create(U, T.BITSTRING, false, '\x00' + signature), asn1.create(CTX, 0, true, [seq(responder)]));
  const out = seq(asn1.create(U, T.ENUMERATED, false, '\x00'), asn1.create(CTX, 0, true, [seq(oidNode(OCSP.basic), octets(asn1.toDer(basic).getBytes()))]));
  return fromBinary(asn1.toDer(out).getBytes());
}
