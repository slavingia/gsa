// Apple's in-app Verify with Wallet: PKIdentityAuthorizationController.requestDocument hands the app
// PKIdentityDocument.encryptedData, which the app passes to a server holding the merchant's Identity Access
// key. This opens it and builds the SessionTranscript the device signed, for verifyDeviceResponse.
// Source: the README in Apple's sample (https://developer.apple.com/sample-code/wallet/identity_verification_sample.zip),
// read 2026-12-30. The envelope is CBOR { algorithm: "APPLE-HPKE-v1", data, params: { mode, pkEm, pkRHash, infoHash } },
// HPKE is P-256 / HKDF-SHA256 / AES-128-GCM with the SessionTranscript as info, and the plaintext is
// { identity: DeviceResponse }.
import { sha256 } from '@noble/hashes/sha2.js';

import { cbor, field, uncbor } from './cbor';
import { hpkeOpen } from './hpke';
import type { KeyPair } from './keys';

export const APPLE_HPKE = 'APPLE-HPKE-v1';

/** SessionTranscript = [null, null, ["AppleIdentityPresentment_1.0", nonce, merchantId, teamId, SHA-256(the key's uncompressed point)]]. */
export const appleTranscript = (nonce: Uint8Array, merchantId: string, teamId: string, publicKey: Uint8Array) =>
  cbor([null, null, ['AppleIdentityPresentment_1.0', nonce, merchantId, teamId, sha256(publicKey)]]);

const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * Opens encryptedData. The nonce, merchant ID and team ID are not in the answer: the server knows them because it
 * made the nonce for this request and holds the merchant's configuration. Throws if the answer was sealed to another
 * key or for another request.
 */
export function openAppleIdentity(encryptedData: Uint8Array, key: KeyPair, request: { nonce: Uint8Array; merchantId: string; teamId: string }) {
  const envelope = uncbor(encryptedData);
  if (field(envelope, 'algorithm') !== APPLE_HPKE) throw new Error('Not an Apple identity response');
  const params = field(envelope, 'params');
  if (field(params, 'mode') !== 0) throw new Error('Unexpected HPKE mode');
  const sessionTranscript = appleTranscript(request.nonce, request.merchantId, request.teamId, key.publicKey);
  if (!same(field(params, 'pkRHash') as Uint8Array, sha256(key.publicKey))) throw new Error('Sealed to another key');
  if (!same(field(params, 'infoHash') as Uint8Array, sha256(sessionTranscript))) throw new Error('Made for another request');
  const plain = hpkeOpen(key, field(params, 'pkEm') as Uint8Array, sessionTranscript, new Uint8Array(), field(envelope, 'data') as Uint8Array);
  const identity = field(uncbor(plain), 'identity');
  if (!identity) throw new Error('The answer holds no identity');
  return { deviceResponse: cbor(identity), sessionTranscript };
}
