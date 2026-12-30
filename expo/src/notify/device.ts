import { useSyncExternalStore } from 'react';

import { receiveNotice } from '../store';
import { agency as known, readBody, type Agency, type AgencyId, type Body, type Category } from './directory';
import { NATIVE_PUSH, nativePush, onNativeOpen } from './native';
import { allowedLink, makeDeviceKey, makeDeviceSigner, makeSigningKey, open, seal, type Envelope, type Jwk } from './envelope';
import { MAX_BYTES, signAnswer, submission, type Doc } from './submit';
import type { Alerts, Notice, Reason } from './model';

export type Link = {
  /** off: no service was named, so deliveries are acted. down: one was named and cannot be reached. */
  status: 'off' | 'connecting' | 'on' | 'down';
  push: 'off' | 'on' | 'blocked' | 'unavailable';
  base: string | null;
};

type Listed = { id: string; agency: AgencyId; recipient: string; category: Category; template: string; title: string; receipt: boolean; sent_at: string; envelope: Envelope };

// The service: ?notify= in a browser, or EXPO_PUBLIC_NOTIFY_URL in a phone build.
const named = (typeof location === 'undefined' || !location.search ? null : new URLSearchParams(location.search).get('notify')) || process.env.EXPO_PUBLIC_NOTIFY_URL || null;

let link: Link = { status: 'off', push: 'off', base: named ? named.replace(/\/+$/, '') : null };
const listeners = new Set<() => void>();
const get = () => link;
function set(change: Partial<Link>) {
  link = { ...link, ...change };
  listeners.forEach((l) => l());
}
function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export const useLink = () => useSyncExternalStore(subscribe, get, get);

let keyPair: ReturnType<typeof makeDeviceKey> | null = null;
const deviceKey = () => (keyPair ??= makeDeviceKey());
let signerPair: ReturnType<typeof makeDeviceSigner> | null = null;
const deviceSigner = () => (signerPair ??= makeDeviceSigner());
const senders = new Map<string, ReturnType<typeof makeSigningKey>>();
let session: { account: string; device: string; token: string; vapid: string; keys: Record<string, Jwk>; replyKeys: Record<string, Jwk | null>; domains: Record<string, string[]> } | null = null;

async function call<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  if (!link.base) throw new Error('No service');
  const headers: Record<string, string> = {};
  if (session) headers.authorization = `Bearer ${session.token}`;
  if (init.body !== undefined) headers['content-type'] = 'application/json';
  const response = await fetch(link.base + path, { method: init.method ?? 'GET', headers, body: init.body === undefined ? undefined : JSON.stringify(init.body) });
  if (!response.ok) throw new Error(`The service answered ${response.status}`);
  return response.json();
}

/** Enrol this phone with the service named in the address, as the person now showing. */
export async function connect(account: string) {
  if (!link.base || (session?.account === account && link.status === 'on')) return;
  set({ status: 'connecting' });
  try {
    session = null;
    const directory = await call<{ agencies: (Agency & { key: Jwk; reply_key?: Jwk | null })[] }>('/v1/directory');
    const key = await deviceKey();
    const signer = await deviceSigner();
    const enrolled = await call<{ device_id: string; token: string; vapid_key: string }>('/v1/devices', { method: 'POST', body: { account, key: key.jwk, sign_key: signer.jwk, language: 'en' } });
    session = {
      account,
      device: enrolled.device_id,
      token: enrolled.token,
      vapid: enrolled.vapid_key,
      keys: Object.fromEntries(directory.agencies.map((a) => [a.id, a.key])),
      replyKeys: Object.fromEntries(directory.agencies.map((a) => [a.id, a.reply_key ?? null])),
      domains: Object.fromEntries(directory.agencies.map((a) => [a.id, a.domains])),
    };
    set({ status: 'on', push: pushSupport() });
    if (NATIVE_PUSH) await enableNativePush(false);
    else if (link.push === 'off' && typeof Notification !== 'undefined' && Notification.permission === 'granted') await enablePush();
  } catch {
    session = null;
    set({ status: 'down' });
  }
}

