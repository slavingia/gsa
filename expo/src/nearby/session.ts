// Session establishment and session encryption (ISO/IEC 18013-5, 9.1.1), from the reader's side, over any transport.
// The reader makes an ephemeral P-256 key, agrees a secret with the holder's key from the engagement, derives one key
// for each direction, and sends its request encrypted. The holder's answer comes back encrypted the same way, and is
// handed with the SessionTranscript to verifyDeviceResponse.
//
// The transport is given, as the passport reader is given a radio: Bluetooth on a phone (ble.ts), or the stand-in
// holder (holder.ts) in tests and the browser.
import { gcm } from '@noble/ciphers/aes.js';
import { TRUST_LISTS } from '../mdoc/trust';
import type { TrustList , ItemsRequest, Verified, VerifyDeviceResponse } from '../mdoc/types';
import { p256 } from '@noble/curves/nist.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';

import { asBytes, asMap, concat, decode, encode, wrap, type Bytes } from './cbor';
import type { DeviceKey, Engagement } from './engagement';

/** Carries whole messages: one sent, one back. The transport does its own chunking. */
export type Transport = {
  /** Sends one message and waits for the holder's one reply. */
  exchange: (message: Bytes) => Promise<Bytes>;
  /** Sends a last message, if any, without waiting for a reply, and lets go of the link. */
  close: (message?: Bytes) => Promise<void>;
};

/** SessionData status codes (18013-5, 9.1.1.4, table 20). */
export const STATUS = { decryptionError: 10, decodingError: 11, terminated: 20 } as const;

export type KeyPair = { privateKey: Bytes; publicKey: Bytes /* uncompressed, 65 bytes */ };

export function newKeyPair(): KeyPair {
  const privateKey = p256.utils.randomSecretKey();
  return { privateKey, publicKey: p256.getPublicKey(privateKey, false) };
}

/** A P-256 public key as a COSE_Key (kty EC2, crv P-256), encoded. */
export function coseKeyBytes(publicKey: Bytes): Bytes {
  return encode(
    new Map<number, unknown>([
      [1, 2],
      [-1, 1],
      [-2, publicKey.slice(1, 33)],
      [-3, publicKey.slice(33, 65)],
    ]),
  );
}

export const uncompressed = (key: DeviceKey): Bytes => concat(Uint8Array.of(4), key.x, key.y);

/** SessionTranscript = [DeviceEngagementBytes, EReaderKeyBytes, Handover], encoded. Handover is null after a QR code. */
export function sessionTranscript(engagementBytes: Bytes, readerKeyBytes: Bytes, handover: unknown = null): Bytes {
  return encode([wrap(engagementBytes), wrap(readerKeyBytes), handover]);
}

export type SessionKeys = { skReader: Bytes; skDevice: Bytes };

/**
 * ECDH on P-256, then HKDF-SHA256 with salt SHA-256(SessionTranscriptBytes), where SessionTranscriptBytes is the
 * transcript wrapped in tag 24 (9.1.5.1), and info "SKReader" or "SKDevice".
 */
export function sessionKeys(privateKey: Bytes, peerPublicKey: Bytes, transcript: Bytes): SessionKeys {
  const shared = p256.getSharedSecret(privateKey, peerPublicKey, true).slice(1);
  const salt = sha256(encode(wrap(transcript)));
  const ascii = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
  return { skReader: hkdf(sha256, shared, salt, ascii('SKReader'), 32), skDevice: hkdf(sha256, shared, salt, ascii('SKDevice'), 32) };
}

/** IV = identifier (8 bytes: all zero for the reader, ...01 for the holder) || message counter (4 bytes, from 1). */
export function iv(from: 'reader' | 'device', counter: number): Bytes {
  const out = new Uint8Array(12);
  if (from === 'device') out[7] = 1;
  new DataView(out.buffer).setUint32(8, counter);
  return out;
}

