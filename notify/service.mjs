import { createHash, createHmac, createPublicKey, randomBytes, randomUUID, timingSafeEqual, verify } from 'node:crypto';

import { ACCOUNTS, AGENCIES, INTEGRATIONS, ISSUERS, LANGUAGES, PLAINTEXT_FIELDS, QUOTAS, TRIAL } from './directory.mjs';
import { CATEGORIES } from './envelope.mjs';
import { publicJwk, unb64u } from './envelope.mjs';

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

/** RFC 7638: the name of a key is the hash of the key. */
export const thumbprint = ({ crv, kty, x, y }) => createHash('sha256').update(JSON.stringify({ crv, kty, x, y })).digest('base64url');

const REFUSED_WORDS = /\b(password|passcode|contraseña|pin|ssn|social security|seguro social|code|código|click|urgent|urgente|immediately|inmediatamente|suspend\w*|arrest\w*|warrant|gift card|wire|bitcoin|verify your|confirm your|pay now|pague ahora|final notice|último aviso)\b/i;

/**
 * What a machine can say about a lock-screen line before a person reads it. A line that fails here is never queued
 * for review. Passing is not approval.
 */
export function lintTitle(title) {
  const findings = [];
  for (const language of LANGUAGES) {
    const line = title?.[language];
    const say = (problem) => findings.push({ language, problem });
    if (typeof line !== 'string' || !line.trim()) {
      say('A line is needed in each language');
      continue;
    }
    if (line !== line.trim() || /\s{2,}|[\n\r\t]/.test(line)) say('Keep it to one line with single spaces');
    if (line.length < 8 || line.length > 60) say('Keep it between 8 and 60 characters');
    if (/\d/.test(line)) say('No numbers: an amount, a date or a case number belongs in the sealed message');
    if (/[$€£%#@]/.test(line)) say('No amounts or symbols');
    if (/https?:|www\.|\.(gov|com|org|net|us)\b/i.test(line)) say('No links or web addresses');
    if (/\(\(|\{\{|<|>/.test(line)) say('No placeholders: the same words go to everyone');
    if (/!/.test(line)) say('No exclamation marks');
    if (line.length > 3 && line === line.toUpperCase()) say('Not in capitals');
    const word = REFUSED_WORDS.exec(line);
    if (word) say(`Leave out “${word[0]}”: a real notice never asks for a secret, a payment or a hurry`);
  }
  return findings;
}

export const DEFAULT_PREFS = () => ({
  names: true,
  agencies: {},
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
  constructor({ keys, certs = {}, secret, now = Date.now, push = async () => ({ ok: false }), webhook = async () => {}, audit = () => {}, audience = 'login-notify', quotas = QUOTAS, perMinute = 120 }) {
    Object.assign(this, { secret, now, push, webhook, sink: audit, audience, quotas, perMinute });
    this.agencies = new Map();
    const start = this.now();
    for (const a of AGENCIES) {
      const jwk = keys[a.id] ? publicJwk(keys[a.id]) : null;
      const templates = Object.fromEntries(Object.entries(a.templates).map(([name, t]) => [name, { ...t, version: 1 }]));
      this.agencies.set(a.id, { ...a, ...(ISSUERS[a.id] ?? { issuer: a.id, agency: a.id }), templates, enabled: true, mode: 'live', keys: jwk ? [{ kid: thumbprint(jwk), jwk, added: start }] : [], certs: certs[a.id] ?? [], proposals: [], testers: [], webhook: null, golive: null });
    }
    for (const a of INTEGRATIONS) this.agencies.set(a.id, { ...a, templates: {}, enabled: false, mode: 'trial', keys: [], certs: certs[a.id] ?? [], proposals: [], testers: [], webhook: null, golive: null });
    for (const a of this.agencies.values()) Object.defineProperty(a, 'key', { get: () => a.keys.find((k) => !k.retired)?.jwk ?? null, enumerable: false });
    this.usage = {};
    this.accounts = new Map(ACCOUNTS.map((a) => [a.id, a]));
    this.subs = new Map();
    for (const a of this.agencies.values()) for (const p of ACCOUNTS) this.subs.set(`${a.agency}\n${this.sub(a.id, p.id)}`, p.id);
    this.devices = new Map();
    this.prefs = new Map();
    this.notices = new Map();
    this.idempotency = new Map();
    this.reports = [];
    this.seen = new Map();
    this.rate = new Map();
    this.chain = '0'.repeat(64);
    this.entries = [];
  }

  /** Login.gov gives one identifier per person per agency, shared by that agency's integrations. */
  sub(id, account) {
    const h = createHmac('sha256', this.secret).update(`${this.agencies.get(id)?.agency ?? id}\n${account}`).digest('hex');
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
    const now = this.now();
    const live = (templates) => Object.fromEntries(Object.entries(templates).filter(([, t]) => !t.suspended).map(([name, { category, receipt, title }]) => [name, receipt ? { category, receipt, title } : { category, title }]));
    // A key that was retired still opens what it signed, for as long as a notice can wait.
    const shown = (a) => a.keys.filter((k) => !k.retired || k.retired + 30 * DAY > now).map((k) => (k.retired ? { kid: k.kid, key: k.jwk, retired_at: iso(k.retired) } : { kid: k.kid, key: k.jwk }));
    return [...this.agencies.values()].filter((a) => a.enabled && !a.suspended).map((a) => ({ id: a.id, name: a.name, domains: a.domains, templates: live(a.templates), key: a.key, keys: shown(a), mode: a.mode }));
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
    const agency = this.agencies.get(claims.iss) ?? [...this.agencies.values()].find((a) => a.issuer === claims.iss);
    if (!agency || !['ES256', 'RS256'].includes(head.alg) || claims.sub !== claims.iss) throw new Refused(401, 'unknown_issuer', 'No Login.gov integration has this issuer');
    const data = Buffer.from(`${parts[0]}.${parts[1]}`);
    const signature = Buffer.from(parts[2], 'base64url');
    // ES256 with a key registered here, or RS256 with a certificate the integration already has at Login.gov.
    const tried = head.alg === 'ES256'
      ? agency.keys.filter((k) => !k.retired && (!head.kid || head.kid === k.kid)).map((k) => ({ key: createPublicKey({ key: k.jwk, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }))
      : agency.certs.map((pem) => createPublicKey(pem)).filter((key) => key.asymmetricKeyType === 'rsa');
    const good = tried.some((key) => verify('sha256', data, key, signature));
    const now = Math.floor(this.now() / 1000);
    if (!good) throw new Refused(401, 'bad_signature', 'The assertion is not signed by a key or certificate registered for this integration');
    if (agency.suspended) throw new Refused(403, 'suspended', 'Login.gov has paused this integration’s notifications');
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

  /** Every route but turning the service on needs it on. */
  enabled(agency) {
    if (!agency.enabled) throw new Refused(403, 'not_enabled', 'Turn notifications on for this integration first: POST /v1/service');
    return agency;
  }

  accountFor(agency, recipient) {
    const account = this.subs.get(`${agency.agency}\n${recipient}`);
    if (!account) throw new Refused(404, 'unknown_recipient', 'No one has signed in to this agency with that identifier');
    return account;
  }

  reachable(agency, account) {
    if (!agency.enabled || agency.suspended || this.prefsOf(account).agencies[agency.id] === false) return [];
    return [...this.devices.values()].filter((d) => d.account === account);
  }

  recipientKeys(agency, recipient) {
    const account = this.accountFor(agency, recipient);
    return { recipient, devices: this.reachable(agency, account).map((d) => ({ id: d.id, key: d.key })) };
  }

  send(agency, idempotencyKey, request) {
    if (typeof idempotencyKey !== 'string' || idempotencyKey.length < 8 || idempotencyKey.length > 128) throw new Refused(400, 'no_idempotency_key', 'Send an Idempotency-Key header of 8 to 128 characters');
    if (!request || typeof request !== 'object') throw new Refused(400, 'bad_request', 'Send a JSON object');
    const plain = PLAINTEXT_FIELDS.find((f) => f in request);
    if (plain) throw new Refused(400, 'plaintext_refused', `Leave out "${plain}". The words a person reads are encrypted to their phone in envelopes, and the lock screen shows your registered template`);
    const fingerprint = sha(JSON.stringify(request));
    const key = `${agency.id}\n${idempotencyKey}`;
    const before = this.idempotency.get(key);
    if (before) {
      if (before.fingerprint !== fingerprint) throw new Refused(422, 'idempotency_mismatch', 'This Idempotency-Key was used for a different request');
      return { ...this.view(this.notices.get(before.id)), replayed: true };
    }
    const approved = agency.templates[request.template];
    const proposed = agency.proposals.findLast((p) => p.name === request.template && p.state === 'in_review');
    const template = approved && !approved.suspended ? approved : proposed;
    if (!template) throw new Refused(400, 'unknown_template', `Register the template first. Yours are: ${Object.keys(agency.templates).join(', ') || 'none yet'}`);
    const account = this.accountFor(agency, request.recipient);
    const now = this.now();
    const tester = agency.testers.includes(request.recipient);
    if (agency.mode === 'trial' && !tester) throw new Refused(403, 'trial_mode', `In trial mode you can send only to your test recipients (up to ${TRIAL.recipients}). Ask to go live to send to everyone`);
    if (template === proposed && !tester) throw new Refused(403, 'template_in_review', 'A template in review can be sent only to your test recipients');
    if (agency.mode === 'trial' && [...this.notices.values()].filter((n) => n.agency === agency.id && Math.floor(n.created / DAY) === Math.floor(now / DAY)).length >= TRIAL.perDay) throw new Refused(429, 'trial_limit', `In trial mode you can send ${TRIAL.perDay} notifications a day`, { retry_after: Math.ceil(((Math.floor(now / DAY) + 1) * DAY - now) / 1000) });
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
    const sent = [...this.notices.values()].filter((n) => n.agency === agency.id && n.account === account && n.category === template.category && Math.floor(n.created / DAY) === day && n.state !== 'cancelled').length;
    if (sent >= this.quotas[template.category]) throw new Refused(429, 'quota', `One person gets at most ${this.quotas[template.category]} ${template.category} notifications a day from one agency`, { retry_after: Math.ceil(((day + 1) * DAY - now) / 1000) });
    const notice = {
      id: `ntf_${randomUUID().replaceAll('-', '')}`,
      agency: agency.id, account, recipient: request.recipient, template: request.template, category: template.category, receipt: template.receipt === true, line: template.title, version: template === proposed ? `review:${proposed.id}` : template.version, test: agency.mode === 'trial' || template === proposed || undefined,
      reference: request.reference, created: now, sendAt: start, expiresAt, envelopes, state: sendAt > now ? 'scheduled' : 'accepted', events: [], pushed: {},
    };
    notice.events.push({ state: notice.state, at: now });
    this.notices.set(notice.id, notice);
    this.idempotency.set(key, { fingerprint, id: notice.id, at: now });
    this.count(notice, notice.state);
    this.record(`agency:${agency.id}`, 'send', this.facts(notice));
    return this.view(notice);
  }

  facts(n) {
    return { notification: n.id, agency: n.agency, recipient: n.recipient, template: n.template, category: n.category, state: n.state, receipt: n.receipt || undefined, bytes: Object.values(n.envelopes).reduce((sum, e) => sum + e.ct.length, 0) };
  }

  view(n) {
    const shown = (state) => (state === 'opened' && !n.receipt ? 'delivered' : state);
    const events = [];
    for (const e of n.events) {
      const state = shown(e.state);
      if (events.at(-1)?.state !== state) events.push({ state, at: iso(e.at) });
    }
    return { id: n.id, state: shown(n.state), recipient: n.recipient, template: n.template, template_version: n.version, category: n.category, reference: n.reference, test: n.test, created_at: iso(n.created), send_at: iso(n.sendAt), expires_at: iso(n.expiresAt), events };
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
    // An agency's view of the log follows the same rule as a notice's state: without a receipt, an open is not shown.
    return this.entries.filter((e) => e?.agency === agency.id && (e.action !== 'opened' || e.receipt)).map(({ seq, at, actor, action, notification, template, category, state, hash }) => ({ seq, at, actor: actor.startsWith('device:') ? 'recipient' : actor.startsWith('reviewer:') ? 'login.gov' : actor, action, notification, template, category, state, hash }));
  }

  move(notice, state, actor = 'service') {
    if (notice.state === state) return;
    const before = this.view(notice).state;
    notice.state = state;
    notice.events.push({ state, at: this.now() });
    if (['undelivered', 'cancelled', 'opened'].includes(state)) notice.envelopes = {};
    this.record(actor, state, this.facts(notice));
    this.count(notice, state);
    const after = this.view(notice);
    const agency = this.agencies.get(notice.agency);
    if (after.state !== before && agency.webhook) {
      const body = JSON.stringify({ type: 'notification.state', notification: after });
      const at = Math.floor(this.now() / 1000);
      const signature = createHmac('sha256', agency.webhookSecret).update(`${at}.${body}`).digest('hex');
      Promise.resolve(this.webhook(agency.webhook, body, `t=${at},v1=${signature}`)).catch(() => {});
    }
  }

  lockScreen(notice, device) {
    const agency = this.agencies.get(notice.agency);
    const names = this.prefsOf(notice.account).names;
    const title = notice.line;
    return { id: notice.id, from: names ? agency.name : 'Login.gov', text: names ? title[device.language] ?? title.en : device.language === 'es' ? 'Tiene un mensaje nuevo' : 'You have a new message', category: notice.category };
  }

  async tick() {
    const now = this.now();
    for (const [key, used] of this.idempotency) if (used.at + 30 * DAY < now && !this.notices.has(used.id)) this.idempotency.delete(key);
    for (const notice of this.notices.values()) {
      if (OPEN.includes(notice.state)) {
        if (now >= notice.expiresAt) this.move(notice, 'undelivered');
        else if (now >= notice.sendAt) await this.deliver(notice);
      } else if (['sent', 'delivered'].includes(notice.state) && now >= notice.expiresAt) {
        if (notice.state === 'sent') this.move(notice, 'undelivered');
        else notice.envelopes = {};
      }
      // Thirty days after it ended, the notice itself goes. Its line in the log stays.
      if (!OPEN.includes(notice.state) && now >= notice.expiresAt + 30 * DAY) this.notices.delete(notice.id);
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
    if (notice.category !== 'security' && prefs.categories[notice.category] === false) return;
    for (const device of devices) {
      if (!device.push || notice.pushed[device.id]) continue;
      notice.pushed[device.id] = true;
      const channel = device.push.kind;
      const result = await this.push(device, this.lockScreen(notice, device), notice).catch(() => ({ ok: false }));
      if (result.gone) device.push = null;
      this.record('service', result.ok ? 'pushed' : result.gone ? 'push_gone' : 'push_failed', { ...this.facts(notice), channel });
    }
  }

  enrol({ account, key, language = 'en', push }) {
    if (!this.accounts.has(account)) throw new Refused(404, 'unknown_account', 'No such account');
    const mine = [...this.devices.values()].filter((d) => d.account === account).sort((a, b) => a.enrolled - b.enrolled);
    while (mine.length >= 5) this.devices.delete(mine.shift().id);
    const token = randomBytes(32).toString('base64url');
    const device = { id: `dev_${randomBytes(9).toString('base64url')}`, account, token: sha(token), key: publicJwk(key), language: language === 'es' ? 'es' : 'en', push: null, enrolled: this.now() };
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
      const title = n.line;
      items.push({ id: n.id, agency: n.agency, recipient: n.recipient, category: n.category, template: n.template, title: title[device.language] ?? title.en, receipt: n.receipt, sent_at: iso(n.events.find((e) => e.state === 'sent').at), envelope: n.envelopes[device.id] });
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

  count(notice, state) {
    const month = iso(this.now()).slice(0, 7);
    const row = ((this.usage[notice.agency] ??= {})[month] ??= {});
    row[`${notice.category}.${state}`] = (row[`${notice.category}.${state}`] ?? 0) + 1;
  }

  /** What an integration sent, month by month. There is no charge, so there is nothing to meter but abuse. */
  usageFor(agency) {
    const months = Object.entries(this.usage[agency.id] ?? {}).map(([month, row]) => {
      const total = (state) => Object.entries(row).filter(([k]) => k.endsWith(`.${state}`)).reduce((sum, [, n]) => sum + n, 0);
      const by_category = {};
      for (const [k, n] of Object.entries(row)) {
        const [category, state] = k.split('.');
        if (state === 'accepted' || state === 'scheduled') by_category[category] = (by_category[category] ?? 0) + n;
      }
      return { month, sent: total('accepted') + total('scheduled'), reached_a_phone: total('delivered'), undelivered: total('undelivered'), cancelled: total('cancelled'), by_category };
    });
    return { months, charge: { amount: '0.00', currency: 'USD', note: 'Notifications are part of the Login.gov integration. Nothing is billed per message.' }, limits: { per_minute: this.perMinute, per_person_per_day: this.quotas, trial: agency.mode === 'trial' ? TRIAL : undefined } };
  }

  describe(agency) {
    return {
      id: agency.id, issuer: agency.issuer, agency: agency.agency, name: agency.name, domains: agency.domains, enabled: agency.enabled, mode: agency.mode, suspended: agency.suspended === true,
      go_live: agency.golive ? { state: agency.golive.state, requested_at: iso(agency.golive.at), note: agency.golive.note } : null,
      keys: agency.keys.map((k) => ({ kid: k.kid, key: k.jwk, added_at: iso(k.added), retired_at: k.retired ? iso(k.retired) : undefined })),
      certificates: agency.certs.length,
      templates: Object.entries(agency.templates).map(([name, t]) => ({ name, category: t.category, receipt: t.receipt === true, title: t.title, version: t.version, state: t.suspended ? 'suspended' : 'live' })),
      proposals: agency.proposals.map((p) => this.proposalView(p)),
      test_recipients: [...agency.testers],
      webhook: agency.webhook,
    };
  }

  proposalView(p) {
    return { id: p.id, name: p.name, category: p.category, receipt: p.receipt, title: p.title, state: p.state, proposed_at: iso(p.at), decided_at: p.decided ? iso(p.decided) : undefined, note: p.note, replaces_version: p.replaces };
  }

  /** Turn notifications on for an integration Login.gov already has. It starts in trial mode with nothing to send. */
  enable(agency, { key } = {}) {
    if (!agency.enabled) {
      agency.enabled = true;
      agency.mode = 'trial';
      this.record(`agency:${agency.id}`, 'enabled', { agency: agency.id });
    }
    if (key) this.addKey(agency, key);
    return this.describe(agency);
  }

  addKey(agency, jwk) {
    let clean;
    try {
      clean = publicJwk(jwk ?? {});
    } catch {
      throw new Refused(400, 'bad_key', 'Send the public half of a P-256 key as a JWK with kty, crv, x and y');
    }
    if (jwk.d) throw new Refused(400, 'private_key', 'That is a private key. Send only the public half, and make a new pair: this one has now left your hands');
    const kid = thumbprint(clean);
    if (agency.keys.some((k) => k.kid === kid)) throw new Refused(409, 'key_exists', 'This key is already registered');
    if (agency.keys.filter((k) => !k.retired).length >= 3) throw new Refused(409, 'too_many_keys', 'An integration has at most three keys in use. Retire one first');
    agency.keys.push({ kid, jwk: clean, added: this.now() });
    this.record(`agency:${agency.id}`, 'key_added', { agency: agency.id, kid });
    return { kid, key: clean };
  }

  retireKey(agency, kid) {
    const key = agency.keys.find((k) => k.kid === kid && !k.retired);
    if (!key) throw new Refused(404, 'not_found', 'No key in use has this kid');
    if (agency.keys.filter((k) => !k.retired).length < 2) throw new Refused(409, 'last_key', 'Add the new key before retiring the last one');
    key.retired = this.now();
    this.record(`agency:${agency.id}`, 'key_retired', { agency: agency.id, kid });
    return { kid, retired_at: iso(key.retired) };
  }

  proposeTemplate(agency, { name, category, receipt = false, title } = {}) {
    if (typeof name !== 'string' || !/^[a-z][a-z0-9-]{2,39}$/.test(name)) throw new Refused(400, 'bad_template', 'name is 3 to 40 lowercase letters, digits or dashes, such as refund-update');
    if (!CATEGORIES.includes(category)) throw new Refused(400, 'bad_template', `category is one of ${CATEGORIES.join(', ')}`);
    if (category === 'security' && agency.id !== 'login') throw new Refused(400, 'bad_template', 'Security alerts are Login.gov’s own. Use action_required, status or general');
    const findings = lintTitle(title);
    if (findings.length) throw new Refused(400, 'template_refused', 'The lock-screen line cannot go to review as written', { findings });
    if (agency.proposals.filter((p) => p.state === 'in_review').length >= 10) throw new Refused(409, 'too_many_proposals', 'Ten templates are already waiting for review');
    const waiting = agency.proposals.find((p) => p.name === name && p.state === 'in_review');
    if (waiting) {
      waiting.state = 'withdrawn';
      waiting.decided = this.now();
    }
    const proposal = { id: `tpl_${randomBytes(6).toString('hex')}`, name, category, receipt: receipt === true, title: Object.fromEntries(LANGUAGES.map((l) => [l, title[l]])), state: 'in_review', at: this.now(), replaces: agency.templates[name]?.version };
    agency.proposals.push(proposal);
    this.record(`agency:${agency.id}`, 'template_proposed', { agency: agency.id, template: name, category });
    return this.proposalView(proposal);
  }

  setTesters(agency, recipients) {
    if (!Array.isArray(recipients) || recipients.length > TRIAL.recipients || recipients.some((r) => typeof r !== 'string')) throw new Refused(400, 'bad_test_recipients', `Send up to ${TRIAL.recipients} identifiers`);
    for (const r of recipients) this.accountFor(agency, r);
    agency.testers = [...new Set(recipients)];
    this.record(`agency:${agency.id}`, 'test_recipients', { agency: agency.id, count: agency.testers.length });
    return { test_recipients: agency.testers };
  }

  requestLive(agency, { fallback } = {}) {
    if (agency.mode === 'live') throw new Refused(409, 'already_live', 'This integration is live');
    if (!Object.keys(agency.templates).length) throw new Refused(409, 'not_ready', 'Have one template approved first');
    if (!agency.keys.some((k) => !k.retired)) throw new Refused(409, 'not_ready', 'Register a message signing key first');
    if (typeof fallback !== 'string' || fallback.trim().length < 20 || fallback.length > 500) throw new Refused(400, 'no_fallback', 'Say in fallback, in 20 to 500 characters, how a person is told when a notification is not delivered. A notification is never the only notice');
    agency.golive = { state: 'in_review', at: this.now(), fallback: fallback.trim() };
    this.record(`agency:${agency.id}`, 'go_live_requested', { agency: agency.id });
    return this.describe(agency);
  }

  /** What waits for a person at Login.gov: lines for lock screens, and integrations asking to send to everyone. */
  queue() {
    const all = [...this.agencies.values()];
    const counts = (a) => this.reports.filter((r) => r.agency === a.id).reduce((by, r) => ({ ...by, [r.template]: (by[r.template] ?? 0) + 1 }), {});
    return {
      templates: all.flatMap((a) => a.proposals.filter((p) => p.state === 'in_review').map((p) => ({ integration: a.id, name: a.name, live: a.templates[p.name] ? { title: a.templates[p.name].title, version: a.templates[p.name].version } : null, ...this.proposalView(p) }))),
      go_live: all.filter((a) => a.golive?.state === 'in_review').map((a) => ({ integration: a.id, name: a.name, requested_at: iso(a.golive.at), fallback: a.golive.fallback, templates: Object.keys(a.templates), domains: a.domains })),
      integrations: all.map((a) => ({ id: a.id, name: a.name, issuer: a.issuer, enabled: a.enabled, mode: a.mode, suspended: a.suspended === true, templates: Object.entries(a.templates).map(([name, t]) => ({ name, suspended: t.suspended === true, reports: counts(a)[name] ?? 0 })) })),
    };
  }

  integration(id) {
    const agency = this.agencies.get(id);
    if (!agency) throw new Refused(404, 'not_found', 'No such integration');
    return agency;
  }

  decideTemplate(reviewer, id, proposalId, { approve, note } = {}) {
    const agency = this.integration(id);
    const proposal = agency.proposals.find((p) => p.id === proposalId && p.state === 'in_review');
    if (!proposal) throw new Refused(404, 'not_found', 'No template in review has this id');
    if (typeof approve !== 'boolean') throw new Refused(400, 'bad_decision', 'approve is true or false');
    if (!approve && (typeof note !== 'string' || note.trim().length < 5)) throw new Refused(400, 'no_note', 'Say why in note, so the agency can fix it');
    proposal.state = approve ? 'approved' : 'rejected';
    proposal.decided = this.now();
    proposal.note = typeof note === 'string' ? note.trim().slice(0, 300) : undefined;
    if (approve) agency.templates[proposal.name] = { category: proposal.category, ...(proposal.receipt ? { receipt: true } : {}), title: proposal.title, version: (agency.templates[proposal.name]?.version ?? 0) + 1 };
    this.record(`reviewer:${reviewer}`, approve ? 'template_approved' : 'template_rejected', { agency: agency.id, template: proposal.name, category: proposal.category });
    return this.proposalView(proposal);
  }

  decideLive(reviewer, id, { approve, note } = {}) {
    const agency = this.integration(id);
    if (agency.golive?.state !== 'in_review') throw new Refused(404, 'not_found', 'This integration has not asked to go live');
    if (typeof approve !== 'boolean') throw new Refused(400, 'bad_decision', 'approve is true or false');
    agency.golive = { ...agency.golive, state: approve ? 'approved' : 'rejected', note: typeof note === 'string' ? note.trim().slice(0, 300) : undefined };
    if (approve) agency.mode = 'live';
    this.record(`reviewer:${reviewer}`, approve ? 'went_live' : 'go_live_rejected', { agency: agency.id });
    return this.describe(agency);
  }

  /** Pause a whole integration, or one template that people keep reporting. What was accepted and not yet sent is not sent. */
  suspend(reviewer, id, { template, suspended = true } = {}) {
    const agency = this.integration(id);
    if (agency.id === 'login') throw new Refused(409, 'security', 'Login.gov’s own security alerts cannot be paused');
    if (template !== undefined) {
      if (!agency.templates[template]) throw new Refused(404, 'not_found', 'No such template');
      agency.templates[template].suspended = suspended === true || undefined;
    } else agency.suspended = suspended === true || undefined;
    for (const n of this.notices.values()) {
      if (suspended && n.agency === agency.id && OPEN.includes(n.state) && (template === undefined || n.template === template)) this.move(n, 'cancelled', `reviewer:${reviewer}`);
    }
    this.record(`reviewer:${reviewer}`, suspended ? 'suspended' : 'resumed', { agency: agency.id, template });
    return this.describe(agency);
  }

  /** Everything needed to carry on after a restart. No word a person reads is in it: envelopes are ciphertext. */
  snapshot() {
    const agencies = [...this.agencies.values()].map(({ id, enabled, mode, suspended, keys, templates, proposals, testers, webhook, webhookSecret, golive }) => ({ id, enabled, mode, suspended, keys, templates, proposals, testers, webhook, webhookSecret, golive }));
    return { v: 1, agencies, devices: [...this.devices.values()], prefs: [...this.prefs], notices: [...this.notices.values()], idempotency: [...this.idempotency], reports: this.reports, usage: this.usage, chain: this.chain, seq: this.entries.length };
  }

  restore(saved, entries = []) {
    if (saved?.v !== 1) return false;
    for (const kept of saved.agencies) {
      const agency = this.agencies.get(kept.id);
      if (!agency) continue;
      const { keys, ...rest } = kept;
      Object.assign(agency, rest);
      // The key in the key file wins for a sample agency, so a new key file is not locked out by an old snapshot.
      for (const k of keys) if (!agency.keys.some((mine) => mine.kid === k.kid)) agency.keys.push(k);
    }
    this.devices = new Map(saved.devices.map((d) => [d.id, d]));
    this.prefs = new Map(saved.prefs);
    this.notices = new Map(saved.notices.map((n) => [n.id, n]));
    this.idempotency = new Map(saved.idempotency);
    this.reports = saved.reports;
    this.usage = saved.usage;
    // The trail on disk is the log. If it ran past the last snapshot, carry on from its end, not from the snapshot's.
    this.entries = entries.length >= saved.seq ? entries : [...Array(saved.seq - entries.length).fill(null), ...entries];
    this.chain = this.entries.at(-1)?.hash ?? saved.chain;
    return true;
  }
}
