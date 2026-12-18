// Checks what readPivCard read, as PKI-CAK in NIST SP 800-116 does: the card signed this reader's fresh challenge
// with the key in its Card Authentication certificate, that certificate is for card authentication and names this
// card, and it chains up to a trusted root through CAs that are in date. Revocation is the one check left out: it
// would mean telling the issuing agency's server which card was read, and nothing read here leaves the phone.
import { fromBinary, same, toBinary, unhex, type Bytes } from '../chip/bytes';
import { der, issued, parse, readCertificate, verifySignature, type Certificate, type Node } from '../chip/sig';
import { ALGORITHM, type PinRead, type PivRead } from './card';
import { AGENCIES, ASSOCIATIONS, decodeFascn, readChuid } from './chuid';
import { verifyDetached } from './cms';
import type { Revocation } from './ocsp';
import { cvcSignedBy, readCvc } from './sm';
import { cardIds, describe, extendedKeyUsage, organization, policies, subjectOf, validity } from './x509';

export type TrustRoot = { name: string; sample?: boolean; root: Bytes; cas: Bytes[] };

export type PivCheck = { title: string; sub: string; ok: boolean | null };

export type PivResult = {
  organization: string;
  agencyCode?: string;
  agency?: string;
  cardExpires?: string;
  certificateExpires: string;
  path: string[];
  trustedBy?: { name: string; sample?: boolean; bridge: boolean };
  /** The person's tie to the agency, from the signed card identifier: Employee, Uniformed service, Contractor. */
  affiliation?: string;
  /** 1: the card answered without its PIN. 2: the card took its PIN and answered with its PIV Authentication key. */
  level: 1 | 2;
  /** The name in the PIV Authentication certificate, read only at level 2. */
  holder?: string;
  revocation: Revocation['state'] | 'not asked';
  checks: PivCheck[];
  /** No check failed. Some may not have run. */
  ok: boolean;
  /** Every check ran and passed, revocation included: what issuing a credential from the card takes. */
  verified: boolean;
};

export type PivOptions = { revocation?: Revocation; pin?: PinRead; pinRevocation?: Revocation };

/** Certificate policies for a card authentication key (the Federal PKI Common Policy and the PIV-I policy). */
const CARD_AUTH_POLICIES: Record<string, string> = {
  '2.16.840.1.101.3.2.1.3.17': 'Federal PIV card authentication',
  '2.16.840.1.101.3.2.1.3.19': 'PIV-I card authentication',
  '2.16.840.1.101.3.2.1.3.46': 'PIV-I card authentication',
};

/** Certificate policies for the PIN-protected PIV Authentication key. DoD asserts its own, under its own arc. */
const PIV_AUTH_POLICIES: Record<string, string> = {
  '2.16.840.1.101.3.2.1.3.13': 'Federal PIV authentication',
  '2.16.840.1.101.3.2.1.3.18': 'PIV-I authentication',
  '2.16.840.1.101.3.2.1.3.45': 'PIV-I authentication',
};
const DOD_ARC = '2.16.840.1.101.2.1.11.';
const CONTENT_SIGNING_POLICIES = ['2.16.840.1.101.3.2.1.3.39', '2.16.840.1.101.3.2.1.3.20', '2.16.840.1.101.3.2.1.3.47'];
const EKU = { cardAuth: '2.16.840.1.101.3.6.8', contentSigning: '2.16.840.1.101.3.6.7' };
const CHUID_CONTENT = '2.16.840.1.101.3.6.1';

type Loaded = { der: Bytes; node: Node; cert: Certificate; name: string; from: Date; until: Date };

const loaded = new WeakMap<TrustRoot, { root: Loaded; cas: Loaded[] }>();

function load(der: Bytes): Loaded {
  const node = parse(toBinary(der));
  return { der, node, cert: readCertificate(node), name: describe(node), ...validity(node) };
}

function loadRoot(t: TrustRoot) {
  let l = loaded.get(t);
  if (!l) {
    l = { root: load(t.root), cas: t.cas.map(load) };
    loaded.set(t, l);
  }
  return l;
}

/** A path from the card certificate up to the root, through CAs in date at `now`, or null. */
function chain(card: Loaded, t: TrustRoot, now: Date): Loaded[] | null {
  const { root, cas } = loadRoot(t);
  const walk = (from: Loaded, seen: Set<Loaded>): Loaded[] | null => {
    if (seen.size > 8) return null;
    if (issued(root.cert, from.cert)) return [root];
    for (const ca of cas) {
      if (seen.has(ca) || ca.from > now || ca.until < now) continue;
      if (!issued(ca.cert, from.cert)) continue;
      const rest = walk(ca, new Set([...seen, ca]));
      if (rest) return [ca, ...rest];
    }
    return null;
  };
  return walk(card, new Set());
}

