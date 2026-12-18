// The PIV reader with the roots it trusts, and the sample cards for where there is no NFC.
import { fromBinary, toBinary, unhex, type Bytes } from '../chip/bytes';
import { randomBytes } from '../chip/crypto';
import { parse, readCertificate } from '../chip/sig';
import { openForPin, readPivCard, type PinRead, type PinSession, type PivRead, type Step } from './card';
import { checkPiv, issuerOf, type PivOptions, type PivResult, type TrustRoot } from './check';
import type { Revocation } from './ocsp';
import { checkRevocation, revocationCache, type Http } from './revocation';
import { SAMPLE_PIV } from './sample';
import { SoftPiv, type SoftCard } from './softcard';
import { SoftResponder } from './softresponder';
import { FEDERAL_PKI, FPKI } from './trust';

const b64 = (s: string) => fromBinary(globalThis.atob(s));

export type SampleKind = keyof typeof SAMPLE_PIV.cards;

export const SAMPLE_ROOT: TrustRoot = { name: 'Sample Federal Root CA', sample: true, root: b64(SAMPLE_PIV.root), cas: Object.values(SAMPLE_PIV.cards).map((c) => b64(c.ca)) };

/** What a real card is checked against. The sample root is not on it, so a sample card cannot pass for a real one. */
export const PIV_TRUST: TrustRoot[] = [FEDERAL_PKI];
export const SAMPLE_TRUST: TrustRoot[] = [FEDERAL_PKI, SAMPLE_ROOT];

/** Random bytes for the challenge: the platform's generator where there is one, else the one the passport reader uses. */
export function random(n: number): Uint8Array {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  return c?.getRandomValues ? c.getRandomValues(new Uint8Array(n)) : randomBytes(n);
}

export const samplePin = (kind: SampleKind = 'piv') => SAMPLE_PIV.cards[kind].pin;

export function sampleCardData(kind: SampleKind = 'piv'): SoftCard {
  const c = SAMPLE_PIV.cards[kind];
  return {
    certificate: b64(c.certificate),
    chuid: unhex(c.chuid),
    keyPem: c.key,
    auth: { certificate: b64(c.auth.certificate), keyPem: c.auth.key },
    pin: c.pin,
    secure: { key: unhex(c.secure.key), cvc: unhex(c.secure.cvc), signer: b64(c.secure.signer) },
    vci: true,
  };
}

export function sampleCard(kind: SampleKind = 'piv', change: Partial<SoftCard> = {}): SoftPiv {
  return new SoftPiv({ ...sampleCardData(kind), ...change });
}

const serialOf = (der: Bytes) => readCertificate(parse(toBinary(der))).serial;

/** The stand-in for the sample CA's status service. A sample card's certificate is not in the real Federal PKI, so no live service knows it. */
export function sampleResponder(kind: SampleKind = 'piv', now?: () => Date): SoftResponder {
  const c = SAMPLE_PIV.cards[kind];
  return new SoftResponder({ url: c.responder.url, certificate: b64(c.responder.certificate), keyPem: c.responder.key }, [serialOf(b64(c.certificate)), serialOf(b64(c.auth.certificate))], now);
}

export const sampleSerial = (kind: SampleKind = 'piv', which: 'card' | 'auth' = 'card') => serialOf(b64(which === 'card' ? SAMPLE_PIV.cards[kind].certificate : SAMPLE_PIV.cards[kind].auth.certificate));

const cache = revocationCache();

/** Asks the issuer of a certificate whether it has been revoked. With no path to an issuer there is nobody to ask. */
export async function askIssuer(certificate: Bytes, trust: TrustRoot[], http: Http, now = new Date(), keep = true): Promise<Revocation> {
  const issuer = issuerOf(certificate, trust, now);
  if (!issuer) return { state: 'unreachable', detail: 'No trusted issuer to ask' };
  return checkRevocation(certificate, issuer, { http, now, random, cache: keep ? cache : undefined });
}

/** Reads the sample card with the real reader and checks it against the sample root and the Federal PKI. */
export async function readSamplePiv(onStep?: (step: Step) => void, now?: Date, kind: SampleKind = 'piv'): Promise<{ read: PivRead; result: PivResult }> {
  const card = sampleCard(kind);
  const read = await readPivCard(card.transceive, random, onStep);
  return { read, result: checkPiv(read, SAMPLE_TRUST, now) };
}

export { checkPiv,  FPKI, openForPin, readPivCard };
export { FEDERAL_PKI };
export type { PinRead, PinSession, PivOptions, PivRead, PivResult, Revocation, Step };
