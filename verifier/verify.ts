// A mobile ID verifier for an agency's server. The agency's backend asks for a request, its page hands that request
// to the browser's Digital Credentials API, and the backend sends the wallet's answer back here. The key that opens
// the answer is made here and never leaves, so the agency's backend learns what this service checked, not what a
// browser says it checked.
//
// It reuses the app's own code: building and opening requests (expo/src/online) and checking a DeviceResponse
// against ISO 18013-5 (expo/src/mdoc/verify.ts).
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

import { stateTrust } from '../expo/src/mdoc/iaca';
import { parseVical, SAMPLE_TRUST } from '../expo/src/mdoc/trust';
import type { ItemsRequest, TrustList, Verified } from '../expo/src/mdoc/types';
import { verifyDeviceResponse } from '../expo/src/mdoc/verify';
import * as annexC from '../expo/src/online/annexc';
import * as openid4vp from '../expo/src/online/openid4vp';
import type { Prepared, Protocol } from '../expo/src/online/protocol';
import { signAnnexC as askSignerAnnexC, signOpenid4vp as askSignerOpenid4vp, type Post } from '../expo/src/online/signer';
import { alternativesFor, USES, type Use } from '../expo/src/online/uses';
import { configFrom as signerConfigFrom, signAnnexC, signOpenid4vp, type Config as SignerConfig } from '../signer/sign.mjs';

export class Refused extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
const refuse = (status: number, message: string): never => {
  throw new Refused(status, message);
};

/** An agency system allowed to ask: its name, the SHA-256 of its API key, and the page origins it asks from. */
export type Client = { name: string; keySha256: string; origins: string[] };

export type Config = {
  clients: Client[];
  trust: TrustList[];
  /** True only when the prototype's sample issuers are trusted. Never in production. */
  sampleTrust: boolean;
  /** The reader certificates, when Apple or Google has issued them. Without them requests go unsigned. */
  signer?: SignerConfig;
  ttlMs: number;
  now: () => number;
};

const PROTOCOLS: Protocol[] = ['org-iso-mdoc', 'openid4vp-v1-signed', 'openid4vp-v1-unsigned'];
const MAX_SESSIONS = 10_000;

const sha256hex = (s: string | Uint8Array) => createHash('sha256').update(s).digest('hex');

/** Reads the configuration from the environment. Files are named by variables; nothing secret is in this folder. */
export function configFrom(env: Record<string, string | undefined>, read: (path: string) => Buffer): Config {
  const clients = env.VERIFIER_CLIENTS_FILE ? (JSON.parse(read(env.VERIFIER_CLIENTS_FILE).toString('utf8')) as Client[]) : [];
  for (const c of clients) {
    if (!c.name || !/^[0-9a-f]{64}$/.test(c.keySha256 ?? '') || !Array.isArray(c.origins) || !c.origins.length) throw new Error(`Client ${c.name ?? '(no name)'} needs a name, keySha256 and origins`);
    c.origins = c.origins.map((o) => new URL(o).origin);
  }
  const trust: TrustList[] = [];
  if (env.VERIFIER_VICAL_FILE) {
    const pin = env.VERIFIER_VICAL_SIGNER_SHA256?.toLowerCase();
    if (!pin) throw new Error('VERIFIER_VICAL_SIGNER_SHA256 must pin the certificate that signs the VICAL');
    const vical = parseVical(new Uint8Array(read(env.VERIFIER_VICAL_FILE)));
    if (!vical.signatureOk || !vical.signer || sha256hex(vical.signer) !== pin) throw new Error('The VICAL is not signed by the pinned certificate');
    trust.push(vical);
  }
  if (env.VERIFIER_IACA_FILE) {
    const state = stateTrust(JSON.parse(read(env.VERIFIER_IACA_FILE).toString('utf8')));
    if (state) trust.push(state);
  }
  const sampleTrust = env.VERIFIER_SAMPLE_TRUST === '1';
  if (sampleTrust) trust.push(SAMPLE_TRUST);
  const origins = [...new Set(clients.flatMap((c) => c.origins))];
  const signer = env.APPLE_READER_KEY_FILE || env.GOOGLE_READER_KEY_FILE ? signerConfigFrom({ ...env, READER_ORIGINS: origins.join(',') }, (p) => read(p).toString('utf8')) : undefined;
  return { clients, trust, sampleTrust, signer, ttlMs: Number(env.VERIFIER_TTL_SECONDS ?? 300) * 1000, now: Date.now };
}

type Session = { client: string; origin: string; use: Use; offered: Prepared[]; expires: number };

export type Started = { id: string; expiresAt: string; requests: { protocol: Protocol; data: Record<string, unknown> }[] };

export type Result = {
  ok: boolean;
  protocol: Protocol;
  docType: string;
  issuer: Verified['issuer'];
  /** Only what was asked for, and only when every check passed. */
  elements: Record<string, Record<string, unknown>>;
  validity: Verified['validity'];
  checks: Verified['checks'];
};