/** Fetch what is waiting for this phone. Only the sealed words come back; the lock-screen line came with the push. */
export async function collect() {
  if (!session || link.status !== 'on') return [];
  const device = session.device;
  let listed: Listed[];
  try {
    listed = (await call<{ notifications: Listed[] }>('/v1/device/inbox')).notifications;
  } catch {
    set({ status: 'down' });
    return [];
  }
  const fresh: Notice[] = [];
  for (const item of listed) {
    if (!known(item.agency)) continue;
    const notice: Notice = { id: item.id, agency: item.agency, category: item.category, template: item.template, title: item.title, at: Date.parse(item.sent_at), receipt: item.receipt, sealed: { envelope: item.envelope, recipient: item.recipient, device } };
    if (receiveNotice(notice)) {
      fresh.push(notice);
      call(`/v1/device/notifications/${item.id}/ack`, { method: 'POST', body: { state: 'delivered' } }).catch(() => {});
    }
  }
  return fresh;
}

function checked(agency: AgencyId, body: Body, domains: string[]): { body: Body; removed?: string } {
  if (!body.action || allowedLink(body.action.url, domains)) return { body };
  let host = 'another site';
  try {
    host = new URL(body.action.url).hostname || host;
  } catch {}
  return { body: { title: body.title, text: body.text }, removed: host };
}

/** Open a notice with this phone’s key, check who signed it, and drop a link that leaves the sender’s own sites. */
export async function read(notice: Notice): Promise<{ body: Body; removed?: string }> {
  const domains = session?.domains[notice.agency] ?? known(notice.agency)?.domains ?? [];
  if (notice.sealed && session) {
    const key = await deviceKey();
    const context = { agency: notice.agency, recipient: notice.sealed.recipient, category: notice.category, template: notice.template, device: notice.sealed.device };
    const body = readBody(await open({ envelope: notice.sealed.envelope, context, privateKey: key.privateKey, agencyJwk: session.keys[notice.agency] }));
    call(`/v1/device/notifications/${notice.id}/ack`, { method: 'POST', body: { state: 'opened' } }).catch(() => {});
    return checked(notice.agency, body, domains);
  }
  if (!notice.acted) throw new Error('Nothing to open');
  if (!globalThis.crypto?.subtle) return checked(notice.agency, notice.acted, domains);
  const key = await deviceKey();
  if (!senders.has(notice.agency)) senders.set(notice.agency, makeSigningKey());
  const sender = await senders.get(notice.agency)!;
  const context = { agency: notice.agency, recipient: 'this-person', category: notice.category, template: notice.template, device: 'this-phone' };
  const envelope = await seal({ body: notice.acted, context, deviceJwk: key.jwk, signingJwk: sender.privateJwk });
  return checked(notice.agency, readBody(await open({ envelope, context, privateKey: key.privateKey, agencyJwk: sender.jwk })), domains);
}

/** Whether a notice can be answered from this phone: a live service, a template that takes replies and the agency's key. */
export const canReply = (notice: Notice) => !!(session && link.status === 'on' && (notice.answerAs ?? notice.sealed) && known(notice.agency)?.templates[notice.template]?.replies?.length && session.replyKeys[notice.agency]);

/**
 * Answer a notice. The words are sealed to the agency's own reply key and signed by this phone's key, so Login with
 * America carries them and cannot read or change them.
 */
export async function reply(notice: Notice, text: string) {
  const as = notice.answerAs ?? notice.sealed;
  if (!session || !as || !canReply(notice)) throw new Error('This notice does not take replies here');
  if (!known(notice.agency)?.templates[notice.template]?.replies?.includes(text)) throw new Error('Not one of this notice’s answers');
  const signer = await deviceSigner();
  const context = { agency: notice.agency, recipient: as.recipient, reply: notice.id, device: as.device };
  const envelope = await seal({ body: { text }, context, deviceJwk: session.replyKeys[notice.agency]!, signingKey: signer.privateKey });
  await call(`/v1/device/notifications/${notice.id}/reply`, { method: 'POST', body: { envelope } });
}

/**
 * Sends the documents an agency asked for, and the person's signature over its statement and every document, sealed
 * to the agency in one answer. The signature is this phone's key over `statementOf`, made only after Face ID.
 */
