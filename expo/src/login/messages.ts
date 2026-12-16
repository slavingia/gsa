import { useSyncExternalStore } from 'react';

import { mailKeys } from './mailkeys';

import { allowedLink, b64u, kept as vault, makeKeptKey, makeSigningKey, noteDigest, open, openFile, replyContext, random, roomContext, seal, sealFile, signNote, verifyNote, type Envelope, type FileRef, type Holder, type Jwk, type Note, type SignedNote } from '../notify/envelope';

export type Offer = { service: string; account: string };
export type Words = { title: string; text: string; link: { label: string; address: string } | null; choices: string[]; dropped: string | null };
export type Sent = { id: string; text: string; state: 'sending' | 'sent' | 'received' | 'failed'; remote: string | null };
export type Card = { id: string; agency: string; from: string; line: string; at: number; thread: string | null; words: Words; replies: Sent[]; closed: boolean; unread: boolean };
export type Thread = { agency: string; from: string; cards: Card[]; last: string; unread: number; open: Card | null };
export type Member = { agency: string; from: string };
export type Said = {
  seq: number;
  at: number;
  kind: 'note';
  mine: boolean;
  sender: Member | null;
  text: string;
  choices: string[];
  facts: { label: string; value: string }[] | null;
  file: FileRef | null;
  quotes: { from: string; date: string; found: boolean } | null;
  held: boolean;
  readers: string[];
  via: boolean;
};
export type Line = Said | { seq: number; at: number; kind: 'members'; text: string } | { seq: number; at: number; kind: 'unreadable'; text: string };
export type Room = { id: string; members: Member[]; others: Member[]; lines: Line[]; unread: number; last: string };
export type Picked = { name: string; type: string; bytes: Uint8Array<ArrayBuffer> };
export type Keep = { load: () => Promise<Saved | null>; save: (saved: Saved | null) => void };
export type Saved = { base: string; account: string; device: string; token: string; box: { privateJwk?: Jwk; jwk: Jwk }; pen: { privateJwk?: Jwk; jwk: Jwk }; read?: Record<string, number> };
export type Switches = { muted: Record<string, boolean>; names: boolean };
export type Mail = { status: 'off' | 'connecting' | 'on' | 'down'; cards: Card[]; rooms: Room[]; refused: number; switches: Switches | null };
export type Call = (url: string, init: { method: string; headers: Record<string, string>; body?: string | Uint8Array<ArrayBuffer> }) => Promise<{ ok: boolean; json: () => Promise<unknown>; arrayBuffer: () => Promise<ArrayBuffer> }>;

type Listed = { id: string; agency: string; recipient: string; category: string; template: string; thread?: string; title: string; sent_at: string; envelope: Envelope };
type Named = { id: string; name: string; domains: string[]; key: Jwk; box: Jwk | null };
type Entry = { seq: number; at: string; type: 'members' | 'note'; change?: SignedNote; from?: string; via?: string; held?: boolean; sealed_to?: string[]; passed_on?: string[]; envelope?: Envelope | null };
type Listed2 = { id: string; agencies: (Named & { since: number })[]; devices: { id: string; key: Jwk; signing_key: Jwk }[]; last: number; entries?: Entry[] };

type Held = { view: Listed2; notes: Map<number, SignedNote>; digests: Set<string>; lines: Line[]; read: number; bad: Set<number> };

const NO_KEEP: Keep = { load: async () => null, save: () => {} };
const label = (field: string) => field.replace(/_/g, ' ').replace(/^./, (first) => first.toUpperCase());
const listed = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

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

