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
 * Send one alert to Apple over HTTP/2. `connect` is node:http2's, passed in so a test can stand in for Apple.
 * 410 means the token is no longer registered, and so does 400 BadDeviceToken.
 */
export async function sendApns({ token, lock, expiresAt, config, connect, now = Date.now() }) {
  const request = apnsRequest({ token, lock, expiresAt, config, now });
  const session = connect(config.origin ?? request.origin, config.connect ?? {});
  try {
    const answer = await new Promise((resolve, reject) => {
      session.once('error', reject);
      const stream = session.request({ ':method': 'POST', ':path': request.path, ...request.headers, 'content-type': 'application/json' });
      const chunks = [];
      let status = 0;
      stream.setTimeout(10000, () => stream.close());
      stream.once('response', (headers) => (status = Number(headers[':status'])));
      stream.on('data', (c) => chunks.push(c));
      stream.once('error', reject);
      stream.once('close', () => resolve({ status, text: Buffer.concat(chunks).toString('utf8') }));
      stream.end(JSON.stringify(request.body));
    });
    let reason;
    try {
      reason = JSON.parse(answer.text).reason;
    } catch {}
    return { status: answer.status, ok: answer.status === 200, gone: answer.status === 410 || reason === 'BadDeviceToken' || reason === 'Unregistered' };
  } finally {
    session.close();
  }
}

/** Trade a Google service account's key for a short-lived access token (RFC 7523), kept until a minute before it ends. */
export function fcmAccess({ account, fetcher = fetch, now = Date.now }) {
  let held = null;
  return async () => {
    if (held && held.until > now() + 60000) return held.token;
    const at = Math.floor(now() / 1000);
    const head = b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const claims = b64u(JSON.stringify({ iss: account.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: account.token_uri, iat: at, exp: at + 3600 }));
    const signature = sign('sha256', Buffer.from(`${head}.${claims}`), createPrivateKey(account.private_key));
    const response = await fetcher(account.token_uri, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${claims}.${b64u(signature)}` }),
    });
    if (!response.ok) throw new Error(`Google answered ${response.status} to the token request`);
    const answer = await response.json();
    held = { token: answer.access_token, until: now() + (answer.expires_in ?? 3600) * 1000 };
    return held.token;
  };
}

export async function sendFcm({ token, lock, expiresAt, config, access, fetcher = fetch, now = Date.now() }) {
  const request = fcmRequest({ token, lock, expiresAt, config, now });
  const response = await fetcher(config.url ?? request.url, { method: 'POST', headers: { authorization: `Bearer ${await access()}`, 'content-type': 'application/json' }, body: JSON.stringify(request.body) });
  let code;
  if (!response.ok) {
    try {
      code = (await response.json()).error?.details?.find((d) => d.errorCode)?.errorCode;
    } catch {}
  }
  return { status: response.status, ok: response.ok, gone: response.status === 404 || code === 'UNREGISTERED' };
}
