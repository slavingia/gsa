// What a PIV check needs from a certificate beyond its signature (chip/sig.ts has that): its dates, whether it is a
// CA, its extensions, the policies it asserts, and the card identifiers in its subject alternative name.
import forge from 'node-forge';

import { fromBinary, hex, type Bytes } from '../chip/bytes';
import { bin, kids, oid, parse, type Node } from '../chip/sig';

const { asn1 } = forge;
const CTX = asn1.Class.CONTEXT_SPECIFIC;

const tbsOf = (cert: Node) => kids(kids(cert)[0]);
const at = (tbs: Node[]) => (tbs[0].tagClass === CTX && tbs[0].type === 0 ? 1 : 0);

const time = (n: Node) => (n.type === asn1.Type.UTCTIME ? asn1.utcTimeToDate(bin(n)) : asn1.generalizedTimeToDate(bin(n)));

export function validity(cert: Node): { from: Date; until: Date } {
  const tbs = tbsOf(cert);
  const [from, until] = kids(tbs[at(tbs) + 3]).map(time);
  return { from, until };
}

/** Each extension's value (the DER inside its OCTET STRING), by OID. */
export function extensionsOf(cert: Node): Map<string, string> {
  const out = new Map<string, string>();
  const wrapper = tbsOf(cert).find((n) => n.tagClass === CTX && n.type === 3);
  if (!wrapper) return out;
  for (const ext of kids(kids(wrapper)[0])) {
    const parts = kids(ext);
    out.set(oid(parts[0]), bin(parts[parts.length - 1]));
  }
  return out;
}

export function basicConstraints(cert: Node): { ca: boolean } {
  const value = extensionsOf(cert).get('2.5.29.19');
  if (!value) return { ca: false };
  const first = kids(parse(value))[0];
  return { ca: !!first && first.type === asn1.Type.BOOLEAN && bin(first) !== '\x00' };
}

/** The certificate policy OIDs a certificate asserts. */
export function policies(cert: Node): string[] {
  const value = extensionsOf(cert).get('2.5.29.32');
  return value ? kids(parse(value)).map((p) => oid(kids(p)[0])) : [];
}

const FASCN_OID = '2.16.840.1.101.3.6.6';

/** The card identifiers in a PIV certificate's subject alternative name: the card UUID and the FASC-N. */
export function cardIds(cert: Node): { uuid?: string; fascn?: Bytes } {
  const value = extensionsOf(cert).get('2.5.29.17');
  if (!value) return {};
  const ids: { uuid?: string; fascn?: Bytes } = {};
  for (const name of kids(parse(value))) {
    if (name.tagClass !== CTX) continue;
    if (name.type === 6) {
      const uri = bin(name);
      if (/^urn:uuid:/i.test(uri)) ids.uuid = uri.slice(9).toLowerCase();
    }
    if (name.type === 0 && name.constructed) {
      const [type, wrapped] = kids(name);
      if (oid(type) !== FASCN_OID) continue;
      const inner = kids(wrapped)[0];
      ids.fascn = fromBinary(bin(inner));
    }
  }
  return ids;
}

const SHORT: Record<string, string> = { '2.5.4.3': 'CN', '2.5.4.11': 'OU', '2.5.4.10': 'O', '2.5.4.6': 'C' };

/** The attributes of a certificate's subject, in order, as [short name, value] pairs. */
export function subjectOf(cert: Node): [string, string][] {
  const tbs = tbsOf(cert);
  const out: [string, string][] = [];
  for (const rdn of kids(tbs[at(tbs) + 4])) {
    for (const pair of kids(rdn)) {
      const [type, value] = kids(pair);
      const name = SHORT[oid(type)];
      if (name) out.push([name, forge.util.decodeUtf8(bin(value))]);
    }
  }
  return out;
}

/** A short name for a CA or card certificate: its common name, or else its last organizational unit. */
export function describe(cert: Node): string {
  const subject = subjectOf(cert);
  const last = (k: string) => subject.filter(([n]) => n === k).pop()?.[1];
  return last('CN') ?? last('OU') ?? last('O') ?? 'Unnamed';
}

/** The organization a card certificate names: the organizational units between O and the common name. */
export function organization(cert: Node): string {
  const units = subjectOf(cert)
    .filter(([n]) => n === 'OU')
    .map(([, v]) => v);
  return units.filter((u) => !/^(Certification Authorities|PIV)$/i.test(u)).join(', ');
}

export const uuidText = (b: Bytes) => hex(b).toLowerCase().replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');

export function extendedKeyUsage(cert: Node): string[] {
  const value = extensionsOf(cert).get('2.5.29.37');
  return value ? kids(parse(value)).map(oid) : [];
}

export function statusUrls(cert: Node): { ocsp: string[]; crl: string[] } {
  const ext = extensionsOf(cert);
  const aia = ext.get('1.3.6.1.5.5.7.1.1');
  const points = ext.get('2.5.29.31');
  const web = (u: string) => /^https?:\/\//i.test(u);
  const ocsp = aia
    ? kids(parse(aia))
        .filter((d) => oid(kids(d)[0]) === '1.3.6.1.5.5.7.48.1' && kids(d)[1].type === 6)
        .map((d) => bin(kids(d)[1]))
        .filter(web)
    : [];
  const crl: string[] = [];
  const walk = (n: Node) => {
    if (n.tagClass === CTX && n.type === 6 && !n.constructed) {
      if (web(bin(n))) crl.push(bin(n));
    } else if (n.constructed) kids(n).forEach(walk);
  };
  if (points) walk(parse(points));
  return { ocsp, crl };
}
