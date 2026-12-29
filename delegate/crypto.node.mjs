// What the service needs from the platform it runs on, with Node's own crypto.
// `crypto.web.mjs` is the same thing for a browser.

import { createHash, createHmac, createPrivateKey, createPublicKey, randomBytes, randomInt, randomUUID, sign, verify } from 'node:crypto';

/** `privateJwk` is the key Login with America signs statements with. */
export function nodeCrypto({ privateJwk }) {
  const signer = createPrivateKey({ key: privateJwk, format: 'jwk' });
  return {
    sha: (text) => createHash('sha256').update(text).digest('hex'),
    mac: (secret, text) => createHmac('sha256', secret).update(text).digest('hex'),
    random: (bytes) => randomBytes(bytes).toString('base64url'),
    pick: (below) => randomInt(below),
    uuid: () => randomUUID(),
    sign: (data) => sign('sha256', Buffer.from(data), { key: signer, dsaEncoding: 'ieee-p1363' }).toString('base64url'),
    verify: (jwk, data, signature) => verify('sha256', Buffer.from(data), { key: createPublicKey({ key: jwk, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url')),
  };
}
