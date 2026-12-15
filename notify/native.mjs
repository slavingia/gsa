import { createPrivateKey, sign } from 'node:crypto';

const b64u = (b) => Buffer.from(b).toString('base64url');

export function apnsRequest({ token, lock, expiresAt, config, now = Date.now() }) {
  const head = b64u(JSON.stringify({ alg: 'ES256', kid: config.keyId }));
  const claims = b64u(JSON.stringify({ iss: config.teamId, iat: Math.floor(now / 1000) }));
  const signature = sign('sha256', Buffer.from(`${head}.${claims}`), { key: createPrivateKey(config.key), dsaEncoding: 'ieee-p1363' });
  return {
    origin: config.sandbox ? 'https://api.sandbox.push.apple.com' : 'https://api.push.apple.com',
    path: `/3/device/${token}`,
    headers: {
      authorization: `bearer ${head}.${claims}.${b64u(signature)}`,
      'apns-push-type': 'alert',
      'apns-topic': config.topic,
      'apns-priority': '10',
      'apns-expiration': String(Math.floor(expiresAt / 1000)),
      'apns-collapse-id': lock.id,
    },
    body: apnsPayload(lock),
  };
}

export function apnsPayload(lock) {
  return {
    aps: { alert: { title: lock.from, body: lock.text }, sound: 'default', 'thread-id': lock.category, 'interruption-level': lock.category === 'security' ? 'time-sensitive' : 'active' },
    id: lock.id,
    category: lock.category,
  };
}

export function fcmRequest({ token, lock, expiresAt, config, now = Date.now() }) {
  return {
    url: `https://fcm.googleapis.com/v1/projects/${config.project}/messages:send`,
    body: {
      message: {
        token,
        notification: { title: lock.from, body: lock.text },
        data: { id: lock.id, category: lock.category },
        android: { ttl: `${Math.max(0, Math.floor((expiresAt - now) / 1000))}s`, collapse_key: lock.id, priority: lock.category === 'security' ? 'HIGH' : 'NORMAL' },
      },
    },
  };
}