/** One direction of a session: its key, whose identifier goes in the IV, and the counter. */
export class Cipher {
  private counter = 0;
  constructor(
    private readonly key: Bytes,
    private readonly from: 'reader' | 'device',
  ) {}
  encrypt(plain: Bytes): Bytes {
    this.counter += 1;
    return gcm(this.key, iv(this.from, this.counter)).encrypt(plain);
  }
  decrypt(sealed: Bytes): Bytes {
    this.counter += 1;
    return gcm(this.key, iv(this.from, this.counter)).decrypt(sealed);
  }
}

/** DeviceRequest (8.3.2.1.2.1) with one document request. */
export function deviceRequest(request: ItemsRequest): Bytes {
  const nameSpaces = new Map(Object.entries(request.nameSpaces).map(([ns, items]) => [ns, new Map(Object.entries(items))]));
  const itemsRequest = encode(new Map<string, unknown>([['docType', request.docType], ['nameSpaces', nameSpaces]]));
  return encode(new Map<string, unknown>([['version', '1.0'], ['docRequests', [new Map([['itemsRequest', wrap(itemsRequest)]])]]]));
}

export const sessionEstablishment = (readerKeyBytes: Bytes, data: Bytes) => encode(new Map<string, unknown>([['eReaderKey', wrap(readerKeyBytes)], ['data', data]]));

export function sessionData(data?: Bytes, status?: number): Bytes {
  const m = new Map<string, unknown>();
  if (data) m.set('data', data);
  if (status !== undefined) m.set('status', status);
  return encode(m);
}

export function parseSessionData(bytes: Bytes): { data?: Bytes; status?: number } {
  const m = asMap(decode(bytes), 'SessionData');
  const status = m.get('status');
  return { data: m.has('data') ? asBytes(m.get('data'), 'SessionData data') : undefined, status: typeof status === 'number' ? status : undefined };
}

export type NearbyRead = {
  request: ItemsRequest;
  /** The decrypted DeviceResponse, CBOR. */
  response: Bytes;
  /** The encoded SessionTranscript, as verifyDeviceResponse takes it. */
  transcript: Bytes;
  verified: Verified;
};

export type Step = 'connecting' | 'asking' | 'checking';

/**
 * Reads one document from a holder: builds the session from the engagement, sends the request, decrypts the answer,
 * ends the session and checks the answer. Throws if the session fails; a response that fails its checks comes back
 * with verified.ok false.
 */
export async function readNearby(
  engagement: Engagement,
  connect: () => Promise<Transport>,
  request: ItemsRequest,
  verify: VerifyDeviceResponse,
  options: { onStep?: (step: Step) => void; now?: Date; keyPair?: KeyPair; trust?: TrustList[] } = {},
): Promise<NearbyRead> {
  const { privateKey, publicKey } = options.keyPair ?? newKeyPair();
  const readerKeyBytes = coseKeyBytes(publicKey);
  const transcript = sessionTranscript(engagement.bytes, readerKeyBytes, engagement.handover ?? null);
  const keys = sessionKeys(privateKey, uncompressed(engagement.deviceKey), transcript);
  const out = new Cipher(keys.skReader, 'reader');
  const back = new Cipher(keys.skDevice, 'device');

  options.onStep?.('connecting');
  const transport = await connect();
  let response: Bytes;
  try {
    options.onStep?.('asking');
    const reply = parseSessionData(await transport.exchange(sessionEstablishment(readerKeyBytes, out.encrypt(deviceRequest(request)))));
    if (!reply.data) throw new Error(reply.status === STATUS.terminated ? 'The other phone ended the session.' : `The other phone answered with status ${reply.status ?? 'none'}.`);
    try {
      response = back.decrypt(reply.data);
    } catch {
      throw new Error('The answer could not be decrypted.');
    }
  } catch (e) {
    await transport.close(sessionData(undefined, STATUS.terminated)).catch(() => {});
    throw e;
  }
  await transport.close(sessionData(undefined, STATUS.terminated)).catch(() => {});
  options.onStep?.('checking');
  const verified = await verify(response, transcript, { now: options.now, trust: options.trust ?? TRUST_LISTS, readerKey: privateKey });
  return { request, response, transcript, verified };
}