export async function submit(notice: Notice, docs: Doc[]) {
  const as = notice.answerAs ?? notice.sealed;
  const ask = notice.body?.ask;
  if (!session || !as || !ask || !canReply(notice) || !known(notice.agency)?.templates[notice.template]?.documents) throw new Error('This notice does not take documents here');
  if (docs.reduce((n, d) => n + d.bytes.length, 0) > MAX_BYTES) throw new Error('Too much to send at once');
  const signer = await deviceSigner();
  const signedAt = new Date().toISOString();
  const signature = signAnswer({ ask, docs, agency: notice.agency, recipient: as.recipient, notice: notice.id, signedAt, privateKey: signer.privateKey });
  const body = submission({ ask, docs, signature, signedAt, signer: as.device });
  const context = { agency: notice.agency, recipient: as.recipient, reply: notice.id, device: as.device };
  const envelope = await seal({ body, context, deviceJwk: session.replyKeys[notice.agency]!, signingKey: signer.privateKey });
  await call(`/v1/device/notifications/${notice.id}/reply`, { method: 'POST', body: { envelope } });
  return { signedAt };
}

export function report(id: string, reason: Reason) {
  if (session && link.status === 'on') call(`/v1/device/notifications/${id}/report`, { method: 'POST', body: { reason } }).catch(() => {});
}

export function saveAlerts(alerts: Alerts) {
  if (session && link.status === 'on') call('/v1/device/preferences', { method: 'PUT', body: alerts }).catch(() => {});
}

function pushSupport(): Link['push'] {
  if (NATIVE_PUSH) return 'off';
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator) || typeof PushManager === 'undefined' || typeof Notification === 'undefined') return 'unavailable';
  return Notification.permission === 'denied' ? 'blocked' : 'off';
}

function workerUrl(base: string) {
  const entry = document.querySelector<HTMLScriptElement>('script[src*="_expo/static/js/web/"]')?.src;
  const root = entry ? new URL('../../../../', entry) : new URL('./', location.href);
  return { script: `${new URL('notify-sw.js', root).href}?service=${encodeURIComponent(base)}`, scope: root.href };
}

/** Ask the browser for a push subscription and hand it to the service. Needs a tap, because browsers ask the person. */
/** The phone's own push: Apple's token for this install, handed to the service. `ask` is false when the app only
 * checks whether the person already said yes, so it never raises the question by itself. */
async function enableNativePush(ask: boolean) {
  const got = await nativePush(ask).catch(() => null);
  if (got === 'denied') return set({ push: 'blocked' });
  if (!got) return;
  try {
    await call('/v1/device/push', { method: 'PUT', body: { push: { kind: got.kind, token: got.token } } });
    set({ push: 'on' });
  } catch {
    set({ push: 'unavailable' });
  }
}

export async function enablePush() {
  if (NATIVE_PUSH) return session ? enableNativePush(true) : undefined;
  if (!session || !link.base || pushSupport() === 'unavailable') return;
  try {
    if ((await Notification.requestPermission()) !== 'granted') return set({ push: pushSupport() });
    const { script, scope } = workerUrl(link.base);
    const registration = await navigator.serviceWorker.register(script, { scope });
    await navigator.serviceWorker.ready;
    const subscription = (await registration.pushManager.getSubscription()) ?? (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: session.vapid }));
    const { endpoint, keys } = subscription.toJSON();
    await call('/v1/device/push', { method: 'PUT', body: { push: { kind: 'webpush', endpoint, keys } } });
    set({ push: 'on' });
  } catch {
    set({ push: pushSupport() === 'blocked' ? 'blocked' : 'unavailable' });
  }
}

/** Run a callback when the service worker says a push arrived, so the inbox fills without waiting for the next look. */
export function onPush(run: () => void, opened?: (id: string) => unknown) {
  if (NATIVE_PUSH) {
    let stop = () => {};
    let gone = false;
    onNativeOpen((id) => {
      if (opened) opened(id);
      else run();
    }, run).then((s) => (gone ? s() : (stop = s)));
    return () => {
      gone = true;
      stop();
    };
  }
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return () => {};
  const heard = (event: MessageEvent) => {
    if (event.data?.type === 'login-notify') run();
  };
  navigator.serviceWorker.addEventListener('message', heard);
  return () => navigator.serviceWorker.removeEventListener('message', heard);
}
