import { openForPin, PinUnavailable, type PinSession, type Tries } from '../piv/card';
import { checkPiv, type PivResult } from '../piv/check';
import { askIssuer, random, sampleCard, samplePin, sampleResponder, sampleSerial, SAMPLE_TRUST, type SampleKind } from '../piv/index';
import type { SoftPiv } from '../piv/softcard';
import type { SoftResponder } from '../piv/softresponder';
import { FEDERAL_TRUST, type FederalClaims } from './credential';
import { issueFrom, tap, type Tap } from './flow';
import { newDeviceKey, present, type DeviceKey } from './holder';
import { Refused, SampleIssuer, type Issued, type Refusal } from './issuer';
import { verifyShown, type Shown } from './verify';

export type CardKind = SampleKind;
export type CardState = { revoked?: boolean; reader?: boolean; tries?: number };
export type Person = { given: string; family: string };

type Session = {
  kind: CardKind;
  card: SoftPiv;
  responder: SoftResponder;
  issuer: SampleIssuer;
  device: DeviceKey;
  tapped?: Tap;
  pin?: PinSession;
  issued?: Issued;
  seen: Set<string>;
};

let session: Session | null = null;

function open(kind: CardKind, state: CardState = {}): Session {
  const responder = sampleResponder(kind);
  if (state.revoked) responder.revoke(sampleSerial(kind), new Date());
  session = {
    kind,
    card: sampleCard(kind, { vci: !state.reader, tries: state.tries ?? 5 }),
    responder,
    issuer: new SampleIssuer(SAMPLE_TRUST, responder.http, random),
    device: newDeviceKey(random),
    seen: new Set(),
  };
  return session;
}

export function endFederal() {
  session = null;
}

export type CardRead = { result: PivResult; commands: number };

export async function readCard(kind: CardKind, state?: CardState): Promise<CardRead> {
  const s = open(kind, state);
  s.tapped = await tap(s.card.transceive, s.issuer, s.device);
  const revocation = await askIssuer(s.tapped.read.certificate, SAMPLE_TRUST, s.responder.http, new Date(), false);
  return { result: checkPiv(s.tapped.read, SAMPLE_TRUST, new Date(), { revocation }), commands: s.tapped.read.commands };
}

export type PinStart = { ok: true; tries: Tries; route: 'contact' | 'vci' } | { ok: false; why: PinUnavailable['why'] };

export async function startPin(): Promise<PinStart> {
  if (!session) throw new Error('No card has been read');
  try {
    session.pin = await openForPin(session.card.transceive, random, { contact: false });
    return { ok: true, tries: session.pin.tries(), route: session.pin.route };
  } catch (e) {
    if (e instanceof PinUnavailable) return { ok: false, why: e.why };
    throw e;
  }
}

export async function tryPin(pin: string) {
  if (!session?.pin) throw new Error('The card is not open for its PIN');
  return session.pin.verify(pin);
}

export type Added = { ok: true; claims: FederalClaims } | { ok: false; why: Refusal };

export async function addCredential(person: Person, withPin: boolean): Promise<Added> {
  const s = session;
  if (!s?.tapped) throw new Error('No card has been read');
  try {
    const pin = withPin && s.pin ? await s.pin.authenticate(s.tapped.challenge) : undefined;
    s.issued = await issueFrom(s.tapped, s.issuer, s.device, person, s.kind === 'piv' ? 'PIV' : 'CAC', pin);
    s.tapped = undefined;
    s.pin = undefined;
    return { ok: true, claims: s.issued.claims };
  } catch (e) {
    if (e instanceof Refused) return { ok: false, why: e.why };
    throw e;
  }
}

/** A wallet that starts with the card already in it gets its credential the same way, the first time it is needed. */
export async function ensureCredential(kind: CardKind, person: Person, state?: CardState): Promise<boolean> {
  if (session?.issued && session.kind === kind) return true;
  await readCard(kind, { ...state, revoked: false });
  const started = await startPin();
  const withPin = started.ok && (await tryPin(samplePin(kind))).ok;
  const added = await addCredential(person, withPin);
  if (added.ok && state?.revoked) await revokeCard();
  return added.ok;
}

/** The agency revokes the card. The issuer of the credential learns of it the next time it asks, and withdraws the credential. */
export async function revokeCard() {
  if (!session) return;
  session.responder.revoke(sampleSerial(session.kind), new Date());
  await session.issuer.refresh();
}

/** Makes the code for one showing and checks it as a reader would, with nothing but the code and the issuer's public list. */
export async function showAndCheck(show: (keyof FederalClaims)[]): Promise<Shown> {
  const s = session;
  if (!s?.issued) return { ok: false, checks: [], facts: {}, issuer: '' };
  const now = new Date();
  const code = present(s.issued, s.device, show, { nonce: random(16), now });
  return verifyShown(code, { now, trust: [FEDERAL_TRUST], statusList: s.issuer.statusList(now), seen: s.seen });
}
