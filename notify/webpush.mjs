import { createCipheriv, createDecipheriv, createECDH, createPrivateKey, generateKeyPairSync, hkdfSync, randomBytes, sign } from 'node:crypto';

const b64u = (b) => Buffer.from(b).toString('base64url');
const unb64u = (s) => Buffer.from(s, 'base64url');

export const PUSH_HOSTS = ['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'push.apple.com', 'notify.windows.com', 'push.services.mozilla.com'];

export function makeVapid() {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const jwk = publicKey.export({ format: 'jwk' });
  return { privateKey: privateKey.export({ format: 'jwk' }), publicKey: b64u(Buffer.concat([Buffer.from([4]), unb64u(jwk.x), unb64u(jwk.y)])) };
}

export function vapidHeader(vapid, endpoint, subject, now = Date.now()) {
  const head = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const claims = b64u(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject }));
  const signature = sign('sha256', Buffer.from(`${head}.${claims}`), { key: createPrivateKey({ key: vapid.privateKey, format: 'jwk' }), dsaEncoding: 'ieee-p1363' });
  return `vapid t=${head}.${claims}.${b64u(signature)}, k=${vapid.publicKey}`;
}

function keys(secret, auth, uaPublic, asPublic, salt) {
  const ikm = Buffer.from(hkdfSync('sha256', secret, auth, Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, asPublic]), 32));
  return {
    cek: Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16)),
    nonce: Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12)),
  };
}

export function encrypt(subscription, payload) {
  const uaPublic = unb64u(subscription.keys.p256dh);
  const auth = unb64u(subscription.keys.auth);
  if (uaPublic.length !== 65 || auth.length !== 16) throw new Error('Not a push subscription');
  const as = createECDH('prime256v1');
  const asPublic = as.generateKeys();
  const salt = randomBytes(16);
  const { cek, nonce } = keys(as.computeSecret(uaPublic), auth, uaPublic, asPublic, salt);
  const cipher = createCipheriv('aes-128-gcm', cek, nonce);
  const sealed = Buffer.concat([cipher.update(Buffer.concat([Buffer.from(payload), Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  const header = Buffer.alloc(21);
  salt.copy(header);
  header.writeUInt32BE(4096, 16);
  header[20] = 65;
  return Buffer.concat([header, asPublic, sealed]);
}

export function decrypt(body, uaPrivate, auth) {
  const salt = body.subarray(0, 16);
  const asPublic = body.subarray(21, 21 + body[20]);
  const ua = createECDH('prime256v1');
  ua.setPrivateKey(uaPrivate);
  const { cek, nonce } = keys(ua.computeSecret(asPublic), auth, ua.getPublicKey(), asPublic, salt);
  const sealed = body.subarray(21 + body[20]);
  const decipher = createDecipheriv('aes-128-gcm', cek, nonce);
  decipher.setAuthTag(sealed.subarray(sealed.length - 16));
  const padded = Buffer.concat([decipher.update(sealed.subarray(0, sealed.length - 16)), decipher.final()]);
  return padded.subarray(0, padded.lastIndexOf(2));
}

export function pushHostAllowed(endpoint, extra = []) {
  let url;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (extra.includes(url.origin)) return true;
  return url.protocol === 'https:' && PUSH_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`));
}

export async function sendWebPush({ subscription, payload, vapid, subject, ttl = 86400, urgency = 'normal', topic, fetcher = fetch }) {
  const headers = {
    authorization: vapidHeader(vapid, subscription.endpoint, subject),
    'content-encoding': 'aes128gcm',
    'content-type': 'application/octet-stream',
    ttl: String(ttl),
    urgency,
  };
  if (topic) headers.topic = topic;
  const response = await fetcher(subscription.endpoint, { method: 'POST', headers, body: encrypt(subscription, payload) });
  return { status: response.status, gone: response.status === 404 || response.status === 410, ok: response.status >= 200 && response.status < 300 };
}
