// The PIV reader with the roots it trusts, and the sample card for where there is no NFC.
import { fromBinary, unhex } from '../chip/bytes';
import { randomBytes } from '../chip/crypto';
import { readPivCard, type PivRead, type Step } from './card';
import { checkPiv, type PivResult, type TrustRoot } from './check';
import { SAMPLE_PIV } from './sample';
import { SoftPiv } from './softcard';
import { FEDERAL_PKI, FPKI } from './trust';

const b64 = (s: string) => fromBinary(globalThis.atob(s));

export const SAMPLE_ROOT: TrustRoot = { name: 'Sample Federal Root CA', sample: true, root: b64(SAMPLE_PIV.root), cas: [b64(SAMPLE_PIV.ca)] };

/** What a real card is checked against. The sample root is not on it, so the sample card cannot pass for a real one. */
export const PIV_TRUST: TrustRoot[] = [FEDERAL_PKI];

/** Random bytes for the challenge: the platform's generator where there is one, else the one the passport reader uses. */
export function random(n: number): Uint8Array {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  return c?.getRandomValues ? c.getRandomValues(new Uint8Array(n)) : randomBytes(n);
}

export function sampleCard(): SoftPiv {
  return new SoftPiv({ certificate: b64(SAMPLE_PIV.certificate), chuid: unhex(SAMPLE_PIV.chuid), keyPem: SAMPLE_PIV.key });
}

/** Reads the sample card with the real reader and checks it against the sample root and the Federal PKI. */
export async function readSamplePiv(onStep?: (step: Step) => void, now?: Date): Promise<{ read: PivRead; result: PivResult }> {
  const card = sampleCard();
  const read = await readPivCard(card.transceive, random, onStep);
  return { read, result: checkPiv(read, [FEDERAL_PKI, SAMPLE_ROOT], now) };
}

export { checkPiv, FPKI, readPivCard };
export { FEDERAL_PKI };
export type { PivRead, PivResult, Step };
