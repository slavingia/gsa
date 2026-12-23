import { randomBytes } from 'node:crypto';

import { apnsRequest } from '../notify/native.mjs';

export const VERSION = 1;
export const KINDS = ['sign_in', 'account_change'];
export const TITLE = 'Login';
export const GENERIC = { sign_in: 'New sign-in to your account.', account_change: 'Your account was changed.' };
export const CHANNEL = { sign_in: 'security', account_change: 'account' };

const TTL_MS = 60 * 60 * 1000;
const TOKEN = /^[A-Za-z0-9_:.\-]{16,4096}$/;
const CHANGES = /( added| removed| changed| reset| created| replaced)$|^Identity verified|^Forgot all remembered browsers$|^Disconnected /;

export function classify(event) {
  if (event === 'Signed in') return { kind: 'sign_in', text: 'Signed in to Login.gov' };
  if (event.startsWith('Signed in to ')) return { kind: 'sign_in', text: event };
  if (event !== 'Account created' && CHANGES.test(event)) return { kind: 'account_change', text: event };
  return null;
}

export function payloads(notice, device, unread, now = Date.now()) {
  const body = device.previews ? `${notice.text}.` : GENERIC[notice.kind];
  const login = { v: VERSION, kind: notice.kind, id: notice.id };
  return {
    apns: {
      headers: { 'apns-push-type': 'alert', 'apns-priority': '10', 'apns-collapse-id': notice.id, 'apns-expiration': String(Math.floor((now + TTL_MS) / 1000)) },
      body: { aps: { alert: { title: TITLE, body }, sound: 'default', badge: unread, 'thread-id': notice.kind, 'interruption-level': 'active' }, login },
    },
    fcm: {
      message: {
        token: device.token,
        notification: { title: TITLE, body },
        data: { login: JSON.stringify(login) },
        android: { ttl: `${TTL_MS / 1000}s`, collapse_key: notice.id, priority: 'HIGH', notification: { channel_id: CHANNEL[notice.kind], notification_count: unread } },
      },
    },
  };
}

export function apnsSigned(notice, device, unread, config, now = Date.now()) {
  const made = payloads(notice, device, unread, now).apns;
  const signed = apnsRequest({ token: device.token, lock: { id: notice.id, category: notice.kind, from: '', text: '' }, expiresAt: now + TTL_MS, config: { ...config, sandbox: device.environment === 'development' }, now });
  return { origin: signed.origin, path: signed.path, headers: { ...signed.headers, ...made.headers }, body: made.body };
}

export function createPush({ now = () => Date.now() } = {}) {
  const devices = new Map();
  const notices = new Map();
  const outbox = [];
  const of = (account) => notices.get(account) ?? notices.set(account, []).get(account);
  const unreadOf = (account) => of(account).filter((notice) => !notice.seen).length;

  return {
    outbox,
    devices: () => [...devices.values()],
    register(account, session, said) {
      const platform = said.platform === 'ios' || said.platform === 'android' ? said.platform : null;
      const token = typeof said.token === 'string' && TOKEN.test(said.token) ? said.token : null;
      if (!platform || !token || !Array.isArray(said.kinds)) return null;
      if (typeof said.previous === 'string' && said.previous !== token && devices.get(said.previous)?.account === account) devices.delete(said.previous);
      const device = { account, session, platform, token, environment: said.environment === 'development' ? 'development' : 'production', kinds: KINDS.filter((kind) => said.kinds.includes(kind)), previews: said.previews === true, at: now() };
      devices.set(token, device);
      return { registered: true, kinds: device.kinds, previews: device.previews };
    },
    remove(account, token) {
      if (devices.get(token)?.account === account) devices.delete(token);
    },
    dropSession(session) {
      for (const [token, device] of devices) if (device.session === session) devices.delete(token);
    },
    dropAccount(account) {
      for (const [token, device] of devices) if (device.account === account) devices.delete(token);
      notices.delete(account);
    },
    heard(account, event, acting = null) {
      const kind = classify(event);
      if (!kind) return null;
      const notice = { id: randomBytes(12).toString('base64url'), ...kind, at: now(), seen: false };
      of(account).unshift(notice);
      of(account).splice(50);
      for (const device of devices.values()) {
        if (device.account !== account || !device.kinds.includes(notice.kind)) continue;
        if (notice.kind === 'sign_in' && acting && device.session === acting) continue;
        outbox.push({ platform: device.platform, token: device.token, ...payloads(notice, device, unreadOf(account), now())[device.platform === 'ios' ? 'apns' : 'fcm'] });
      }
      outbox.splice(0, Math.max(0, outbox.length - 100));
      return notice;
    },
    list(account) {
      return { notices: of(account).map(({ id, kind, at, text }) => ({ id, kind, at: new Date(at).toISOString(), text })), unread: unreadOf(account) };
    },
    seen(account) {
      for (const notice of of(account)) notice.seen = true;
      return { unread: 0 };
    },
  };
}
