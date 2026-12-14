// Checks what readPivCard read, as PKI-CAK in NIST SP 800-116 does: the card signed this reader's fresh challenge
// with the key in its Card Authentication certificate, that certificate is for card authentication and names this
// card, and it chains up to a trusted root through CAs that are in date. Revocation is the one check left out: it
// would mean telling the issuing agency's server which card was read, and nothing read here leaves the phone.
import { same, toBinary, unhex, type Bytes } from '../chip/bytes';
import { issued, parse, readCertificate, verifySignature, type Certificate, type Node } from '../chip/sig';
import { ALGORITHM, type PivRead } from './card';
import { AGENCIES, decodeFascn, readChuid } from './chuid';
import { cardIds, describe, organization, policies, validity } from './x509';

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
  checks: PivCheck[];
  ok: boolean;
};

/** Certificate policies for a card authentication key (the Federal PKI Common Policy and the PIV-I policy). */
const CARD_AUTH_POLICIES: Record<string, string> = {
  '2.16.840.1.101.3.2.1.3.17': 'Federal PIV card authentication',
  '2.16.840.1.101.3.2.1.3.19': 'PIV-I card authentication',
};

type Loaded = { node: Node; cert: Certificate; name: string; from: Date; until: Date };

const loaded = new WeakMap<TrustRoot, { root: Loaded; cas: Loaded[] }>();

function load(der: Bytes): Loaded {
  const node = parse(toBinary(der));
  return { node, cert: readCertificate(node), name: describe(node), ...validity(node) };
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
  [ALGORITHM.p256]: '300a06082a8648ce3d040302', // ecdsa-with-SHA256
  [ALGORITHM.p384]: '300a06082a8648ce3d040303', // ecdsa-with-SHA384
};
const RSA_SHA256 = '300d06092a864886f70d01010b0500';

/** True if the card's answer is a signature over the challenge by the key in its certificate. */
export function challengeSigned(read: PivRead): boolean {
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

export function checkPiv(read: PivRead, trust: TrustRoot[], now = new Date()): PivResult {
  const card = load(read.certificate);
  const chuid = readChuid(read.chuid);
  let fascn: ReturnType<typeof decodeFascn> | undefined;
  try {
    fascn = chuid.fascn ? decodeFascn(chuid.fascn) : undefined;
  } catch {
    fascn = undefined;
  }
  const ids = cardIds(card.node);
  const policy = policies(card.node).find((p) => p in CARD_AUTH_POLICIES);
  const guidMatch = !!chuid.guid && !!ids.uuid && ids.uuid.replace(/-/g, '') === Array.from(chuid.guid, (b) => b.toString(16).padStart(2, '0')).join('');
  const fascnMatch = !!chuid.fascn && !!ids.fascn && same(chuid.fascn, ids.fascn);

  let path: Loaded[] | null = null;
  let trustedBy: TrustRoot | undefined;
  for (const t of trust) {
    path = chain(card, t, now);
    if (path) {
      trustedBy = t;
      break;
    }
  }
  const bridge = !!path?.some((c) => /Bridge/i.test(c.name));
  const signed = challengeSigned(read);
  const certInDate = card.from <= now && card.until >= now;
  const cardInDate = chuid.expires ? chuid.expires >= day(now) : null;

  const checks: PivCheck[] = [
    { title: 'Answered a fresh challenge', sub: signed ? 'Signed with the key in its certificate, so it is the card itself' : 'The signature does not match the certificate', ok: signed },
    {
      title: 'Certificate is for card authentication',
      sub: policy ? CARD_AUTH_POLICIES[policy] : 'It asserts no card authentication policy this reader knows',
      ok: policy ? true : null,
    },
    {
      title: 'Certificate belongs to this card',
      sub: guidMatch ? 'Its card UUID matches the card identifier' : fascnMatch ? 'Its FASC-N matches the card identifier' : 'Neither its UUID nor its FASC-N matches the card identifier',
      ok: guidMatch || fascnMatch,
    },
    { title: 'Certificate in date', sub: `Until ${day(card.until)}`, ok: certInDate },
    { title: 'Card in date', sub: chuid.expires ? `Until ${chuid.expires}` : 'The card identifier gives no expiry', ok: cardInDate },
    {
      title: 'Issuer chains to a trusted root',
      sub: path && trustedBy ? `${path.map((c) => c.name).join(' → ')}${trustedBy.sample ? ', the sample root' : ''}` : 'No path to the Federal Common Policy CA G2',
      ok: !!path,
    },
    { title: 'Not revoked', sub: 'Not checked: asking would tell the issuer which card was read', ok: null },
  ];
  return {
    organization: organization(card.node) || card.name,
    agencyCode: fascn?.agency,
    agency: fascn ? AGENCIES[fascn.agency] : undefined,
    cardExpires: chuid.expires,
    certificateExpires: day(card.until),
    path: path?.map((c) => c.name) ?? [],
    trustedBy: trustedBy && { name: trustedBy.name, sample: trustedBy.sample, bridge },
    checks,
    ok: checks.every((c) => c.ok !== false),
  };
}