const SIGNED_WITH: Record<number, string> = {
  [ALGORITHM.p256]: '300a06082a8648ce3d040302',
  [ALGORITHM.p384]: '300a06082a8648ce3d040303',
};
const RSA_SHA256 = '300d06092a864886f70d01010b0500';

/** True if the card's answer is a signature over the challenge by the key in its certificate. */
export function challengeSigned(read: Pick<PivRead, 'certificate' | 'algorithm' | 'challenge' | 'response'>): boolean {
  const { spki } = readCertificate(parse(toBinary(read.certificate)));
  const algorithm = parse(toBinary(unhex(SIGNED_WITH[read.algorithm] ?? RSA_SHA256)));
  try {
    return verifySignature(spki, algorithm, toBinary(read.challenge), toBinary(read.response));
  } catch {
    return false;
  }
}

const day = (d: Date) => d.toISOString().slice(0, 10);

/** The names of the CAs from a certificate up to a root, or null if none of the roots issued it. */
export function pathOf(der: Bytes, t: TrustRoot, now = new Date()): string[] | null {
  return chain(load(der), t, now)?.map((c) => c.name) ?? null;
}

/** The certificate of the CA that issued this one, which is who to ask whether it has been revoked. */
export function issuerOf(der: Bytes, trust: TrustRoot[], now = new Date()): Bytes | null {
  const card = load(der);
  for (const t of trust) {
    const path = chain(card, t, now);
    if (path) return path[0].der;
  }
  return null;
}

