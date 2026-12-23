import { p256 } from '@noble/curves/nist.js';

import type { Bytes } from '../chip/bytes';
import { encode, Tagged } from '../mdoc/cbor';
import { signSign1 } from '../mdoc/cose';
import { deviceAuthenticationBytes } from '../mdoc/verify';
import { FEDERAL_DOCTYPE, FEDERAL_NAMESPACE, HANDOVER, type FederalClaims } from './credential';
import type { Issued } from './issuer';

export type DeviceKey = { secret: Bytes; point: Bytes };

export function newDeviceKey(random: (n: number) => Bytes): DeviceKey {
  const secret = p256.utils.randomSecretKey(random(48));
  return { secret, point: p256.getPublicKey(secret, false) };
}

export const transcriptOf = (handover: unknown[]) => encode([null, null, handover]);

/** What goes in a code: a few of the credential's details, and this phone's signature over this one showing. */
export function present(credential: Pick<Issued, 'issuerAuth' | 'items'>, device: DeviceKey, show: (keyof FederalClaims)[], options: { nonce: Bytes; now: Date; challenge?: Bytes }): Uint8Array {
  const handover = [HANDOVER, options.nonce, Math.floor(options.now.getTime() / 1000), options.challenge ?? null];
  const chosen = show.map((id) => credential.items[id]).filter((t): t is Tagged => !!t);
  const deviceNameSpaces = encode(new Tagged(24, encode(new Map())));
  const payload = deviceAuthenticationBytes(transcriptOf(handover), FEDERAL_DOCTYPE, deviceNameSpaces);
  const document = new Map<string, unknown>([
    ['docType', FEDERAL_DOCTYPE],
    ['issuerSigned', new Map<string, unknown>([['nameSpaces', new Map([[FEDERAL_NAMESPACE, chosen]])], ['issuerAuth', credential.issuerAuth]])],
    ['deviceSigned', new Map<string, unknown>([['nameSpaces', new Tagged(24, encode(new Map()))], ['deviceAuth', new Map([['deviceSignature', signSign1(device.secret, payload, new Map(), true)]])]])],
  ]);
  const response = encode(new Map<string, unknown>([['version', '1.0'], ['documents', [document]], ['status', 0]]));
  return encode(new Map<string, unknown>([['handover', handover], ['response', response]]));
}
