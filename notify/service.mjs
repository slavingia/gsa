import { createHash, createHmac, createPublicKey, randomBytes, randomUUID, timingSafeEqual, verify } from 'node:crypto';

import { ACCOUNTS, AGENCIES, PLAINTEXT_FIELDS, QUOTAS, THREADS } from './directory.mjs';
import { publicJwk, replyContext, signedBy, unb64u } from './envelope.mjs';

export class Refused extends Error {
  constructor(status, code, message, extra) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

const DAY = 86400000;
const OPEN = ['accepted', 'scheduled'];
const sha = (s) => createHash('sha256').update(s).digest('hex');
const iso = (ms) => new Date(ms).toISOString();

export const DEFAULT_PREFS = () => ({
  names: true,
  agencies: {},
  muted: {},
  receipts: false,
  categories: { security: true, action_required: true, status: true, general: true },
  quiet: { on: false, start: '21:00', end: '07:00', zone: 'America/Denver' },
});

export function inQuietHours(quiet, at) {
  if (!quiet?.on) return false;
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: quiet.zone, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(at));
  const minutes = (s) => Number(s.slice(0, 2)) % 24 * 60 + Number(s.slice(3, 5));
  const now = minutes(parts);
  const start = minutes(quiet.start);
  const end = minutes(quiet.end);
  return start <= end ? now >= start && now < end : now >= start || now < end;
}

function checkEnvelope(e) {
  const sized = (s, n) => typeof s === 'string' && unb64u(s).length === n;
  if (!e || e.v !== 1 || !sized(e.epk, 65) || !sized(e.salt, 16) || !sized(e.iv, 12) || !sized(e.sig, 64) || typeof e.ct !== 'string' || e.ct.length < 24 || e.ct.length > 6000) {
    throw new Refused(400, 'bad_envelope', 'Each envelope needs v, epk, salt, iv, ct and sig as the envelope format describes, with at most 4 KB of ciphertext');
  }
  return { v: 1, epk: e.epk, salt: e.salt, iv: e.iv, ct: e.ct, sig: e.sig };
}

export class Service {
  constructor({ keys, boxes = {}, secret, now = Date.now, push = async () => ({ ok: false }), webhook = async () => {}, audit = () => {}, audience = 'login-notify', quotas = QUOTAS, perMinute = 120 }) {
    Object.assign(this, { secret, now, push, webhook, sink: audit, audience, quotas, perMinute });
    this.agencies = new Map(AGENCIES.map((a) => [a.id, { ...a, key: keys[a.id] ? publicJwk(keys[a.id]) : null, box: boxes[a.id] ? publicJwk(boxes[a.id]) : null, webhook: null }]));
    this.accounts = new Map(ACCOUNTS.map((a) => [a.id, a]));
    this.subs = new Map();
    for (const a of AGENCIES) for (const p of ACCOUNTS) this.subs.set(`${a.id}\n${this.sub(a.id, p.id)}`, p.id);
    this.devices = new Map();
    this.prefs = new Map();
    this.notices = new Map();
    this.threads = new Map();
    this.replies = new Map();
    this.idempotency = new Map();
    this.reports = [];
    this.seen = new Map();
    this.rate = new Map();
    this.chain = '0'.repeat(64);
    this.entries = [];
  }

  sub(agency, account) {
    const h = createHmac('sha256', this.secret).update(`${agency}\n${account}`).digest('hex');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
  }

  record(actor, action, fields = {}) {
    const entry = { seq: this.entries.length + 1, at: iso(this.now()), actor, action, ...fields, prev: this.chain };
    entry.hash = this.chain = sha(JSON.stringify(entry));
    this.entries.push(entry);
    this.sink(entry);
    return entry;
  }

  prefsOf(account) {
    if (!this.prefs.has(account)) this.prefs.set(account, DEFAULT_PREFS());
    return this.prefs.get(account);
  }

  directory() {
    return [...this.agencies.values()].map(({ id, name, domains, templates, key, box }) => ({ id, name, domains, templates, key, box }));
  }