function revoked(r: Revocation | undefined, what: string): PivCheck {
  const title = what;
  const host = r?.url ? r.url.replace(/^https?:\/\//, '').split('/')[0] : '';
  if (!r) return { title, sub: 'Not asked: asking tells the issuer which card was read', ok: null };
  if (r.state === 'good') return { title, sub: r.via === 'crl' ? `Not on the issuer’s list, from ${host}` : `The issuer answered just now, from ${host}`, ok: true };
  if (r.state === 'revoked') return { title, sub: r.revokedAt ? `Revoked by the issuer on ${day(r.revokedAt)}` : 'Revoked by the issuer', ok: false };
  if (r.state === 'unknown') return { title, sub: 'The issuer does not know this certificate', ok: false };
  return { title, sub: 'The issuer could not be reached, so this is not settled', ok: null };
}

export function checkPiv(read: PivRead, trust: TrustRoot[], now = new Date(), options: PivOptions = {}): PivResult {
  const card = load(read.certificate);
  const chuid = readChuid(read.chuid);
  let fascn: ReturnType<typeof decodeFascn> | undefined;
  try {
    fascn = chuid.fascn ? decodeFascn(chuid.fascn) : undefined;
  } catch {
    fascn = undefined;
  }
  const ids = cardIds(card.node);
  const guidHex = chuid.guid ? Array.from(chuid.guid, (b) => b.toString(16).padStart(2, '0')).join('') : '';
  const belongs = (node: Node) => {
    const named = cardIds(node);
    const byGuid = !!guidHex && !!named.uuid && named.uuid.replace(/-/g, '') === guidHex;
    const byFascn = !!chuid.fascn && !!named.fascn && same(chuid.fascn, named.fascn);
    return { ok: byGuid || byFascn, sub: byGuid ? 'Its card UUID matches the card identifier' : byFascn ? 'Its FASC-N matches the card identifier' : 'Neither its UUID nor its FASC-N matches the card identifier' };
  };
  const policy = policies(card.node).find((p) => p in CARD_AUTH_POLICIES);
  const usage = extendedKeyUsage(card.node);
  const forCard = !!policy && (usage.length === 0 || usage.includes(EKU.cardAuth));

  let path: Loaded[] | null = null;
  let trustedBy: TrustRoot | undefined;
  for (const t of trust) {
    path = chain(card, t, now);
    if (path) {
      trustedBy = t;
      break;
    }
  }
  const pathTo = (c: Loaded) => {
    for (const t of trust) {
      const p = chain(c, t, now);
      if (p) return p;
    }
    return null;
  };
  const bridge = !!path?.some((c) => /Bridge/i.test(c.name));
  const signed = challengeSigned(read);
  const certInDate = card.from <= now && card.until >= now;
  const cardInDate = chuid.expires ? chuid.expires >= day(now) : null;

  let identifier: PivCheck = { title: 'Card identifier signed by its issuer', sub: 'The card identifier carries no signature', ok: false };
  if (chuid.signature) {
    try {
      const cms = verifyDetached(chuid.signature, chuid.signedFields);
      const signerDer = fromBinary(der(cms.signer));
      const signer = load(signerDer);
      const signerPath = pathTo(signer);
      const allowed = extendedKeyUsage(cms.signer).includes(EKU.contentSigning) && policies(cms.signer).some((p) => CONTENT_SIGNING_POLICIES.includes(p));
      const inDate = signer.from <= now && signer.until >= now;
      const good = cms.signatureOk && cms.contentType === CHUID_CONTENT && !!signerPath && allowed && inDate;
      identifier = {
        ...identifier,
        ok: good,
        sub: good
          ? `Signed by ${signer.name}`
          : !cms.signatureOk
            ? 'The signature does not match what is on the card'
            : !signerPath
              ? 'Its signer does not chain to a trusted root'
              : !allowed
                ? 'Its signer is not a PIV content signer'
                : 'Its signer’s certificate is out of date',
      };
    } catch {
      identifier = { ...identifier, sub: 'The signature could not be read' };
    }
  }

  const bound = belongs(card.node);
  const checks: PivCheck[] = [
    { title: 'Answered a fresh challenge', sub: signed ? 'Signed with the key in its certificate, so it is the card itself' : 'The signature does not match the certificate', ok: signed },
    {
      title: 'Certificate is for card authentication',
      sub: forCard ? CARD_AUTH_POLICIES[policy!] : policy ? 'Its key usage is not card authentication' : 'It asserts no card authentication policy this reader knows',
      ok: forCard ? true : policy ? false : null,
    },
    { title: 'Certificate belongs to this card', sub: bound.sub, ok: bound.ok },
    { title: 'Certificate in date', sub: `Until ${day(card.until)}`, ok: certInDate },
    identifier,
    { title: 'Card in date', sub: chuid.expires ? `Until ${chuid.expires}` : 'The card identifier gives no expiry', ok: cardInDate },
    {
      title: 'Issuer chains to a trusted root',
      sub: path && trustedBy ? `${path.map((c) => c.name).join(' → ')}${trustedBy.sample ? ', the sample root' : ''}` : 'No path to the Federal Common Policy CA G2',
      ok: !!path,
    },
    revoked(options.revocation, 'Not revoked'),
  ];

  let holder: string | undefined;
  const pin = options.pin;
  if (pin) {
    const auth = load(pin.certificate);
    const authPolicies = policies(auth.node);
    const named = authPolicies.find((p) => p in PIV_AUTH_POLICIES);
    const dod = authPolicies.find((p) => p.startsWith(DOD_ARC));
    const authBound = belongs(auth.node);
    const authPath = pathTo(auth);
    const answered = challengeSigned(pin);
    holder = subjectOf(auth.node).filter(([n]) => n === 'CN').pop()?.[1];
    checks.push(
      { title: 'PIN accepted by the card', sub: pin.route === 'vci' ? 'Sent sealed over the radio, to the card only' : 'Sent through the reader, to the card only', ok: true },
      { title: 'Answered with its PIN-protected key', sub: answered ? 'Signed with the PIV Authentication key' : 'The signature does not match the certificate', ok: answered },
      {
        title: 'Certificate is for PIV authentication',
        sub: named ? PIV_AUTH_POLICIES[named] : dod ? `A Defense Department policy, ${dod}` : 'It asserts no PIV authentication policy this reader knows',
        ok: named || dod ? true : null,
      },
      { title: 'PIN certificate belongs to this card', sub: authBound.sub, ok: authBound.ok },
      { title: 'PIN certificate in date and trusted', sub: authPath ? `Until ${day(auth.until)}, through ${authPath[0].name}` : 'No path to a trusted root', ok: !!authPath && auth.from <= now && auth.until >= now },
      revoked(options.pinRevocation, 'PIN certificate not revoked'),
    );
    if (pin.route === 'vci') {
      let sealed: PivCheck = { title: 'Radio link sealed with the card’s own key', sub: 'The card’s secure messaging certificate could not be read', ok: false };
      try {
        const cvc = readCvc(pin.secure!.cvc);
        const signer = load(pin.secure!.signer);
        const signerOk = !!pathTo(signer) && extendedKeyUsage(signer.node).includes(EKU.contentSigning) && signer.from <= now && signer.until >= now;
        const same16 = !!chuid.guid && same(cvc.guid, chuid.guid);
        const good = cvcSignedBy(cvc, pin.secure!.signer) && signerOk && same16;
        sealed = { ...sealed, ok: good, sub: good ? `Its key is vouched for by ${signer.name}` : !same16 ? 'Its key is for another card' : 'Its key is not vouched for by a PIV content signer' };
      } catch {
        sealed = { ...sealed };
      }
      checks.push(sealed);
    }
  }
  return {
    organization: organization(card.node) || card.name,
    agencyCode: fascn?.agency,
    agency: fascn ? AGENCIES[fascn.agency] : undefined,
    affiliation: fascn ? ASSOCIATIONS[fascn.association] : undefined,
    cardExpires: chuid.expires,
    certificateExpires: day(card.until),
    path: path?.map((c) => c.name) ?? [],
    trustedBy: trustedBy && { name: trustedBy.name, sample: trustedBy.sample, bridge },
    level: pin ? 2 : 1,
    holder,
    revocation: options.revocation?.state ?? 'not asked',
    checks,
    ok: checks.every((c) => c.ok !== false),
    verified: checks.every((c) => c.ok === true),
  };
}