/** The elements that were asked for, out of what came back. A wallet that sends more does not get it passed on. */
function asked(elements: Verified['elements'], items: ItemsRequest | undefined) {
  const out: Record<string, Record<string, unknown>> = {};
  for (const [ns, names] of Object.entries(items?.nameSpaces ?? {}))
    for (const name of Object.keys(names)) if (elements[ns] && name in elements[ns]) (out[ns] ??= {})[name] = elements[ns][name];
  return out;
}

const json = (v: unknown): unknown => (v instanceof Uint8Array ? { bytes: Buffer.from(v).toString('base64') } : Array.isArray(v) ? v.map(json) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, json(x)])) : v);

export function createVerifier(config: Config) {
  const sessions = new Map<string, Session>();

  const sweep = () => {
    const now = config.now();
    for (const [id, s] of sessions) if (s.expires <= now) sessions.delete(id);
  };

  /** Which client holds this API key. Compares hashes in constant time. */
  function authenticate(header: string | undefined): Client {
    const key = /^Bearer (\S+)$/.exec(header ?? '')?.[1];
    if (!key) refuse(401, 'Send the API key as a Bearer token');
    const given = Buffer.from(sha256hex(key!), 'hex');
    const found = config.clients.find((c) => timingSafeEqual(Buffer.from(c.keySha256, 'hex'), given));
    if (!found) refuse(401, 'Unknown API key');
    return found!;
  }

  async function start(client: Client, body: unknown): Promise<Started> {
    sweep();
    if (sessions.size >= MAX_SESSIONS) refuse(503, 'Too many requests are waiting');
    const { origin, use, protocols } = (body ?? {}) as { origin?: unknown; use?: unknown; protocols?: unknown };
    if (typeof origin !== 'string' || !client.origins.includes(origin)) refuse(403, 'This client may not ask from that origin');
    if (!USES.some((u) => u.id === use)) refuse(400, `use must be one of ${USES.map((u) => u.id).join(', ')}`);
    const wanted = protocols === undefined ? PROTOCOLS : Array.isArray(protocols) && protocols.every((p) => PROTOCOLS.includes(p)) && protocols.length ? (protocols as Protocol[]) : refuse(400, `protocols must be some of ${PROTOCOLS.join(', ')}`);
    const items = alternativesFor(use as Use);
    const offered: Prepared[] = [];
    // In-process signing with the reader certificates, through the same checks the app makes on a signing service.
    const send: Post = async (url, b) => (url.endsWith('/sign/org-iso-mdoc') ? signAnnexC(config.signer!, origin, b) : signOpenid4vp(config.signer!, origin, b));
    if (wanted.includes('org-iso-mdoc')) {
      const plain = annexC.prepare(items[0], origin as string);
      offered.push(config.signer?.apple ? await askSignerAnnexC(plain, '', send) : plain);
    }
    if (wanted.includes('openid4vp-v1-signed') && config.signer?.google) offered.push(await askSignerOpenid4vp(openid4vp.prepare(items, origin as string), '', send));
    if (wanted.includes('openid4vp-v1-unsigned')) offered.push(openid4vp.prepare(items, origin as string));
    if (!offered.length) refuse(503, 'None of those protocols is set up here');
    const id = randomBytes(18).toString('base64url');
    const expires = config.now() + config.ttlMs;
    sessions.set(id, { client: client.name, origin: origin as string, use: use as Use, offered, expires });
    return { id, expiresAt: new Date(expires).toISOString(), requests: offered.map((p) => ({ protocol: p.protocol, data: p.data })) };
  }

  /** Opens and checks the wallet's answer. A request is answered once: it is gone whatever the outcome. */
  async function finish(client: Client, id: string, body: unknown): Promise<Result> {
    const session = sessions.get(id);
    if (!session || session.client !== client.name) refuse(404, 'No such request');
    sessions.delete(id);
    if (session!.expires <= config.now()) refuse(410, 'The request expired');
    const { protocol, data } = (body ?? {}) as { protocol?: unknown; data?: unknown };
    const match = session!.offered.find((p) => p.protocol === protocol);
    if (!match) refuse(400, 'The answer is in a protocol that was not offered');
    let opened;
    try {
      opened = match!.open(data);
    } catch {
      refuse(422, 'The answer could not be opened');
    }
    const verified = await verifyDeviceResponse(opened!.deviceResponse, opened!.sessionTranscript, { trust: config.trust, now: new Date(config.now()) });
    const items = opened!.items ?? match!.alternatives?.find((a) => a.docType === verified.docType) ?? match!.items;
    return { ok: verified.ok, protocol: match!.protocol, docType: verified.docType, issuer: verified.issuer, elements: verified.ok ? (json(asked(verified.elements, items)) as Result['elements']) : {}, validity: verified.validity, checks: verified.checks };
  }

  return { authenticate, start, finish, waiting: () => (sweep(), sessions.size) };
}

export type Verifier = ReturnType<typeof createVerifier>;
