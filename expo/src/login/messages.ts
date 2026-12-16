import { useSyncExternalStore } from 'react';

import { allowedLink, makeDeviceKey, makeSigningKey, open, replyContext, seal, type Envelope, type Jwk } from '../notify/envelope';

export type Offer = { service: string; account: string };
export type Words = { title: string; text: string; link: { label: string; address: string } | null; choices: string[]; dropped: string | null };
export type Sent = { id: string; text: string; state: 'sending' | 'sent' | 'received' | 'failed'; remote: string | null };
export type Card = { id: string; agency: string; from: string; line: string; at: number; thread: string | null; words: Words; replies: Sent[]; closed: boolean; unread: boolean };
export type Thread = { agency: string; from: string; cards: Card[]; last: string; unread: number; open: Card | null };
export type Mail = { status: 'off' | 'connecting' | 'on' | 'down'; cards: Card[]; refused: number };
export type Call = (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;

type Listed = { id: string; agency: string; recipient: string; category: string; template: string; thread?: string; title: string; sent_at: string; envelope: Envelope };
type Named = { id: string; name: string; domains: string[]; key: Jwk; box: Jwk | null };

const LOCAL = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/;

export function usable(service: string, local: boolean) {
  try {
    const { origin, protocol } = new URL(service);
    return protocol === 'https:' || (local && LOCAL.test(origin)) ? origin : null;
  } catch {
    return null;
  }
}

export function wordsOf(value: unknown, domains: string[]): Words {
  const said = (value ?? {}) as { title?: unknown; text?: unknown; action?: { label?: unknown; url?: unknown }; choices?: unknown };
  const action = said.action && typeof said.action.label === 'string' && typeof said.action.url === 'string' ? { label: said.action.label, url: said.action.url } : null;
  const kept = action && allowedLink(action.url, domains);
  let host: string | null = null;
  if (action && !kept) {
    try {
      host = new URL(action.url).hostname || 'another site';
    } catch {
      host = 'another site';
    }
  }
  return {
    title: typeof said.title === 'string' ? said.title : '',
    text: typeof said.text === 'string' ? said.text : '',
    link: action && kept ? { label: action.label, address: action.url.replace(/^https:\/\//, '') } : null,
    choices: Array.isArray(said.choices) ? said.choices.filter((choice): choice is string => typeof choice === 'string').slice(0, 6) : [],
    dropped: host,
  };
}

export function threadsOf(cards: Card[]): Thread[] {
  const threads = new Map<string, Thread>();
  for (const card of cards) {
    const thread = threads.get(card.agency) ?? { agency: card.agency, from: card.from, cards: [], last: '', unread: 0, open: null };
    thread.cards.push(card);
    thread.last = card.replies.at(-1)?.text ?? (card.words.title || card.line);
    thread.unread += card.unread ? 1 : 0;
    if (card.thread && !card.closed) thread.open = card;
    threads.set(card.agency, thread);
  }
  return [...threads.values()].sort((a, b) => (b.cards.at(-1)?.at ?? 0) - (a.cards.at(-1)?.at ?? 0));
}

export function messenger(call: Call, local: boolean) {
  let mail: Mail = { status: 'off', cards: [], refused: 0 };
  const listeners = new Set<() => void>();
  const set = (change: Partial<Mail>) => {
    mail = { ...mail, ...change };
    listeners.forEach((listener) => listener());
  };
  let held: { base: string; account: string; device: string; token: string; agencies: Map<string, Named>; key: Awaited<ReturnType<typeof makeDeviceKey>>; pen: Awaited<ReturnType<typeof makeSigningKey>> } | null = null;
  const addressed = new Map<string, string>();
  const seen = new Set<string>();
  let joining: Promise<void> | null = null;

  async function ask<T>(base: string, path: string, token: string | null, method = 'GET', body?: unknown): Promise<T> {
    const response = await call(base + path, { method, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body === undefined ? {} : { 'content-type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body) });
    if (!response.ok) throw new Error('refused');
    return (await response.json()) as T;
  }

  async function join(offer: Offer | null) {
    const base = offer ? usable(offer.service, local) : null;
    if (!offer || !base) return;
    if (held?.base === base && held.account === offer.account) return;
    if (joining) return joining;
    set({ status: 'connecting' });
    joining = (async () => {
      try {
        const [key, pen] = [await makeDeviceKey(), await makeSigningKey()];
        const directory = await ask<{ agencies: Named[] }>(base, '/v1/directory', null);
        const enrolled = await ask<{ device_id: string; token: string }>(base, '/v1/devices', null, 'POST', { account: offer.account, key: key.jwk, signing_key: pen.jwk, language: 'en' });
        held = { base, account: offer.account, device: enrolled.device_id, token: enrolled.token, agencies: new Map(directory.agencies.map((agency) => [agency.id, agency])), key, pen };
        set({ status: 'on' });
      } catch {
        held = null;
        set({ status: 'down' });
      } finally {
        joining = null;
      }
    })();
    return joining;
  }

  async function collect() {
    const now = held;
    if (!now) return;
    let listed: Listed[];
    try {
      listed = (await ask<{ notifications: Listed[] }>(now.base, '/v1/device/inbox', now.token)).notifications;
    } catch {
      return set({ status: 'down' });
    }
    const fresh: Card[] = [];
    let refused = 0;
    for (const item of listed) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      const agency = now.agencies.get(item.agency);
      try {
        if (!agency) throw new Error('unknown sender');
        const body = await open({ envelope: item.envelope, context: { agency: item.agency, recipient: item.recipient, category: item.category, template: item.template, device: now.device, thread: item.thread }, privateKey: now.key.privateKey, agencyJwk: agency.key });
        if (item.thread) addressed.set(item.thread, item.recipient);
        fresh.push({ id: item.id, agency: agency.id, from: agency.name, line: item.title, at: Date.parse(item.sent_at), thread: item.thread ?? null, words: wordsOf(body, agency.domains), replies: [], closed: false, unread: true });
        ask(now.base, `/v1/device/notifications/${item.id}/ack`, now.token, 'POST', { state: 'opened' }).catch(() => {});
      } catch {
        refused += 1;
      }
    }
    let cards = fresh.length ? [...mail.cards, ...fresh.sort((a, b) => a.at - b.at)] : mail.cards;
    try {
      const { threads } = await ask<{ threads: { id: string; state: string; replies: { id: string; state: string }[] }[] }>(now.base, '/v1/device/threads', now.token);
      const closed = new Set(threads.filter((thread) => thread.state === 'closed').map((thread) => thread.id));
      const got = new Set(threads.flatMap((thread) => thread.replies.filter((reply) => reply.state === 'received').map((reply) => reply.id)));
      const next = cards.map((card) => {
        const shut = !!card.thread && closed.has(card.thread);
        const replies = card.replies.map((reply) => (reply.remote && got.has(reply.remote) && reply.state === 'sent' ? { ...reply, state: 'received' as const } : reply));
        return shut !== card.closed || replies.some((reply, at) => reply !== card.replies[at]) ? { ...card, closed: shut, replies } : card;
      });
      if (next.some((card, at) => card !== cards[at])) cards = next;
    } catch {}
    if (cards !== mail.cards || refused) set({ cards, refused: mail.refused + refused });
  }

  async function reply(id: string, text: string) {
    const now = held;
    const card = mail.cards.find((candidate) => candidate.id === id);
    const words = text.trim().slice(0, 1000);
    if (!now || !card?.thread || card.closed || !words) return;
    const mine: Sent = { id: `${id}-${card.replies.length + 1}`, text: words, state: 'sending', remote: null };
    const change = (state: Sent['state'], remote: string | null = null) => set({ cards: mail.cards.map((each) => (each.id === id ? { ...each, replies: each.replies.map((sent) => (sent.id === mine.id ? { ...sent, state, remote } : sent)) } : each)) });
    set({ cards: mail.cards.map((each) => (each.id === id ? { ...each, replies: [...each.replies, mine] } : each)) });
    try {
      const box = now.agencies.get(card.agency)?.box;
      const recipient = addressed.get(card.thread);
      if (!box || !recipient) throw new Error('nowhere');
      const envelope = await seal({ body: { text: words, n: card.replies.length + 1 }, context: replyContext({ agency: card.agency, recipient, device: now.device, thread: card.thread }), deviceJwk: box, signingJwk: now.pen.privateJwk });
      const sent = await ask<{ id: string }>(now.base, `/v1/device/threads/${card.thread}/replies`, now.token, 'POST', { envelope });
      change('sent', sent.id);
    } catch {
      change('failed');
    }
  }

  function read(agency: string) {
    if (mail.cards.some((card) => card.agency === agency && card.unread)) set({ cards: mail.cards.map((card) => (card.agency === agency && card.unread ? { ...card, unread: false } : card)) });
  }

  function leave() {
    const now = held;
    held = null;
    seen.clear();
    addressed.clear();
    if (now) ask(now.base, '/v1/device', now.token, 'DELETE').catch(() => {});
    set({ status: 'off', cards: [], refused: 0 });
  }

  return {
    join,
    collect,
    reply,
    seen: read,
    leave,
    now: () => mail,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

const viaFetch: Call = (url, init) => fetch(url, { ...init, cache: 'no-store' });

export const mail = messenger(viaFetch, process.env.EXPO_PUBLIC_LOGIN_ALLOW_LOCAL === '1');

export const useMail = () => useSyncExternalStore(mail.subscribe, mail.now, mail.now);
