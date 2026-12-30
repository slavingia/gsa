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

/**
 * Sends one APNs request over HTTP/2. `config` is { key (PEM), keyId, teamId, topic, sandbox }. Answers as the
 * Web Push sender does: { ok }, and { gone } when Apple says the token is no longer this app's.
 */
export async function sendApns({ token, lock, expiresAt, config, now = Date.now(), connect }) {
  const { origin, path, headers, body } = apnsRequest({ token, lock, expiresAt, config, now });
  const open = connect ?? (await import('node:http2')).connect;
  const session = open(origin);
  try {
    return await new Promise((resolve) => {
      const req = session.request({ ':method': 'POST', ':path': path, 'content-type': 'application/json', ...headers });
      let status = 0;
      let reply = '';
      req.setTimeout(10000, () => req.close());
      req.on('response', (h) => (status = Number(h[':status'])));
      req.on('data', (d) => (reply += d));
      req.on('error', () => resolve({ ok: false }));
      req.on('close', () => {
        let reason = '';
        try {
          reason = JSON.parse(reply).reason ?? '';
        } catch {}
        resolve({ ok: status === 200, gone: status === 410 || reason === 'BadDeviceToken' || reason === 'Unregistered' || reason === 'DeviceTokenNotForTopic', status, reason });
      });
      req.end(JSON.stringify(body));
    });
  } finally {
    session.close();
  }
}

/** APNs settings from the environment, or null. The key is read from a file named there, never from the tree. */
export function apnsFromEnv(env, read) {
  if (!env.APNS_KEY_FILE || !env.APNS_KEY_ID || !env.APNS_TEAM_ID || !env.APNS_TOPIC) return null;
  return { key: read(env.APNS_KEY_FILE), keyId: env.APNS_KEY_ID, teamId: env.APNS_TEAM_ID, topic: env.APNS_TOPIC, sandbox: env.APNS_SANDBOX === '1' };
}

/**
 * For a simulator: hands the same APNs payload to `xcrun simctl push`, which shows it as Apple's servers would.
 * Only for NOTIFY_SIMULATOR on a Mac, in demo mode. Nothing goes to Apple.
 */
export async function sendSimulator({ lock, simulator, topic, run }) {
  const exec = run ?? (await import('node:child_process')).execFile;
  const payload = JSON.stringify({ 'Simulator Target Bundle': topic, ...apnsPayload(lock) });
  return new Promise((resolve) => {
    const child = exec('xcrun', ['simctl', 'push', simulator, topic, '-'], { timeout: 30000 }, (error) => resolve({ ok: !error }));
    child.stdin?.end(payload);
  });
}