  authenticate(header) {
    const token = /^Bearer (\S+)$/.exec(header ?? '')?.[1];
    const parts = token?.split('.') ?? [];
    if (parts.length !== 3) throw new Refused(401, 'no_assertion', 'Send Authorization: Bearer with a JWT signed by the key registered for your integration');
    let head, claims;
    try {
      head = JSON.parse(Buffer.from(parts[0], 'base64url'));
      claims = JSON.parse(Buffer.from(parts[1], 'base64url'));
    } catch {
      throw new Refused(401, 'bad_assertion', 'The assertion is not a JWT');
    }
    const agency = this.agencies.get(claims.iss);
    if (!agency?.key || head.alg !== 'ES256' || claims.sub !== claims.iss) throw new Refused(401, 'unknown_issuer', 'No onboarded agency has this issuer');
    const good = verify('sha256', Buffer.from(`${parts[0]}.${parts[1]}`), { key: createPublicKey({ key: agency.key, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }, Buffer.from(parts[2], 'base64url'));
    const now = Math.floor(this.now() / 1000);
    if (!good) throw new Refused(401, 'bad_signature', 'The assertion is not signed by the registered key');
    if (claims.aud !== this.audience) throw new Refused(401, 'bad_audience', `The assertion must name ${this.audience} as its audience`);
    if (typeof claims.exp !== 'number' || claims.exp <= now || claims.exp > now + 300) throw new Refused(401, 'bad_expiry', 'The assertion must expire within five minutes');
    if (typeof claims.jti !== 'string' || claims.jti.length < 16) throw new Refused(401, 'bad_jti', 'The assertion needs a jti of at least 16 characters');
    for (const [jti, exp] of this.seen) if (exp <= now) this.seen.delete(jti);
    const once = `${agency.id}\n${claims.jti}`;
    if (this.seen.has(once)) throw new Refused(401, 'replayed', 'This assertion was already used');
    this.seen.set(once, claims.exp);
    const minute = Math.floor(this.now() / 60000);
    const used = this.rate.get(agency.id);
    const count = used?.minute === minute ? used.count + 1 : 1;
    this.rate.set(agency.id, { minute, count });
    if (count > this.perMinute) throw new Refused(429, 'rate_limited', 'Too many requests this minute', { retry_after: 60 - Math.floor((this.now() % 60000) / 1000) });
    return agency;
  }

  accountFor(agency, recipient) {
    const account = this.subs.get(`${agency.id}\n${recipient}`);
    if (!account) throw new Refused(404, 'unknown_recipient', 'No one has signed in to this agency with that identifier');
    return account;
  }

  reachable(agency, account) {
    if (this.prefsOf(account).agencies[agency.id] === false) return [];
    return [...this.devices.values()].filter((d) => d.account === account);
  }

  recipientKeys(agency, recipient) {
    const account = this.accountFor(agency, recipient);
    return { recipient, devices: this.reachable(agency, account).map((d) => ({ id: d.id, key: d.key, ...(d.signing ? { signing_key: d.signing } : {}) })) };
  }

  once(agency, idempotencyKey, request, again, make) {
    if (typeof idempotencyKey !== 'string' || idempotencyKey.length < 8 || idempotencyKey.length > 128) throw new Refused(400, 'no_idempotency_key', 'Send an Idempotency-Key header of 8 to 128 characters');
    if (!request || typeof request !== 'object') throw new Refused(400, 'bad_request', 'Send a JSON object');
    const plain = PLAINTEXT_FIELDS.find((f) => f in request);
    if (plain) throw new Refused(400, 'plaintext_refused', `Leave out "${plain}". The words a person reads are encrypted to their phone in envelopes, and the lock screen shows your registered template`);
    const fingerprint = sha(JSON.stringify(request));
    const key = `${agency.id}\n${idempotencyKey}`;
    const before = this.idempotency.get(key);
    if (before) {
      if (before.fingerprint !== fingerprint) throw new Refused(422, 'idempotency_mismatch', 'This Idempotency-Key was used for a different request');
      return { ...again(before.id), replayed: true };
    }
    const id = make();
    this.idempotency.set(key, { fingerprint, id });
    return again(id);
  }

  send(agency, idempotencyKey, request) {
    return this.once(agency, idempotencyKey, request, (id) => this.view(this.notices.get(id)), () => this.accept(agency, request));
  }

  accept(agency, request) {
    const template = agency.templates[request.template];
    if (!template) throw new Refused(400, 'unknown_template', `Register the template first. Yours are: ${Object.keys(agency.templates).join(', ')}`);
    const account = this.accountFor(agency, request.recipient);
    const thread = request.thread === undefined ? null : this.ownedThread(agency, request.thread);
    if (thread && thread.recipient !== request.recipient) throw new Refused(400, 'wrong_recipient', 'This conversation is with someone else');
    if (thread && thread.state !== 'open') throw new Refused(409, 'thread_closed', 'This conversation is closed. Open a new one');
    if (thread && request.send_at !== undefined) throw new Refused(400, 'bad_send_at', 'A message in a conversation is sent now');
    const answering = thread?.awaiting === true;
    const now = this.now();
    const sendAt = request.send_at === undefined ? now : Date.parse(request.send_at);
    if (Number.isNaN(sendAt) || sendAt > now + 30 * DAY) throw new Refused(400, 'bad_send_at', 'send_at must be a time within 30 days');
    const start = Math.max(now, sendAt);
    const expiresAt = request.expires_at === undefined ? start + 7 * DAY : Date.parse(request.expires_at);
    if (Number.isNaN(expiresAt) || expiresAt <= start || expiresAt > start + 30 * DAY) throw new Refused(400, 'bad_expires_at', 'expires_at must be after send_at and within 30 days of it');
    if (request.reference !== undefined && !/^[A-Za-z0-9._-]{1,64}$/.test(request.reference)) throw new Refused(400, 'bad_reference', 'reference is up to 64 letters, digits, dots, dashes or underscores, and must not identify the person');
    if (!request.envelopes || typeof request.envelopes !== 'object' || Array.isArray(request.envelopes)) throw new Refused(400, 'no_envelopes', 'Send envelopes: one per device id from the recipient’s keys. Send {} when there are none');
    const envelopes = {};
    for (const [device, envelope] of Object.entries(request.envelopes)) {
      if (this.devices.get(device)?.account === account) envelopes[device] = checkEnvelope(envelope);
    }
    const day = Math.floor(now / DAY);
    const sent = [...this.notices.values()].filter((n) => n.agency === agency.id && n.account === account && n.category === template.category && Math.floor(n.created / DAY) === day && n.state !== 'cancelled' && !n.answering).length;
    if (!answering && sent >= this.quotas[template.category]) throw new Refused(429, 'quota', `One person gets at most ${this.quotas[template.category]} ${template.category} notifications a day from one agency`, { retry_after: Math.ceil(((day + 1) * DAY - now) / 1000) });
    const notice = {
      id: `ntf_${randomUUID().replaceAll('-', '')}`,
      agency: agency.id, account, recipient: request.recipient, template: request.template, category: template.category,
      receipt: thread ? this.prefsOf(account).receipts === true : template.receipt === true, thread: thread?.id, answering,
      reference: request.reference, created: now, sendAt: start, expiresAt, envelopes, state: sendAt > now ? 'scheduled' : 'accepted', events: [], pushed: {},
    };
    notice.events.push({ state: notice.state, at: now });
    this.notices.set(notice.id, notice);
    if (thread) {
      thread.awaiting = false;
      thread.touched = now;
      thread.messages.push({ id: notice.id, from: 'agency', at: now });
    }
    this.record(`agency:${agency.id}`, 'send', this.facts(notice));
    return notice.id;
  }

  facts(n) {
    return { notification: n.id, thread: n.thread, agency: n.agency, recipient: n.recipient, template: n.template, category: n.category, state: n.state, bytes: Object.values(n.envelopes).reduce((sum, e) => sum + e.ct.length, 0) };
  }

  view(n) {
    const shown = (state) => (state === 'opened' && !n.receipt ? 'delivered' : state);
    const events = [];
    for (const e of n.events) {
      const state = shown(e.state);
      if (events.at(-1)?.state !== state) events.push({ state, at: iso(e.at) });
    }
    return { id: n.id, state: shown(n.state), recipient: n.recipient, template: n.template, category: n.category, thread: n.thread, reference: n.reference, created_at: iso(n.created), send_at: iso(n.sendAt), expires_at: iso(n.expiresAt), events };
  }

  owned(agency, id) {
    const notice = this.notices.get(id);
    if (!notice || notice.agency !== agency.id) throw new Refused(404, 'not_found', 'No notification of yours has this id');
    return notice;
  }

  status(agency, id) {
    return this.view(this.owned(agency, id));
  }

  cancel(agency, id) {
    const notice = this.owned(agency, id);
    if (!OPEN.includes(notice.state)) throw new Refused(409, 'too_late', `A notification that is ${this.view(notice).state} cannot be cancelled`);
    this.move(notice, 'cancelled', `agency:${agency.id}`);
    return this.view(notice);
  }

  list(agency, { state, reference, limit = 50 } = {}) {
    return [...this.notices.values()].filter((n) => n.agency === agency.id).map((n) => this.view(n)).filter((v) => (!state || v.state === state) && (!reference || v.reference === reference)).slice(-Math.min(Number(limit) || 50, 200));
  }

  setWebhook(agency, url) {
    if (url !== null) {
      let parsed;
      try {
        parsed = new URL(url);
      } catch {
        throw new Refused(400, 'bad_webhook', 'The webhook must be an https URL');
      }
      const local = parsed.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(parsed.hostname);
      if (parsed.protocol !== 'https:' && !local) throw new Refused(400, 'bad_webhook', 'The webhook must be an https URL');
    }
    agency.webhook = url;
    agency.webhookSecret = url ? randomBytes(24).toString('base64url') : null;
    this.record(`agency:${agency.id}`, 'webhook', { agency: agency.id, set: !!url });
    return { url, secret: agency.webhookSecret };
  }

  reportsFor(agency) {
    const byTemplate = {};
    for (const r of this.reports) if (r.agency === agency.id) byTemplate[r.template] = (byTemplate[r.template] ?? 0) + 1;
    return { reports: Object.entries(byTemplate).map(([template, count]) => ({ template, count })) };
  }

  auditFor(agency) {
    return this.entries.filter((e) => e.agency === agency.id).map(({ seq, at, actor, action, notification, thread, reply, template, category, state, hash }) => ({ seq, at, actor: actor.startsWith('device:') ? 'recipient' : actor, action, notification, thread, reply, template, category, state, hash }));
  }

  move(notice, state, actor = 'service') {
    if (notice.state === state) return;
    const before = this.view(notice).state;
    notice.state = state;
    notice.events.push({ state, at: this.now() });
    if (['undelivered', 'cancelled', 'opened'].includes(state)) notice.envelopes = {};
    this.record(actor, state, this.facts(notice));
    const after = this.view(notice);
    const agency = this.agencies.get(notice.agency);
    if (after.state !== before) this.tell(agency, { type: 'notification.state', notification: after });
  }

  tell(agency, event) {
    if (!agency.webhook) return;
    const body = JSON.stringify(event);
    const at = Math.floor(this.now() / 1000);
    const signature = createHmac('sha256', agency.webhookSecret).update(`${at}.${body}`).digest('hex');
    Promise.resolve(this.webhook(agency.webhook, body, `t=${at},v1=${signature}`)).catch(() => {});
  }

  openThread(agency, idempotencyKey, request) {
    return this.once(agency, idempotencyKey, request, (id) => this.threadView(this.threads.get(id)), () => {
      if (!agency.box) throw new Refused(409, 'no_reply_key', 'Register a key for replies to be sealed to before opening a conversation');
      const account = this.accountFor(agency, request.recipient);
      if (request.reference !== undefined && !/^[A-Za-z0-9._-]{1,64}$/.test(request.reference)) throw new Refused(400, 'bad_reference', 'reference is up to 64 letters, digits, dots, dashes or underscores, and must not identify the person');
      const now = this.now();
      const open = [...this.threads.values()].filter((t) => t.agency === agency.id && t.account === account && t.state === 'open').length;
      if (open >= 5) throw new Refused(429, 'too_many_threads', 'One person has at most five open conversations with one agency. Close one first');
      const thread = { id: `thr_${randomUUID().replaceAll('-', '')}`, agency: agency.id, account, recipient: request.recipient, reference: request.reference, state: 'open', created: now, touched: now, awaiting: false, messages: [] };
      this.threads.set(thread.id, thread);
      this.record(`agency:${agency.id}`, 'thread_opened', this.threadFacts(thread));
      return thread.id;
    });
  }

  threadFacts(t) {
    return { thread: t.id, agency: t.agency, recipient: t.recipient, state: t.state };
  }

  threadView(t) {
    const messages = t.messages.map((m) => (m.from === 'agency' ? { id: m.id, from: 'agency', at: iso(m.at), state: this.view(this.notices.get(m.id)).state } : { id: m.id, from: 'person', at: iso(m.at), state: this.replies.get(m.id).state }));
    return { id: t.id, state: t.state, recipient: t.recipient, reference: t.reference, created_at: iso(t.created), closed_at: t.closed ? iso(t.closed) : undefined, awaiting_you: t.awaiting, messages };
  }

  ownedThread(agency, id) {
    const thread = this.threads.get(id);
    if (!thread || thread.agency !== agency.id) throw new Refused(404, 'not_found', 'No conversation of yours has this id');
    return thread;
  }

  thread(agency, id) {
    return this.threadView(this.ownedThread(agency, id));
  }

  listThreads(agency, { state, reference, limit = 50 } = {}) {
    return [...this.threads.values()].filter((t) => t.agency === agency.id && (!state || t.state === state) && (!reference || t.reference === reference)).map((t) => this.threadView(t)).slice(-Math.min(Number(limit) || 50, 200));
  }

  closeThread(agency, id) {
    const thread = this.ownedThread(agency, id);
    if (thread.state === 'open') this.shut(thread, `agency:${agency.id}`);
    return this.threadView(thread);
  }

  shut(thread, actor) {
    thread.state = 'closed';
    thread.closed = this.now();
    thread.awaiting = false;
    this.record(actor, 'thread_closed', this.threadFacts(thread));
  }

  replyView(r) {
    return { id: r.id, thread: r.thread, recipient: r.recipient, device: r.device, signing_key: r.signing, sent_at: iso(r.at), envelope: r.envelope };
  }

  waiting(agency, { thread } = {}) {
    if (thread) this.ownedThread(agency, thread);
    return { replies: [...this.replies.values()].filter((r) => r.agency === agency.id && r.state === 'sent' && (!thread || r.thread === thread)).map((r) => this.replyView(r)) };
  }

  received(agency, id) {
    const reply = this.replies.get(id);
    if (!reply || reply.agency !== agency.id) throw new Refused(404, 'not_found', 'No reply to you has this id');
    if (reply.state === 'sent') {
      reply.state = 'received';
      reply.envelope = null;
      this.record(`agency:${agency.id}`, 'reply_received', { ...this.threadFacts(this.threads.get(reply.thread)), reply: reply.id });
    }
    return { id: reply.id, state: reply.state };
  }

  reached(thread) {
    return thread.messages.some((m) => m.from === 'agency' && this.notices.get(m.id).events.some((e) => e.state === 'sent'));
  }

  myThread(device, id) {
    const thread = this.threads.get(id);
    const shown = thread && thread.account === device.account && this.reached(thread);
    if (!shown) throw new Refused(404, 'not_found', 'No such conversation');
    return thread;
  }

  myThreads(device) {
    const threads = [];
    for (const t of this.threads.values()) {
      if (t.account !== device.account || !this.reached(t)) continue;
      threads.push({ id: t.id, agency: t.agency, recipient: t.recipient, state: t.state, replies: t.messages.filter((m) => m.from === 'person').map((m) => ({ id: m.id, device: this.replies.get(m.id).device, state: this.replies.get(m.id).state, sent_at: iso(m.at) })) });
    }
    return { threads };
  }

  async reply(device, id, request) {
    const thread = this.myThread(device, id);
    if (thread.state !== 'open') throw new Refused(409, 'thread_closed', 'This conversation is closed');
    if (!device.signing) throw new Refused(409, 'no_signing_key', 'This phone enrolled without a key to sign replies with');
    const plain = request && typeof request === 'object' ? PLAINTEXT_FIELDS.find((f) => f in request) : null;
    if (plain) throw new Refused(400, 'plaintext_refused', `Leave out "${plain}". A reply is sealed to the agency’s key`);
    const envelope = checkEnvelope(request?.envelope);
    const context = replyContext({ agency: thread.agency, recipient: thread.recipient, device: device.id, thread: thread.id });
    if (!(await signedBy({ envelope, context, signerJwk: device.signing }).catch(() => false))) throw new Refused(400, 'bad_signature', 'The reply is not signed by this phone for this conversation');
    const waiting = [...this.replies.values()].filter((r) => r.thread === thread.id && r.state === 'sent').length;
    if (waiting >= THREADS.waiting) throw new Refused(429, 'too_many_waiting', `At most ${THREADS.waiting} replies can wait for the agency to collect them`);
    const now = this.now();
    const reply = { id: `rpl_${randomUUID().replaceAll('-', '')}`, thread: thread.id, agency: thread.agency, recipient: thread.recipient, device: device.id, signing: device.signing, at: now, state: 'sent', envelope };
    this.replies.set(reply.id, reply);
    thread.messages.push({ id: reply.id, from: 'person', at: now });
    thread.awaiting = true;
    thread.touched = now;
    this.record(`device:${device.id}`, 'reply', { ...this.threadFacts(thread), reply: reply.id, bytes: envelope.ct.length });
    this.tell(this.agencies.get(thread.agency), { type: 'thread.reply', reply: this.replyView(reply) });
    return { id: reply.id, state: reply.state, sent_at: iso(now) };
  }

  lockScreen(notice, device) {
    const agency = this.agencies.get(notice.agency);
    const names = this.prefsOf(notice.account).names;
    const title = agency.templates[notice.template].title;
    return { id: notice.id, from: names ? agency.name : 'Login.gov', text: names ? title[device.language] ?? title.en : device.language === 'es' ? 'Tiene un mensaje nuevo' : 'You have a new message', category: notice.category };
  }

  async tick() {
    const now = this.now();
    for (const reply of this.replies.values()) {
      if (reply.state === 'sent' && now >= reply.at + THREADS.replyDays * DAY) {
        reply.state = 'expired';
        reply.envelope = null;
        this.record('service', 'reply_expired', { ...this.threadFacts(this.threads.get(reply.thread)), reply: reply.id });
      }
    }
    for (const thread of this.threads.values()) {
      if (thread.state === 'open' && now >= thread.touched + THREADS.idleDays * DAY) this.shut(thread, 'service');
    }
    for (const notice of this.notices.values()) {
      if (OPEN.includes(notice.state)) {
        if (now >= notice.expiresAt) this.move(notice, 'undelivered');
        else if (now >= notice.sendAt) await this.deliver(notice);
      } else if (['sent', 'delivered'].includes(notice.state) && now >= notice.expiresAt) {
        if (notice.state === 'sent') this.move(notice, 'undelivered');
        else notice.envelopes = {};
      }
    }
  }

  async deliver(notice) {
    const agency = this.agencies.get(notice.agency);
    const prefs = this.prefsOf(notice.account);
    const devices = this.reachable(agency, notice.account).filter((d) => notice.envelopes[d.id]);
    if (!devices.length) return this.move(notice, 'undelivered');
    if (notice.category !== 'security' && inQuietHours(prefs.quiet, this.now())) {
      if (!notice.held) {
        notice.held = true;
        this.record('service', 'held', this.facts(notice));
      }
      return;
    }
    this.move(notice, 'sent');
    if (notice.category !== 'security' && (prefs.categories[notice.category] === false || prefs.muted[notice.agency] === true)) return;
    for (const device of devices) {
      if (!device.push || notice.pushed[device.id]) continue;
      notice.pushed[device.id] = true;
      const channel = device.push.kind;
      const result = await this.push(device, this.lockScreen(notice, device), notice).catch(() => ({ ok: false }));
      if (result.gone) device.push = null;
      this.record('service', result.ok ? 'pushed' : result.gone ? 'push_gone' : 'push_failed', { ...this.facts(notice), channel });
    }
  }

  enrol({ account, key, signing_key, language = 'en', push }) {
    if (!this.accounts.has(account)) throw new Refused(404, 'unknown_account', 'No such account');
    const mine = [...this.devices.values()].filter((d) => d.account === account).sort((a, b) => a.enrolled - b.enrolled);
    while (mine.length >= 5) this.devices.delete(mine.shift().id);
    const token = randomBytes(32).toString('base64url');
    const device = { id: `dev_${randomBytes(9).toString('base64url')}`, account, token: sha(token), key: publicJwk(key), signing: signing_key ? publicJwk(signing_key) : null, language: language === 'es' ? 'es' : 'en', push: null, enrolled: this.now() };
    this.devices.set(device.id, device);
    if (push) this.setPush(device, push);
    this.record(`device:${device.id}`, 'enrolled', {});
    return { device_id: device.id, token, preferences: this.prefsOf(account) };
  }

  device(header) {
    const token = /^Bearer (\S+)$/.exec(header ?? '')?.[1];
    const hash = token ? Buffer.from(sha(token)) : null;
    const device = hash && [...this.devices.values()].find((d) => timingSafeEqual(Buffer.from(d.token), hash));
    if (!device) throw new Refused(401, 'unknown_device', 'This phone is not enrolled');
    return device;
  }

  setPush(device, push) {
    if (push === null) device.push = null;
    else if (push?.kind === 'webpush' && typeof push.endpoint === 'string' && typeof push.keys?.p256dh === 'string' && typeof push.keys?.auth === 'string') device.push = { kind: 'webpush', endpoint: push.endpoint, keys: { p256dh: push.keys.p256dh, auth: push.keys.auth } };
    else if ((push?.kind === 'apns' || push?.kind === 'fcm') && typeof push.token === 'string' && push.token.length <= 4096) device.push = { kind: push.kind, token: push.token };
    else throw new Refused(400, 'bad_push', 'push is a Web Push subscription, or an APNs or FCM token');
    return { push: device.push?.kind ?? null };
  }

  unenrol(device) {
    this.devices.delete(device.id);
    this.record(`device:${device.id}`, 'unenrolled', {});
    return { ok: true };
  }

  inbox(device) {
    const items = [];
    for (const n of this.notices.values()) {
      if (n.account !== device.account || !['sent', 'delivered'].includes(n.state) || !n.envelopes[device.id]) continue;
      const agency = this.agencies.get(n.agency);
      const title = agency.templates[n.template].title;
      items.push({ id: n.id, agency: n.agency, recipient: n.recipient, category: n.category, template: n.template, thread: n.thread, title: title[device.language] ?? title.en, receipt: n.receipt, sent_at: iso(n.events.find((e) => e.state === 'sent').at), envelope: n.envelopes[device.id] });
    }
    return { notifications: items };
  }

  mine(device, id) {
    const notice = this.notices.get(id);
    if (!notice || notice.account !== device.account) throw new Refused(404, 'not_found', 'No such notification');
    return notice;
  }

  ack(device, id, state) {
    const notice = this.mine(device, id);
    if (state !== 'delivered' && state !== 'opened') throw new Refused(400, 'bad_state', 'state is delivered or opened');
    const order = ['sent', 'delivered', 'opened'];
    if (order.indexOf(notice.state) >= 0 && order.indexOf(state) > order.indexOf(notice.state)) this.move(notice, state, `device:${device.id}`);
    return { ok: true };
  }

  report(device, id, reason) {
    const notice = this.mine(device, id);
    if (!['not_expected', 'asks_for_secrets', 'not_useful'].includes(reason)) throw new Refused(400, 'bad_reason', 'reason is not_expected, asks_for_secrets or not_useful');
    if (!this.reports.some((r) => r.notification === id)) this.reports.push({ notification: id, agency: notice.agency, template: notice.template, reason, at: this.now() });
    this.record(`device:${device.id}`, 'reported', { ...this.facts(notice), reason });
    return { ok: true };
  }

  setPrefs(device, change) {
    const prefs = this.prefsOf(device.account);
    if (typeof change?.names === 'boolean') prefs.names = change.names;
    if (typeof change?.receipts === 'boolean') prefs.receipts = change.receipts;
    for (const [id, on] of Object.entries(change?.muted ?? {})) {
      if (id !== 'login' && this.agencies.has(id) && typeof on === 'boolean') prefs.muted[id] = on;
    }
    for (const [id, on] of Object.entries(change?.agencies ?? {})) {
      if (id !== 'login' && this.agencies.has(id) && typeof on === 'boolean') prefs.agencies[id] = on;
    }
    for (const [category, on] of Object.entries(change?.categories ?? {})) {
      if (category !== 'security' && category in prefs.categories && typeof on === 'boolean') prefs.categories[category] = on;
    }
    const quiet = change?.quiet;
    if (quiet) {
      const time = (s) => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
      if (typeof quiet.on === 'boolean') prefs.quiet.on = quiet.on;
      if (time(quiet.start)) prefs.quiet.start = quiet.start;
      if (time(quiet.end)) prefs.quiet.end = quiet.end;
      if (typeof quiet.zone === 'string' && Intl.supportedValuesOf('timeZone').includes(quiet.zone)) prefs.quiet.zone = quiet.zone;
    }
    this.record(`device:${device.id}`, 'preferences', {});
    return prefs;
  }
}
