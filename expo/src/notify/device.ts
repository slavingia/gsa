import { useSyncExternalStore } from 'react';

import { changeReply, closeThread, receiveNotice, walletNow } from '../store';
import { agency as known, readBody, type Agency, type AgencyId, type Body, type Category } from './directory';
import { allowedLink, makeBoxKey, makeDeviceKey, makeSigningKey, open, replyContext, seal, type Envelope, type Jwk } from './envelope';
import type { Alerts, Notice, Reason } from './model';

export type Link = {
  /** off: no service was named, so deliveries are acted. down: one was named and cannot be reached. */
  status: 'off' | 'connecting' | 'on' | 'down';
  push: 'off' | 'on' | 'blocked' | 'unavailable';
  base: string | null;
};

type Listed = { id: string; agency: AgencyId; recipient: string; category: Category; template: string; thread?: string; title: string; receipt: boolean; sent_at: string; envelope: Envelope };

const named = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('notify');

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
let penPair: ReturnType<typeof makeSigningKey> | null = null;
const pen = () => (penPair ??= makeSigningKey());
const senders = new Map<string, ReturnType<typeof makeSigningKey>>();
const boxes = new Map<string, ReturnType<typeof makeBoxKey>>();
const addressed = new Map<string, string>();
let session: { account: string; device: string; token: string; vapid: string; keys: Record<string, Jwk>; boxes: Record<string, Jwk | null>; domains: Record<string, string[]> } | null = null;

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
    const directory = await call<{ agencies: (Agency & { key: Jwk; box: Jwk | null })[] }>('/v1/directory');
    const key = await deviceKey();
    const enrolled = await call<{ device_id: string; token: string; vapid_key: string }>('/v1/devices', { method: 'POST', body: { account, key: key.jwk, signing_key: (await pen()).jwk, language: 'en' } });
    session = {
      account,
      device: enrolled.device_id,
      token: enrolled.token,
      vapid: enrolled.vapid_key,
      keys: Object.fromEntries(directory.agencies.map((a) => [a.id, a.key])),
      boxes: Object.fromEntries(directory.agencies.map((a) => [a.id, a.box])),
      domains: Object.fromEntries(directory.agencies.map((a) => [a.id, a.domains])),
    };
    set({ status: 'on', push: pushSupport() });
    if (link.push === 'off' && typeof Notification !== 'undefined' && Notification.permission === 'granted') await enablePush();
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
    if (item.thread) addressed.set(item.thread, item.recipient);
    const notice: Notice = { id: item.id, agency: item.agency, category: item.category, template: item.template, title: item.title, at: Date.parse(item.sent_at), receipt: item.receipt, thread: item.thread, sealed: { envelope: item.envelope, recipient: item.recipient, device } };
    if (receiveNotice(notice)) {
      fresh.push(notice);
      call(`/v1/device/notifications/${item.id}/ack`, { method: 'POST', body: { state: 'delivered' } }).catch(() => {});
    }
  }
  follow().catch(() => {});
  return fresh;
}

async function follow() {
  const { threads } = await call<{ threads: { id: string; state: string; replies: { id: string; state: string }[] }[] }>('/v1/device/threads');
  const mine = walletNow().replies;
  for (const thread of threads) {
    if (thread.state === 'closed') closeThread(thread.id);
    for (const reply of thread.replies) {
      const local = mine.find((r) => r.remote === reply.id);
      if (local && reply.state === 'received') changeReply(local.id, { state: 'received' });
    }
  }
}

export const connected = () => !!session && link.status === 'on';

