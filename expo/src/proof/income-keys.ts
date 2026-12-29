// An answer the IRS app gives America on the same phone comes with the public key it was signed with. These are the
// keys that check it: when it arrives, and again each time the card is shown. Nothing here needs the phone, so it is tested.
import { p256 } from '@noble/curves/nist.js';

import { unb64u, utf8 } from '../online/b64';
import { simulatorHeader, verifyIncome, type IncomeProof, type SimulatorKeys } from './income';

export function linkKeys(jwk: JsonWebKey) {
  const point = Uint8Array.of(4, ...unb64u(jwk.x ?? ''), ...unb64u(jwk.y ?? ''));
  return {
    issuer: () => jwk,
    verify: (message: string, signature: string) => p256.verify(unb64u(signature), utf8(message), point, { lowS: false }),
  } as SimulatorKeys;
}

/** Checks a kept answer again before it is shown. One the IRS app gave is checked with the key it came with. */
export function recheck({ signed, challenge }: IncomeProof, paired?: SimulatorKeys, now?: number) {
  const fromApp = !paired && signed.startsWith(simulatorHeader('income-proof', 'irs') + '.');
  return verifyIncome(signed, challenge, now, fromApp ? linkKeys(challenge.key) : paired);
}
