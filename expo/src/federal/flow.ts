import type { Bytes } from '../chip/bytes';
import type { Transceive } from '../chip/session';
import { readPivCard, type PinSession, type PivRead, type Step } from '../piv/card';
import type { DeviceKey } from './holder';
import { issuanceChallenge, type Issued, type SampleIssuer } from './issuer';

export type Tap = { nonce: Bytes; challenge: Bytes; read: PivRead };

/** Reads the card against a challenge the issuer chose, bound to this phone's key, so the read cannot be replayed or moved to another phone. */
export async function tap(send: Transceive, issuer: SampleIssuer, device: DeviceKey, onStep?: (step: Step) => void): Promise<Tap> {
  const nonce = issuer.nonce();
  const challenge = issuanceChallenge(nonce, device.point);
  return { nonce, challenge, read: await readPivCard(send, () => challenge, onStep) };
}

export async function issueFrom(tapped: Tap, issuer: SampleIssuer, device: DeviceKey, person: { given: string; family: string }, cardType: 'PIV' | 'CAC', pin?: PinSession, now?: Date): Promise<Issued> {
  const pinRead = pin ? await pin.authenticate(tapped.challenge) : undefined;
  return issuer.issue({ nonce: tapped.nonce, devicePoint: device.point, read: tapped.read, pin: pinRead, person, cardType }, now);
}
