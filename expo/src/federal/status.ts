import { p256 } from '@noble/curves/nist.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { unzlibSync, zlibSync } from 'fflate';

import { decode, encode } from '../mdoc/cbor';
import { readSign1, toBeSigned, verifySign1 } from '../mdoc/cose';
import type { TrustList } from '../mdoc/types';
import { ecKey, readCert, signedBy } from '../mdoc/x509';

const TYPE = 'application/statuslist+cwt';

export function statusToken(options: { uri: string; revoked: Set<number>; size: number; now: Date; ttl: number; signerKey: Uint8Array; signer: Uint8Array }): Uint8Array {
  const bits = new Uint8Array(Math.ceil(options.size / 8));
  for (const i of options.revoked) bits[i >> 3] |= 1 << (i & 7);
  const iat = Math.floor(options.now.getTime() / 1000);
  const payload = encode(
    new Map<number, unknown>([
      [2, options.uri],
      [6, iat],
      [4, iat + options.ttl],
      [65534, options.ttl],
      [65533, new Map<string, unknown>([['bits', 1], ['lst', zlibSync(bits)]])],
    ]),
  );
  const typed = encode(new Map<number, unknown>([[1, -7], [16, TYPE]]));
  const signature = p256.sign(sha256(toBeSigned(typed, payload)), options.signerKey, { prehash: false, extraEntropy: false });
  return encode([typed, new Map([[33, options.signer]]), payload, signature]);
}

export type StatusAnswer = { state: 'valid' | 'revoked' | 'unknown'; detail: string };

export function readStatus(token: Uint8Array | undefined, uri: string, index: number, trust: TrustList[], now: Date): StatusAnswer {
  if (!token) return { state: 'unknown', detail: 'The issuer’s list could not be fetched' };
  try {
    const sign1 = readSign1(decode(token));
    const chain = sign1.unprotectedHeader.get(33);
    const signer = readCert(chain instanceof Uint8Array ? chain : (chain as Uint8Array[])[0]);
    const trusted = trust.some((list) => list.anchors.some((a) => signedBy(signer, readCert(a.certificate))));
    if (!trusted || now < signer.notBefore || now > signer.notAfter) return { state: 'unknown', detail: 'The list is not from the issuer' };
    if (sign1.protectedHeader.get(16) !== TYPE || !sign1.payload || !verifySign1(sign1, ecKey(signer))) return { state: 'unknown', detail: 'The list’s signature does not hold' };
    const claims = decode(sign1.payload) as Map<number, unknown>;
    if (claims.get(2) !== uri) return { state: 'unknown', detail: 'The list is for other credentials' };
    const seconds = now.getTime() / 1000;
    if (Number(claims.get(4)) < seconds || Number(claims.get(6)) > seconds + 300) return { state: 'unknown', detail: 'The list is out of date' };
    const list = claims.get(65533) as Map<string, unknown>;
    if (list.get('bits') !== 1) return { state: 'unknown', detail: 'The list is in a form this reader does not know' };
    const bits = unzlibSync(list.get('lst') as Uint8Array);
    if (index >> 3 >= bits.length) return { state: 'unknown', detail: 'The credential is not on the list' };
    return bits[index >> 3] & (1 << (index & 7)) ? { state: 'revoked', detail: 'Withdrawn by the issuer' } : { state: 'valid', detail: 'On the issuer’s list as valid' };
  } catch {
    return { state: 'unknown', detail: 'The list could not be read' };
  }
}