export async function sendReply({ agency, thread, text, n }: { agency: AgencyId; thread: string; text: string; n: number }): Promise<string | null> {
  const signer = await pen();
  const body = { text, n };
  if (session && link.status === 'on') {
    const box = session.boxes[agency];
    const recipient = addressed.get(thread);
    if (!box || !recipient) throw new Error('Nowhere to send a reply');
    const envelope = await seal({ body, context: replyContext({ agency, recipient, device: session.device, thread }), deviceJwk: box, signingJwk: signer.privateJwk });
    return (await call<{ id: string }>(`/v1/device/threads/${thread}/replies`, { method: 'POST', body: { envelope } })).id;
  }
  if (!globalThis.crypto?.subtle) return null;
  if (!boxes.has(agency)) boxes.set(agency, makeBoxKey());
  const box = await boxes.get(agency)!;
  const context = replyContext({ agency, recipient: 'this-person', device: 'this-phone', thread });
  const envelope = await seal({ body, context, deviceJwk: box.jwk, signingJwk: signer.privateJwk });
  await open({ envelope, context, privateKey: box.privateKey, agencyJwk: signer.jwk });
  return null;
}

function checked(agency: AgencyId, body: Body, domains: string[]): { body: Body; removed?: string } {
  if (!body.action || allowedLink(body.action.url, domains)) return { body };
  let host = 'another site';
  try {
    host = new URL(body.action.url).hostname || host;
  } catch {}
  return { body: { title: body.title, text: body.text, choices: body.choices }, removed: host };
}

/** Open a notice with this phone’s key, check who signed it, and drop a link that leaves the sender’s own sites. */
export async function read(notice: Notice): Promise<{ body: Body; removed?: string }> {
  const domains = session?.domains[notice.agency] ?? known(notice.agency)?.domains ?? [];
  if (notice.sealed && session) {
    const key = await deviceKey();
    const context = { agency: notice.agency, recipient: notice.sealed.recipient, category: notice.category, template: notice.template, device: notice.sealed.device, thread: notice.thread };
    const body = readBody(await open({ envelope: notice.sealed.envelope, context, privateKey: key.privateKey, agencyJwk: session.keys[notice.agency] }));
    call(`/v1/device/notifications/${notice.id}/ack`, { method: 'POST', body: { state: 'opened' } }).catch(() => {});
    return checked(notice.agency, body, domains);
  }
  if (!notice.acted) throw new Error('Nothing to open');
  if (!globalThis.crypto?.subtle) return checked(notice.agency, notice.acted, domains);
  const key = await deviceKey();
  if (!senders.has(notice.agency)) senders.set(notice.agency, makeSigningKey());
  const sender = await senders.get(notice.agency)!;
  const context = { agency: notice.agency, recipient: 'this-person', category: notice.category, template: notice.template, device: 'this-phone', thread: notice.thread };
  const envelope = await seal({ body: notice.acted, context, deviceJwk: key.jwk, signingJwk: sender.privateJwk });
  return checked(notice.agency, readBody(await open({ envelope, context, privateKey: key.privateKey, agencyJwk: sender.jwk })), domains);
}

export function report(id: string, reason: Reason) {
  if (session && link.status === 'on') call(`/v1/device/notifications/${id}/report`, { method: 'POST', body: { reason } }).catch(() => {});
}

export function saveAlerts(alerts: Alerts) {
  if (session && link.status === 'on') call('/v1/device/preferences', { method: 'PUT', body: alerts }).catch(() => {});
}

function pushSupport(): Link['push'] {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator) || typeof PushManager === 'undefined' || typeof Notification === 'undefined') return 'unavailable';
  return Notification.permission === 'denied' ? 'blocked' : 'off';
}

function workerUrl(base: string) {
  const entry = document.querySelector<HTMLScriptElement>('script[src*="_expo/static/js/web/"]')?.src;
  const root = entry ? new URL('../../../../', entry) : new URL('./', location.href);
  return { script: `${new URL('notify-sw.js', root).href}?service=${encodeURIComponent(base)}`, scope: root.href };
}

/** Ask the browser for a push subscription and hand it to the service. Needs a tap, because browsers ask the person. */
export async function enablePush() {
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
export function onPush(run: () => void) {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return () => {};
  const heard = (event: MessageEvent) => {
    if (event.data?.type === 'login-notify') run();
  };
  navigator.serviceWorker.addEventListener('message', heard);
  return () => navigator.serviceWorker.removeEventListener('message', heard);
}