export function messenger(call: Call, local: boolean, keep: Keep = NO_KEEP) {
  let mail: Mail = { status: 'off', cards: [], rooms: [], refused: 0, switches: null };
  const listeners = new Set<() => void>();
  const set = (change: Partial<Mail>) => {
    mail = { ...mail, ...change };
    listeners.forEach((listener) => listener());
  };
  let held: { base: string; account: string; device: string; token: string; agencies: Map<string, Named>; key: { privateKey: Holder; jwk: Jwk }; pen: { privateJwk: Holder; jwk: Jwk } } | null = null;
  const kept = new Map<string, Held>();
  let stored: Saved | null = null;
  let restore = false;
  let marks: Record<string, number> = {};
  const mark = (key: string, value: number) => {
    if ((marks[key] ?? 0) >= value) return;
    marks = { ...marks, [key]: value };
    if (stored) keep.save({ ...stored, read: marks });
  };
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
        const directory = await ask<{ agencies: Named[] }>(base, '/v1/directory', null);
        const agencies = new Map(directory.agencies.map((agency) => [agency.id, agency]));
        const saved = await keep.load();
        if (saved && (saved.base !== base || saved.account !== offer.account)) {
          ask(saved.base, '/v1/device', saved.token, 'DELETE').catch(() => {});
          keep.save(null);
        }
        const again = saved && saved.base === base && saved.account === offer.account ? saved : null;
        const known = again ? await ask(base, '/v1/device/threads', again.token).then(() => true, () => false) : false;
        if (again && known) {
          held = { base, account: offer.account, device: again.device, token: again.token, agencies, key: { privateKey: again.box.privateJwk ?? 'kept', jwk: again.box.jwk }, pen: { privateJwk: again.pen.privateJwk ?? 'kept', jwk: again.pen.jwk } };
          stored = again;
          restore = true;
          marks = again.read ?? {};
        } else {
          const safe = vault();
          const made = safe ? await safe.make() : null;
          const [box, pen]: [Saved['box'], Saved['pen']] = made ? [{ jwk: made.box }, { jwk: made.pen }] : [await makeKeptKey(), await makeSigningKey()];
          const enrolled = await ask<{ device_id: string; token: string }>(base, '/v1/devices', null, 'POST', { account: offer.account, key: box.jwk, signing_key: pen.jwk, language: 'en' });
          held = { base, account: offer.account, device: enrolled.device_id, token: enrolled.token, agencies, key: { privateKey: box.privateJwk ?? 'kept', jwk: box.jwk }, pen: { privateJwk: pen.privateJwk ?? 'kept', jwk: pen.jwk } };
          stored = { base, account: offer.account, device: enrolled.device_id, token: enrolled.token, box, pen };
          marks = {};
          keep.save(stored);
        }
        const prefs = await ask<Switches>(base, '/v1/device/preferences', held.token).catch(() => null);
        set({ status: 'on', switches: prefs ? { muted: prefs.muted ?? {}, names: prefs.names !== false } : null });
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
        fresh.push({ id: item.id, agency: agency.id, from: agency.name, line: item.title, at: Date.parse(item.sent_at), thread: item.thread ?? null, words: wordsOf(body, agency.domains), replies: [], closed: false, unread: Date.parse(item.sent_at) > (marks[agency.id] ?? 0) });
        ask(now.base, `/v1/device/notifications/${item.id}/ack`, now.token, 'POST', { state: 'delivered' }).catch(() => {});
      } catch {
        refused += 1;
      }
    }
    let cards = fresh.length ? [...mail.cards, ...fresh.sort((a, b) => a.at - b.at)] : mail.cards;
    try {
      const { threads } = await ask<{ threads: { id: string; state: string; replies: { id: string; state: string }[] }[] }>(now.base, '/v1/device/threads', now.token);
      const closed = new Set(threads.filter((thread) => thread.state === 'closed').map((thread) => thread.id));
      const got = new Set(threads.flatMap((thread) => thread.replies.filter((reply) => reply.state === 'received').map((reply) => reply.id)));
      const earlier = new Map(threads.map((thread) => [thread.id, thread.replies]));
      const lastOf = new Map(cards.filter((card) => card.thread).map((card) => [card.thread, card.id]));
      const next = cards.map((card) => {
        const shut = !!card.thread && closed.has(card.thread);
        const before = restore && card.thread && lastOf.get(card.thread) === card.id && !card.replies.length ? earlier.get(card.thread) ?? [] : [];
        if (before.length) return { ...card, closed: shut, replies: before.map((reply): Sent => ({ id: reply.id, text: 'Your reply. Its words went to the agency and are not kept on this phone.', state: reply.state === 'received' ? 'received' : 'sent', remote: reply.id })) };
        const replies = card.replies.map((reply) => (reply.remote && got.has(reply.remote) && reply.state === 'sent' ? { ...reply, state: 'received' as const } : reply));
        return shut !== card.closed || replies.some((reply, at) => reply !== card.replies[at]) ? { ...card, closed: shut, replies } : card;
      });
      if (next.some((card, at) => card !== cards[at])) cards = next;
      restore = false;
    } catch {}
    const rooms = await gather(now).catch(() => null);
    const changed = rooms && (rooms.length !== mail.rooms.length || rooms.some((room, at) => room !== mail.rooms[at]));
    if (cards !== mail.cards || refused || changed) set({ cards, refused: mail.refused + refused, ...(changed ? { rooms } : {}) });
  }

  const me = () => `person:${held?.device}`;
  const nameOf = (who: string) => held?.agencies.get(who.replace(/^agency:/, ''))?.name ?? 'An agency';

  async function gather(now: NonNullable<typeof held>) {
    const { rooms } = await ask<{ rooms: Listed2[] }>(now.base, '/v1/device/rooms', now.token);
    const out: Room[] = [];
    for (const listing of rooms) {
      const before = kept.get(listing.id);
      const state: Held = before ?? { view: listing, notes: new Map(), digests: new Set<string>(), lines: [], read: marks[listing.id] ?? 0, bad: new Set<number>() };
      kept.set(listing.id, state);
      const membersChanged = !before || before.view.agencies.map((a) => a.id).join() !== listing.agencies.map((a) => a.id).join();
      const last = state.lines.at(-1)?.seq ?? 0;
      if (before && listing.last === last && !membersChanged) {
        out.push(mail.rooms.find((room) => room.id === listing.id) ?? shape(listing.id));
        continue;
      }
      const full = await ask<Listed2>(now.base, `/v1/device/rooms/${listing.id}?after=${last}`, now.token);
      state.view = full;
      for (const entry of full.entries ?? []) state.lines.push(await lineOf(now, listing.id, state, entry));
      out.push(shape(listing.id));
    }
    return out;
  }

  async function lineOf(now: NonNullable<typeof held>, id: string, state: Held, entry: Entry): Promise<Line> {
    const at = Date.parse(entry.at);
    const signer = (who: string) => (who.startsWith('agency:') ? now.agencies.get(who.slice(7))?.key : state.view.devices.find((device) => `person:${device.id}` === who)?.signing_key) ?? null;
    if (entry.type === 'members') {
      const change = entry.change;
      const key = change ? signer(change.note.from) : null;
      if (!change || !key || change.note.room !== id || !(await verifyNote(change, key))) return { seq: entry.seq, at, kind: 'unreadable', text: 'A change to who is in this conversation could not be checked.' };
      const note = change.note as Note & { op: string; agency?: string; agencies?: string[] };
      const who = nameOf(note.agency ?? '');
      const text = note.op === 'create' ? `You started this conversation with ${listed((note.agencies ?? []).map(nameOf))}.` : note.op === 'add' ? `You added ${who}. It can read what is sent from here on.` : note.op === 'remove' ? `You removed ${who}. Nothing further reaches it.` : note.op === 'decline' ? `${who} declined to join this conversation.` : `${who} left this conversation.`;
      return { seq: entry.seq, at, kind: 'members', text };
    }
    if (!entry.envelope || !entry.from) return { seq: entry.seq, at, kind: 'unreadable', text: 'A message sent before this phone was set up cannot be read here.' };
    try {
      const outer = entry.via ?? entry.from;
      const [outerKey, innerKey] = [signer(outer), signer(entry.from)];
      if (!outerKey || !innerKey) throw new Error('unknown sender');
      const signed = (await open({ envelope: entry.envelope, context: roomContext({ room: id, to: me(), from: outer }), privateKey: now.key.privateKey, agencyJwk: outerKey })) as SignedNote;
      if (signed?.note?.room !== id || signed.note.from !== entry.from || !['text', 'statement', 'file'].includes(signed.note.kind) || !(await verifyNote(signed, innerKey))) throw new Error('signature');
      state.notes.set(entry.seq, signed);
      state.digests.add(await noteDigest(signed));
      const note = signed.note as Note & { text?: unknown; choices?: unknown; fields?: Record<string, unknown>; file?: FileRef; quotes?: { digest?: string; from?: string; at?: string } };
      const agency = entry.from.startsWith('agency:') ? now.agencies.get(entry.from.slice(7)) : null;
      const facts = note.kind === 'statement' && agency && note.fields ? Object.entries(note.fields).filter((pair): pair is [string, string] => typeof pair[1] === 'string').map(([field, value]) => ({ label: label(field), value: field === 'for' ? nameOf(value) : value })) : null;
      return {
        seq: entry.seq, at, kind: 'note', mine: !agency, sender: agency ? { agency: agency.id, from: agency.name } : null,
        text: typeof note.text === 'string' ? note.text : '',
        choices: agency && Array.isArray(note.choices) ? note.choices.filter((choice): choice is string => typeof choice === 'string').slice(0, 3) : [],
        facts, file: note.kind === 'file' && note.file ? note.file : null,
        quotes: note.quotes?.digest && note.quotes.from ? { from: nameOf(note.quotes.from), date: String(note.quotes.at ?? '').slice(0, 10), found: state.digests.has(note.quotes.digest) } : null,
        held: entry.held === true, readers: (entry.sealed_to ?? []).map((key) => key.slice(7)), via: !!entry.passed_on?.length,
      };
    } catch {
      state.bad.add(entry.seq);
      return { seq: entry.seq, at, kind: 'unreadable', text: 'A message could not be checked, so it is not shown.' };
    }
  }

  function shape(id: string): Room {
    const state = kept.get(id)!;
    const members = state.view.agencies.map((agency) => ({ agency: agency.id, from: agency.name }));
    const inside = new Set(members.map((member) => member.agency));
    const words = [...state.lines].reverse().find((line): line is Said => line.kind === 'note');
    return {
      id, members,
      others: [...(held?.agencies.values() ?? [])].filter((agency) => agency.box && !inside.has(agency.id) && agency.id !== 'login').map((agency) => ({ agency: agency.id, from: agency.name })),
      lines: [...state.lines],
      unread: state.lines.filter((line) => line.seq > state.read && line.kind === 'note' && !line.mine).length,
      last: words ? words.text || words.file?.name || 'A signed statement' : state.lines.at(-1)?.text ?? '',
    };
  }

  const reshape = (id: string) => set({ rooms: mail.rooms.some((room) => room.id === id) ? mail.rooms.map((room) => (room.id === id ? shape(id) : room)) : [...mail.rooms, shape(id)] });

  async function membership(id: string, op: string, rest: Record<string, unknown>) {
    return signNote({ v: 1, room: id, id: b64u(random(16)), kind: 'members', from: me(), at: new Date().toISOString(), op, ...rest }, held!.pen.privateJwk);
  }

  async function absorb(id: string, view: Listed2) {
    const now = held;
    if (!now) return;
    const state: Held = kept.get(id) ?? { view, notes: new Map(), digests: new Set<string>(), lines: [], read: 0, bad: new Set<number>() };
    kept.set(id, state);
    const full = await ask<Listed2>(now.base, `/v1/device/rooms/${id}?after=${state.lines.at(-1)?.seq ?? 0}`, now.token);
    state.view = full;
    for (const entry of full.entries ?? []) state.lines.push(await lineOf(now, id, state, entry));
    state.read = state.lines.at(-1)?.seq ?? 0;
    mark(id, state.read);
    reshape(id);
  }

  async function start(agency: string, invite: string) {
    const now = held;
    const thread = mail.cards.find((card) => card.agency === agency && card.thread)?.thread;
    if (!now || !thread) return null;
    const id = `room_${b64u(random(16))}`;
    try {
      const view = await ask<Listed2>(now.base, '/v1/device/rooms', now.token, 'POST', { thread, change: await membership(id, 'create', { agencies: [agency, invite] }) });
      await absorb(id, view);
      return id;
    } catch {
      return null;
    }
  }

  async function sealedTo(id: string, signed: SignedNote, targets: [string, Jwk][]) {
    const envelopes: Record<string, Envelope> = {};
    for (const [to, jwk] of targets) envelopes[to] = await seal({ body: signed, context: roomContext({ room: id, to, from: me() }), deviceJwk: jwk, signingJwk: held!.pen.privateJwk });
    return envelopes;
  }

  async function pass(id: string, seq: number, to?: string[]) {
    const now = held;
    const state = kept.get(id);
    const signed = state?.notes.get(seq);
    const line = state?.lines.find((each): each is Said => each.seq === seq && each.kind === 'note');
    if (!now || !state || !signed || !line) return false;
    const targets = state.view.agencies.filter((agency) => agency.box && !line.readers.includes(agency.id) && `agency:${agency.id}` !== signed.note.from && (!to || to.includes(agency.id)));
    if (!targets.length) return true;
    try {
      await ask(now.base, `/v1/device/rooms/${id}/notes/${seq}/share`, now.token, 'POST', { envelopes: await sealedTo(id, signed, targets.map((agency) => [`agency:${agency.id}`, agency.box!])) });
      state.lines = state.lines.map((each) => (each === line ? { ...line, held: false, via: true, readers: [...line.readers, ...targets.map((agency) => agency.id)] } : each));
      reshape(id);
      return true;
    } catch {
      return false;
    }
  }

  async function add(id: string, agency: string, share: number[] = []) {
    const now = held;
    if (!now) return false;
    try {
      const view = await ask<Listed2>(now.base, `/v1/device/rooms/${id}/members`, now.token, 'POST', { change: await membership(id, 'add', { agency }) });
      await absorb(id, view);
      for (const seq of share) await pass(id, seq, [agency]);
      return true;
    } catch {
      return false;
    }
  }

  async function remove(id: string, agency: string) {
    const now = held;
    if (!now) return false;
    try {
      const view = await ask<Listed2>(now.base, `/v1/device/rooms/${id}/members`, now.token, 'POST', { change: await membership(id, 'remove', { agency }) });
      await absorb(id, view);
      return true;
    } catch {
      return false;
    }
  }

  async function write(id: string, content: { text?: string; file?: FileRef; blob?: string }) {
    const now = held;
    const state = kept.get(id);
    if (!now || !state) return false;
    try {
      const signed = await signNote({ v: 1, room: id, id: b64u(random(16)), kind: content.file ? 'file' : 'text', from: me(), at: new Date().toISOString(), text: content.text?.trim().slice(0, 1000), file: content.file }, now.pen.privateJwk);
      const targets: [string, Jwk][] = [...state.view.devices.map((device): [string, Jwk] => [`person:${device.id}`, device.key]), ...state.view.agencies.filter((agency) => agency.box).map((agency): [string, Jwk] => [`agency:${agency.id}`, agency.box!])];
      await ask(now.base, `/v1/device/rooms/${id}/notes`, now.token, 'POST', { envelopes: await sealedTo(id, signed, targets), blob: content.blob });
      await absorb(id, state.view);
      return true;
    } catch {
      return false;
    }
  }

  async function attach(id: string, picked: Picked) {
    const now = held;
    if (!now || picked.bytes.byteLength > 1048576) return false;
    try {
      const sealed = await sealFile(picked.bytes);
      const response = await call(`${now.base}/v1/device/rooms/${id}/files`, { method: 'POST', headers: { authorization: `Bearer ${now.token}`, 'content-type': 'application/octet-stream' }, body: sealed.ct });
      if (!response.ok) return false;
      const { blob } = (await response.json()) as { blob: string };
      return write(id, { file: { name: picked.name.slice(0, 120), type: picked.type || 'application/octet-stream', size: sealed.size, sha256: sealed.sha256, blob, lock: sealed.lock }, blob });
    } catch {
      return false;
    }
  }

  async function fetchFile(id: string, file: FileRef): Promise<Picked | null> {
    const now = held;
    if (!now) return null;
    try {
      const response = await call(`${now.base}/v1/device/rooms/${id}/files/${file.blob}`, { method: 'GET', headers: { authorization: `Bearer ${now.token}` } });
      if (!response.ok) return null;
      return { name: file.name, type: file.type, bytes: await openFile(file, new Uint8Array(await response.arrayBuffer())) };
    } catch {
      return null;
    }
  }

  function candidates(agency: string) {
    return [...(held?.agencies.values() ?? [])].filter((each) => each.box && each.id !== agency && each.id !== 'login').map((each) => ({ agency: each.id, from: each.name }));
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
    const state = kept.get(agency);
    if (state) {
      state.read = state.lines.at(-1)?.seq ?? 0;
      mark(agency, state.read);
      if (mail.rooms.find((room) => room.id === agency)?.unread) reshape(agency);
      return;
    }
    mark(agency, Math.max(0, ...mail.cards.filter((card) => card.agency === agency).map((card) => card.at)));
    if (mail.cards.some((card) => card.agency === agency && card.unread)) set({ cards: mail.cards.map((card) => (card.agency === agency && card.unread ? { ...card, unread: false } : card)) });
  }

  function leave(forget = false) {
    held = null;
    seen.clear();
    addressed.clear();
    kept.clear();
    if (forget && stored) {
      ask(stored.base, '/v1/device', stored.token, 'DELETE').catch(() => {});
      keep.save(null);
      stored = null;
    }
    set({ status: 'off', cards: [], rooms: [], refused: 0, switches: null });
  }

  async function quiet(agency: string, muted: boolean) {
    const now = held;
    if (!now || agency === 'login') return false;
    try {
      const prefs = await ask<Switches>(now.base, '/v1/device/preferences', now.token, 'PUT', { muted: { [agency]: muted } });
      set({ switches: { muted: prefs.muted ?? {}, names: prefs.names !== false } });
      return true;
    } catch {
      return false;
    }
  }

  async function push(to: { kind: 'apns' | 'fcm'; token: string } | null) {
    const now = held;
    if (!now) return false;
    return ask(now.base, '/v1/device/push', now.token, 'PUT', { push: to }).then(() => true, () => false);
  }

  function locate(notice: string) {
    const card = mail.cards.find((each) => each.id === notice);
    if (card) return card.agency;
    return mail.rooms.find((room) => notice.startsWith(`${room.id}.`))?.id ?? null;
  }

  return {
    quiet,
    push,
    locate,
    join,
    collect,
    reply,
    seen: read,
    leave,
    start,
    add,
    remove,
    pass,
    write,
    attach,
    fetchFile,
    candidates,
    now: () => mail,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export type Messenger = ReturnType<typeof messenger>;

const viaFetch: Call = (url, init) => fetch(url, { ...init, cache: 'no-store' });

export const mail = messenger(viaFetch, process.env.EXPO_PUBLIC_LOGIN_ALLOW_LOCAL === '1', mailKeys);

export const useMail = () => useSyncExternalStore(mail.subscribe, mail.now, mail.now);
