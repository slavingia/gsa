// ISO/IEC 18013-7 Annex C: an mdoc request over the Digital Credentials API, protocol "org-iso-mdoc". Safari asks
// Apple Wallet this way, and Chrome passes it to Android wallets. See README.md for the structures and their sources.
import { sha256 } from '@noble/hashes/sha2.js';

import type { ItemsRequest } from '../mdoc/types';
import { b64u, unb64u } from './b64';
import { cbor, embed, field, uncbor } from './cbor';
import { hpkeOpen, hpkeSeal } from './hpke';
import { coseKey, fromCoseKey, newKeyPair, randomBytes, type KeyPair } from './keys';
import type { Opened, Prepared } from './protocol';

export const ANNEX_C = 'org-iso-mdoc';

/**
 * Signs a request as ISO 18013-5, 9.1.4 says: given ReaderAuthenticationBytes, returns a COSE_Sign1 array with a
 * detached payload and the reader's certificate in x5chain. Apple Wallet answers only requests signed with a
 * certificate from Apple Business Connect, which this static page does not hold: a server holding that key would.
 */
export type ReaderSigner = (readerAuthenticationBytes: Uint8Array) => unknown[];

/** ReaderAuthenticationBytes = #6.24(bstr .cbor ["ReaderAuthentication", SessionTranscript, ItemsRequestBytes]). */
export const readerAuthentication = (sessionTranscript: Uint8Array, items: ItemsRequest) => cbor(embed(['ReaderAuthentication', uncbor(sessionTranscript), embed(items)]));

/** DeviceRequest (ISO 18013-5, 8.3.2.1.2.1) with one ItemsRequest, signed only when a signer is given. */
export function deviceRequest(items: ItemsRequest, readerAuth?: unknown[]) {
  const docRequest = new Map<string, unknown>([['itemsRequest', embed(items)]]);
  if (readerAuth) docRequest.set('readerAuth', readerAuth);
  return cbor(new Map<string, unknown>([['version', '1.0'], ['docRequests', [docRequest]]]));
}

/** EncryptionInfo = ["dcapi", { nonce, recipientPublicKey }], base64url-encoded. */
export const encryptionInfo = (nonce: Uint8Array, publicKey: Uint8Array) => b64u(cbor(['dcapi', new Map<string, unknown>([['nonce', nonce], ['recipientPublicKey', coseKey(publicKey)]])]));

/**
 * SessionTranscript = [null, null, ["dcapi", sha256(cbor([Base64EncryptionInfo, SerializedOrigin]))]]. The origin is
 * the one the browser reports to the wallet, so a response made for another site does not verify here.
 */
export const transcript = (base64EncryptionInfo: string, origin: string) => cbor([null, null, ['dcapi', sha256(cbor([base64EncryptionInfo, origin]))]]);

/** Builds the request and keeps the key that opens its answer. */
export function prepare(items: ItemsRequest, origin: string, key: KeyPair = newKeyPair(), nonce: Uint8Array = randomBytes(32), sign?: ReaderSigner): Prepared {
  const info = encryptionInfo(nonce, key.publicKey);
  const sessionTranscript = transcript(info, origin);
  const readerAuth = sign?.(readerAuthentication(sessionTranscript, items));
  return {
    protocol: ANNEX_C,
    items,
    data: { deviceRequest: b64u(deviceRequest(items, readerAuth)), encryptionInfo: info },
    open(data: unknown): Opened {
      const response = typeof data === 'string' ? (JSON.parse(data) as { response?: string }).response : (data as { response?: string } | undefined)?.response;
      if (typeof response !== 'string') throw new Error('The wallet sent no response');
      const [kind, body] = uncbor(unb64u(response)) as [string, unknown];
      if (kind !== 'dcapi') throw new Error('Not an Annex C response');
      const enc = field(body, 'enc') as Uint8Array;
      const cipherText = field(body, 'cipherText') as Uint8Array;
      return { deviceResponse: hpkeOpen(key, enc, sessionTranscript, new Uint8Array(), cipherText), sessionTranscript };
    },
  };
}

/** The wallet's side, for the sample wallet and the tests: read the request, and seal a DeviceResponse to it. */
export function readRequest(data: { deviceRequest: string; encryptionInfo: string }, origin: string) {
  const request = uncbor(unb64u(data.deviceRequest));
  const docRequest = (field(request, 'docRequests') as unknown[])[0];
  const raw = uncbor((field(docRequest, 'itemsRequest') as { value: Uint8Array }).value);
  const nameSpaces = field(raw, 'nameSpaces') as Map<string, Map<string, boolean>>;
  const items: ItemsRequest = { docType: field(raw, 'docType') as string, nameSpaces: Object.fromEntries([...nameSpaces].map(([ns, els]) => [ns, Object.fromEntries(els)])) };
  const [, info] = uncbor(unb64u(data.encryptionInfo)) as [string, unknown];
  const recipient = fromCoseKey(field(info, 'recipientPublicKey'));
  const sessionTranscript = transcript(data.encryptionInfo, origin);
  return {
    items,
    sessionTranscript,
    seal(deviceResponse: Uint8Array) {
      const { enc, cipherText } = hpkeSeal(recipient, sessionTranscript, new Uint8Array(), deviceResponse);
      return { response: b64u(cbor(['dcapi', new Map<string, unknown>([['enc', enc], ['cipherText', cipherText]])])) };
    },
  };
}
