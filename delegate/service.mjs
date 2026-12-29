// The service itself. It imports nothing that only Node has, so the same file runs inside a page on a static host.
// What differs between the two is handed in as `crypto`: see `crypto.node.mjs` and `crypto.web.mjs`.

import { ACCOUNTS, AGENCIES, FREE_TEXT, LIMITS, REASONS, SIGNATURES } from './forms.mjs';
import { b64u, publicJwk, unb64u } from './keys.mjs';

export class Refused extends Error {
  constructor(status, code, message, extra) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

const DAY = 86400000;
const OPEN = ['waiting', 'opened'];
const LIVE = ['pending', 'active'];
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
// What changes while the service runs, and so what a page has to keep between visits. Replay and rate counters start again with each process.
const KEPT = ['sessions', 'standing', 'requests', 'codes', 'appointments', 'tries', 'reported'];
const iso = (ms) => (ms === null || ms === undefined ? null : new Date(ms).toISOString());
const b64 = (value) => b64u(new TextEncoder().encode(JSON.stringify(value)));
const unb64 = (part) => JSON.parse(new TextDecoder().decode(unb64u(part)));
const shared = (a, b) => a.some((x) => b.includes(x));
const cap = (s) => s[0].toUpperCase() + s.slice(1);

export class Service {
  constructor({ keys, signing, secret, crypto, now = Date.now, audit = () => {}, audience = 'login-delegate', issuer = 'login-delegate', limits = LIMITS, perMinute = 120 }) {
    Object.assign(this, { secret, crypto, now, sink: audit, audience, issuer, limits, perMinute });
    this.agencies = new Map(AGENCIES.map((a) => [a.id, { ...a, forms: new Map(a.forms.map((f) => [f.id, f])), key: keys[a.id] ? publicJwk(keys[a.id]) : null }]));
    this.accounts = new Map(ACCOUNTS.map((a) => [a.id, a]));
    this.jwk = publicJwk(signing.jwk);
    this.subs = new Map();
    this.known = new Set();
    for (const a of AGENCIES) {
      for (const p of ACCOUNTS) {
        this.subs.set(`${a.id}\n${this.sub(a.id, p.id)}`, p.id);
        this.known.add(`${a.id}\n${p.id}`);
      }
    }
    this.sessions = new Map();
    this.standing = new Map();
    this.requests = new Map();
    this.codes = new Map();
    this.appointments = new Map();
    this.tries = new Map();
    this.reported = new Map();
    this.seen = new Map();
    this.rate = new Map();
    this.chain = '0'.repeat(64);
    this.entries = [];
  }

  /** The identifier one agency has for one person. It differs at every agency, as Login.gov's does today. */
  sub(agency, account) {
    const h = this.crypto.mac(this.secret, `${agency}\n${account}`);
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
  }

  log(actor, action, fields = {}) {
    const entry = { seq: this.entries.length + 1, at: iso(this.now()), actor, action, ...fields, prev: this.chain };
    entry.hash = this.chain = this.crypto.sha(JSON.stringify(entry));
    this.entries.push(entry);
    this.sink(entry);
    return entry;
  }

  directory() {
    return [...this.agencies.values()].map(({ id, name, said, invented, record, organizations, forms, key }) => ({
      id, name, said, invented: invented === true, record, organizations: organizations ?? [], key,
      forms: [...forms.values()].map((f) => ({ ...f, offered: !SIGNATURES[f.signature] })),
    }));
  }

  // ---- An agency, signing each call with the key registered for its Login.gov integration ----

  /** Reads an agency's assertion without judging it yet. */
  presented(header) {
    const token = /^Bearer (\S+)$/.exec(header ?? '')?.[1];
    const parts = token?.split('.') ?? [];
    if (parts.length !== 3) throw new Refused(401, 'no_assertion', 'Send Authorization: Bearer with a JWT signed by the key registered for your integration');
    let head, claims;
    try {
      head = unb64(parts[0]);
      claims = unb64(parts[1]);
    } catch {
      throw new Refused(401, 'bad_assertion', 'The assertion is not a JWT');
    }
    const agency = this.agencies.get(claims?.iss);
    if (!agency?.key || head?.alg !== 'ES256' || claims.sub !== claims.iss) throw new Refused(401, 'unknown_issuer', 'No onboarded agency has this issuer');
    return { agency, claims, data: `${parts[0]}.${parts[1]}`, signature: parts[2] };
  }

  /** Admits a call once its assertion has been checked against the agency's registered key. `good` is the result of that check. */
  admit({ agency, claims }, good) {
    const now = Math.floor(this.now() / 1000);
    if (good !== true) throw new Refused(401, 'bad_signature', 'The assertion is not signed by the registered key');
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

  /** Both steps at once, where a signature can be checked on the spot. A browser checks it first and calls the two itself. */
  authenticate(header) {
    const seen = this.presented(header);
    return this.admit(seen, this.crypto.verify(seen.agency.key, seen.data, seen.signature));
  }

  accountFor(agency, sub) {
    const account = this.subs.get(`${agency.id}\n${sub}`);
    if (!account) throw new Refused(404, 'unknown_person', 'No one has signed in to this agency with that identifier');
    return account;
  }

  /** The agency says whom it lists, for which of its forms and as what. That is all Login with America learns of a representative's licence. */
  setStanding(agency, sub, body) {
    const account = this.accountFor(agency, sub);
    const forms = body?.forms ?? {};
    if (typeof forms !== 'object' || Array.isArray(forms)) throw new Refused(400, 'bad_standing', 'forms is an object: a form’s id, then what you list this person as');
    const listed = {};
    for (const [id, as] of Object.entries(forms)) {
      const form = agency.forms.get(id);
      if (!form?.standing) throw new Refused(400, 'unknown_form', `You have no form "${id}" that needs a listed representative`);
      if (!Object.hasOwn(form.designations, as)) throw new Refused(400, 'unknown_designation', `On ${form.number} a representative is one of: ${Object.keys(form.designations).join(', ')}`);
      listed[id] = as;
    }
    const organization = body?.organization ?? null;
    if (organization !== null && !(agency.organizations ?? []).some((o) => o.id === organization)) throw new Refused(400, 'unknown_organization', 'You have not registered that organization');
    const key = `${agency.id}\n${account}`;
    if (Object.keys(listed).length) this.standing.set(key, { forms: listed, organization });
    else this.standing.delete(key);
    this.log(`agency:${agency.id}`, 'standing', { agency: agency.id, representative: sub, forms: Object.keys(listed) });
    return { representative: sub, forms: listed, organization: Object.keys(listed).length ? organization : null };
  }

  standingFor(agency) {
    const list = [];
    for (const [key, entry] of this.standing) {
      const [id, account] = key.split('\n');
      if (id === agency.id) list.push({ representative: this.sub(id, account), forms: entry.forms, organization: entry.organization });
    }
    return list;
  }

  owned(agency, id) {
    const appointment = this.appointments.get(id);
    if (!appointment || appointment.agency !== agency.id) throw new Refused(404, 'not_found', 'No appointment of yours has this id');
    return appointment;
  }

  appointmentsFor(agency, { state, representative, person } = {}) {
    return [...this.appointments.values()].filter((g) => g.agency === agency.id).map((g) => this.agencyView(g)).filter((v) => (!state || v.state === state) && (!representative || v.representative === representative) && (!person || v.person === person));
  }

  /** The agency writes the appointment into its own file. Until it does, nobody can act on it. */
  record(agency, id, body) {
    const appointment = this.owned(agency, id);
    if (appointment.state !== 'pending') throw new Refused(409, 'not_pending', `This appointment is ${appointment.state}, not waiting to be recorded`);
    const reference = body?.record ?? null;
    if (reference !== null && !/^[A-Za-z0-9._-]{1,64}$/.test(reference)) throw new Refused(400, 'bad_record', 'record is your own reference: up to 64 letters, digits, dots, dashes or underscores. It must not identify the person');
    appointment.record = reference;
    this.move(appointment, 'active', `agency:${agency.id}`);
    this.replace(appointment);
    return this.agencyView(appointment);
  }

  refuse(agency, id, body) {
    const appointment = this.owned(agency, id);
    if (appointment.state !== 'pending') throw new Refused(409, 'not_pending', `This appointment is ${appointment.state}, not waiting to be recorded`);
    if (!Object.hasOwn(REASONS.refuse, body?.reason ?? '')) throw new Refused(400, 'bad_reason', `reason is one of: ${Object.keys(REASONS.refuse).join(', ')}`);
    appointment.reason = body.reason;
    this.move(appointment, 'refused', `agency:${agency.id}`);
    return this.agencyView(appointment);
  }

  endByAgency(agency, id, body) {
    const appointment = this.owned(agency, id);
    if (appointment.state !== 'active') throw new Refused(409, 'not_active', `This appointment is ${appointment.state}`);
    if (!Object.hasOwn(REASONS.end, body?.reason ?? '')) throw new Refused(400, 'bad_reason', `reason is one of: ${Object.keys(REASONS.end).join(', ')}`);
    this.finish(appointment, 'agency', body.reason);
    return this.agencyView(appointment);
  }

  /**
   * A representative has signed in to the agency and wants to work on this person's file.
   * The agency asks for proof that the appointment stands at this moment. The proof lasts two minutes and names the one who is acting.
   */
  acting(agency, id, body) {
    const appointment = this.stands(this.owned(agency, id));
    return this.proof(appointment, this.accountFor(agency, body?.representative), `agency:${agency.id}`);
  }

  stands(appointment) {
    this.lapse(appointment);
    if (appointment.state !== 'active') throw new Refused(409, 'not_active', `This appointment is ${appointment.state}`);
    return appointment;
  }

  /** Proof that `actor` may act under an appointment right now, whoever asked for it. The person sees each one. */
  proof(appointment, actor, asker) {
    const agency = this.agencies.get(appointment.agency);
    const form = agency.forms.get(appointment.form);
    const entry = this.standing.get(`${agency.id}\n${actor}`);
    const listed = !form.standing || !!entry?.forms[form.id];
    const named = appointment.organization ? entry?.organization === appointment.organization : actor === appointment.representative;
    if (!named) throw new Refused(403, 'not_the_representative', 'The person did not appoint this representative');
    if (!listed) throw new Refused(403, 'no_standing', asker === 'representative' ? `${cap(agency.said)} no longer lists you for ${form.number}` : `You no longer list this representative for ${form.number}`);
    const at = Math.floor(this.now() / 1000);
    const assertion = this.sign('login-acting+jwt', { ...this.claims(appointment, actor), exp: at + this.limits.acting });
    appointment.uses.push({ at: this.now(), by: actor });
    this.log(asker, 'acted', { ...this.facts(appointment), acting: this.sub(agency.id, actor) });
    return { assertion, expires_in: this.limits.acting };
  }

  auditFor(agency) {
    return this.entries.filter((e) => e.agency === agency.id).map(({ seq, at, actor, action, appointment, form, person, representative, acting, state, hash }) => ({ seq, at, actor, action, appointment, form, person, representative, acting, state, hash }));
  }

  // ---- A person, signed in with America. In this sketch the demo signs in as an invented person ----

  signIn(id) {
    const account = this.accounts.get(id);
    if (!account) throw new Refused(404, 'unknown_account', 'No such account');
    const token = this.crypto.random(32);
    this.sessions.set(this.crypto.sha(token), account.id);
    // The demo signs in again on every page it opens. Keep the newest.
    while (this.sessions.size > 60) this.sessions.delete(this.sessions.keys().next().value);
    return { token, account: account.id, name: account.name, verified: account.verified };
  }

  /** Sessions are kept by the hash of a long random token, so looking one up gives nothing away about the others. */
  session(header) {
    const token = /^Bearer (\S+)$/.exec(header ?? '')?.[1];
    const account = token ? this.sessions.get(this.crypto.sha(token)) : undefined;
    if (!account) throw new Refused(401, 'not_signed_in', 'Sign in with America first');
    return this.accounts.get(account);
  }

  me(account) {
    const listed = [];
    for (const [key, entry] of this.standing) {
      const [agency, id] = key.split('\n');
      if (id === account.id) listed.push({ agency, forms: entry.forms, organization: entry.organization });
    }
    return { account: account.id, name: account.name, verified: account.verified, listed };
  }

  mayTakePart(account, agency) {
    if (!account.verified) throw new Refused(403, 'not_verified', 'Verify your identity in America first. Both people have to be verified');
    if (!this.known.has(`${agency.id}\n${account.id}`)) throw new Refused(409, 'not_known_here', `Sign in to ${agency.said} once first, so it knows which of its records are yours`);
  }

  listed(agency, form, account) {
    if (!form.standing) return { designation: null, organization: null };
    const entry = this.standing.get(`${agency.id}\n${account}`);
    if (!entry?.forms[form.id]) throw new Refused(403, 'no_standing', `${cap(agency.said)} has not listed you for ${form.number}. That is ${agency.said}’s decision, and it is made there`);
    return { designation: entry.forms[form.id], organization: entry.organization };
  }

  /** What was chosen from the form. Nothing here is typed: every value is an id the template offers, or a year. */
  choices(form, body, within) {
    const wanted = body.acts ?? [];
    if (!Array.isArray(wanted) || wanted.some((id) => !form.acts.some((a) => a.id === id))) throw new Refused(400, 'unknown_act', `On ${form.number} the acts are: ${form.acts.map((a) => a.id).join(', ')}`);
    const acts = form.acts.filter((a) => !a.optional || wanted.includes(a.id)).map((a) => a.id);
    if (form.choose && acts.length < form.choose) throw new Refused(400, 'choose_acts', `${form.number} needs at least ${form.choose} of its acts chosen`);
    let matters = null;
    if (form.matters) {
      matters = form.matters.map((m) => m.id).filter((id) => Array.isArray(body.matters) && body.matters.includes(id));
      if (!matters.length || matters.length !== new Set(body.matters).size) throw new Refused(400, 'bad_matters', `Name the matters, from: ${form.matters.map((m) => m.id).join(', ')}. “All” is not a choice on ${form.number}`);
    } else if (body.matters !== undefined) throw new Refused(400, 'bad_matters', `${form.number} does not name matters`);
    let periods = null;
    if (form.periods) {
      const latest = new Date(this.now()).getUTCFullYear() + form.periods.future;
      periods = Array.isArray(body.periods) ? [...new Set(body.periods)].sort() : [];
      if (!periods.length || periods.length > 40 || periods.some((y) => !Number.isInteger(y) || y < 1900 || y > latest)) throw new Refused(400, 'bad_periods', `Name each year, none later than ${latest}. “All years” is not a choice on ${form.number}`);
    } else if (body.periods !== undefined) throw new Refused(400, 'bad_periods', `${form.number} does not name years`);
    if (within && (acts.some((a) => !within.acts.includes(a)) || matters?.some((m) => !within.matters.includes(m)) || periods?.some((y) => !within.periods.includes(y)))) {
      throw new Refused(422, 'wider', 'You can take things out of a request. Adding to it takes a new request');
    }
    return { acts, matters, periods };
  }

  term(form, body) {
    if (!form.terms) {
      if (body.term !== undefined && body.term !== null) throw new Refused(400, 'bad_term', `${form.number} lasts until someone ends it`);
      return null;
    }
    if (!form.terms.includes(body.term ?? null) || body.term === undefined) throw new Refused(400, 'bad_term', `Choose how long: ${form.terms.map((t) => (t === null ? 'null for no end' : `${t} days`)).join(', ')}`);
    return body.term === null ? null : this.now() + body.term * DAY;
  }

  /** Either side can start. Whoever starts signs first and gets a code to hand to the other. Nobody is looked up. */
  start(account, body) {
    if (!body || typeof body !== 'object') throw new Refused(400, 'bad_request', 'Send a JSON object');
    const words = [...FREE_TEXT, 'person', 'representative', 'email', 'ssn', 'name'].find((f) => f in body);
    if (words) throw new Refused(400, FREE_TEXT.includes(words) ? 'words_refused' : 'lookup_refused', FREE_TEXT.includes(words) ? `Leave out "${words}". A request is choices from the agency’s form and nothing else` : `Leave out "${words}". Nobody is looked up: you get a code and hand it to the other person yourself`);
    const agency = this.agencies.get(body.agency);
    const form = agency?.forms.get(body.form);
    if (!form) throw new Refused(404, 'unknown_form', 'No agency has registered that form');
    const rule = SIGNATURES[form.signature];
    if (rule) throw new Refused(422, rule.code, `${cap(agency.said)} ${rule.says}.`);
    if (body.as !== 'representative' && body.as !== 'person') throw new Refused(400, 'bad_as', 'as is "representative" or "person": which of the two you are');
    this.mayTakePart(account, agency);
    if ((this.reported.get(account.id) ?? 0) >= this.limits.reports) throw new Refused(403, 'paused', 'People reported requests from this account. It cannot start another until someone at Login with America has looked');
    if ([...this.requests.values()].filter((r) => r.starter === account.id && OPEN.includes(r.state)).length >= this.limits.open) throw new Refused(429, 'too_many_open', `One account has at most ${this.limits.open} requests waiting at a time`);
    const now = this.now();
    const request = { id: `req_${this.crypto.uuid().replaceAll('-', '')}`, agency: agency.id, form: form.id, as: body.as, starter: account.id, person: null, representative: null, organization: null, until: null, keep: false, state: 'waiting', created: now, expires: now + (form.pending ?? this.limits.pending) * DAY, opened: null, appointment: null };
    if (body.as === 'representative') {
      const listed = this.listed(agency, form, account.id);
      if (form.names === 'organization' && !listed.organization) throw new Refused(403, 'no_standing', `${cap(agency.said)} has not listed you with an organization for ${form.number}`);
      if (form.declares && body.declaration !== true) throw new Refused(400, 'no_declaration', `Send declaration: true. It is your signature on the declaration ${form.number} asks of a representative`);
      if ('term' in body || 'keep' in body) throw new Refused(400, 'persons_choice', 'How long it lasts, and whether earlier appointments are kept, are for the person to choose');
      Object.assign(request, { representative: account.id, organization: form.names === 'organization' ? listed.organization : null, asked: this.choices(form, body), signed: { representative: now } });
    } else {
      if (form.names === 'organization' && !(agency.organizations ?? []).some((o) => o.id === body.organization)) throw new Refused(400, 'unknown_organization', `${form.number} appoints an organization ${agency.said} recognizes. Name one by its id`);
      Object.assign(request, { person: account.id, organization: form.names === 'organization' ? body.organization : null, asked: this.choices(form, body), until: this.term(form, body), keep: form.keep === true && body.keep === true, signed: { person: now } });
    }
    do request.code = Array.from({ length: 8 }, () => ALPHABET[this.crypto.pick(ALPHABET.length)]).join('');
    while (this.codes.has(request.code));
    this.codes.set(request.code, request.id);
    this.requests.set(request.id, request);
    this.log('service', 'asked', { form: `${agency.id}/${form.id}`, by: body.as });
    return this.requestView(request, account);
  }

  /** The other person enters the code. The first verified person to do so is the only one who can answer it. */
  open(account, text) {
    const hour = Math.floor(this.now() / 3600000);
    const tried = this.tries.get(account.id);
    const wrong = tried?.hour === hour ? tried.count : 0;
    if (wrong >= this.limits.tries) throw new Refused(429, 'too_many_tries', 'Too many codes that matched nothing. Try again in an hour', { retry_after: 3600 - Math.floor((this.now() % 3600000) / 1000) });
    this.tick();
    const request = this.requests.get(this.codes.get(String(text ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')));
    if (request?.starter === account.id) throw new Refused(409, 'own_request', 'This is your own request. The code is for the other person');
    if (!request || !OPEN.includes(request.state) || (request.opened && request.opened.account !== account.id)) {
      this.tries.set(account.id, { hour, count: wrong + 1 });
      throw new Refused(404, 'no_such_code', 'No open request has this code');
    }
    const agency = this.agencies.get(request.agency);
    const form = agency.forms.get(request.form);
    this.mayTakePart(account, agency);
    if (request.as === 'person') {
      const listed = this.listed(agency, form, account.id);
      if (request.organization && listed.organization !== request.organization) throw new Refused(403, 'no_standing', `${cap(agency.said)} has not listed you with the organization this person named`);
    }
    if (!request.opened) {
      request.opened = { account: account.id, at: this.now() };
      request.state = 'opened';
      this.log('service', 'opened', { form: `${agency.id}/${form.id}` });
    }
    return this.requestView(request, account);
  }

  answering(account, id) {
    this.tick();
    const request = this.requests.get(id);
    if (!request || request.opened?.account !== account.id) throw new Refused(404, 'not_found', 'No request is waiting for you with this id');
    if (request.state !== 'opened') throw new Refused(409, 'closed', `This request is ${request.state}`);
    return request;
  }

  /** The person signs. They may take acts, matters and years out of what was asked, and never add. */
  approve(account, id, body = {}) {
    const request = this.answering(account, id);
    if (request.as !== 'representative') throw new Refused(409, 'wrong_step', 'You started this one. It waits for the representative to accept');
    const words = FREE_TEXT.find((f) => f in body);
    if (words) throw new Refused(400, 'words_refused', `Leave out "${words}". An answer is choices from the agency’s form and nothing else`);
    const agency = this.agencies.get(request.agency);
    const form = agency.forms.get(request.form);
    this.mayTakePart(account, agency);
    const chosen = this.choices(form, body, request.asked);
    return this.appoint(request, account, { person: account.id, representative: request.representative, ...chosen, until: this.term(form, body), keep: form.keep === true && body.keep === true });
  }

  /** The representative signs a request the person started, with the form's declaration where it has one. */
  accept(account, id, body = {}) {
    const request = this.answering(account, id);
    if (request.as !== 'person') throw new Refused(409, 'wrong_step', 'You started this one. It waits for the person to approve');
    const agency = this.agencies.get(request.agency);
    const form = agency.forms.get(request.form);
    this.mayTakePart(account, agency);
    const listed = this.listed(agency, form, account.id);
    if (request.organization && listed.organization !== request.organization) throw new Refused(403, 'no_standing', `${cap(agency.said)} no longer lists you with the organization this person named`);
    if (form.declares && body.declaration !== true) throw new Refused(400, 'no_declaration', `Send declaration: true. It is your signature on the declaration ${form.number} asks of a representative`);
    return this.appoint(request, account, { person: request.person, representative: account.id, ...request.asked, until: request.until, keep: request.keep });
  }

  appoint(request, account, chosen) {
    const now = this.now();
    const agency = this.agencies.get(request.agency);
    const form = agency.forms.get(request.form);
    const signed = { person: request.signed.person ?? now, representative: form.declares ? request.signed.representative ?? now : null };
    const appointment = { id: `apt_${this.crypto.uuid().replaceAll('-', '')}`, agency: agency.id, form: form.id, organization: request.organization, designation: this.standing.get(`${agency.id}\n${chosen.representative}`)?.forms[form.id] ?? null, ...chosen, signed, state: form.records ? 'pending' : 'active', record: null, reason: null, endedBy: null, created: now, events: [], uses: [] };
    appointment.events.push({ state: appointment.state, at: now });
    this.appointments.set(appointment.id, appointment);
    Object.assign(request, { state: 'signed', appointment: appointment.id });
    this.codes.delete(request.code);
    this.log('service', 'signed', this.facts(appointment));
    if (appointment.state === 'active') this.replace(appointment);
    return this.view(appointment, account);
  }

  decline(account, id) {
    const request = this.answering(account, id);
    this.close(request, 'declined');
    return { id: request.id, state: request.state };
  }

  /** "I wasn't expecting this." It declines, and counts against whoever sent it. */
  report(account, id) {
    const request = this.answering(account, id);
    this.close(request, 'declined');
    this.reported.set(request.starter, (this.reported.get(request.starter) ?? 0) + 1);
    this.log('service', 'reported', { form: `${request.agency}/${request.form}` });
    return { id: request.id, state: request.state };
  }

  cancel(account, id) {
    const request = this.requests.get(id);
    if (!request || request.starter !== account.id) throw new Refused(404, 'not_found', 'No request of yours has this id');
    if (!OPEN.includes(request.state)) throw new Refused(409, 'closed', `This request is ${request.state}`);
    this.close(request, 'cancelled');
    return this.requestView(request, account);
  }

  close(request, state) {
    request.state = state;
    this.codes.delete(request.code);
    this.log('service', state, { form: `${request.agency}/${request.form}` });
  }

  requestsOf(account) {
    this.tick();
    return [...this.requests.values()].filter((r) => r.starter === account.id || (r.opened?.account === account.id && r.state === 'opened')).map((r) => this.requestView(r, account));
  }

  appointmentsOf(account) {
    this.tick();
    const mine = [...this.appointments.values()];
    return {
      for_me: mine.filter((g) => g.person === account.id).map((g) => this.view(g, account)),
      by_me: mine.filter((g) => this.actsUnder(g, account.id)).map((g) => this.view(g, account)),
    };
  }

  actsUnder(appointment, account) {
    if (appointment.representative === account) return true;
    return !!appointment.organization && this.standing.get(`${appointment.agency}\n${account}`)?.organization === appointment.organization;
  }

  /** The person ends it, or the representative withdraws. Either takes effect at once. */
  end(account, id) {
    const appointment = this.appointments.get(id);
    const by = appointment?.person === account.id ? 'person' : appointment && this.actsUnder(appointment, account.id) ? 'representative' : null;
    if (!by) throw new Refused(404, 'not_found', 'No appointment of yours has this id');
    if (!LIVE.includes(appointment.state)) throw new Refused(409, 'not_active', `This appointment is ${appointment.state}`);
    this.finish(appointment, by, by === 'person' ? 'revoked' : 'withdrawn');
    return this.view(appointment, account);
  }

  /**
   * The representative starts from America: they choose someone they act for and go to the agency with proof of it.
   * The agency then needs no list of a representative's clients and no way to switch between them.
   */
  visit(account, id) {
    const appointment = this.appointments.get(id);
    if (!appointment || !this.actsUnder(appointment, account.id)) throw new Refused(404, 'not_found', 'No appointment you act under has this id');
    return { ...this.proof(this.stands(appointment), account.id, 'representative'), agency: appointment.agency };
  }

  // ---- What both sides share ----

  move(appointment, state, actor) {
    appointment.state = state;
    appointment.events.push({ state, at: this.now() });
    this.log(actor, state === 'active' ? 'recorded' : state, this.facts(appointment));
  }

  finish(appointment, by, reason) {
    appointment.endedBy = by;
    appointment.reason = reason;
    this.move(appointment, 'ended', by === 'agency' ? `agency:${appointment.agency}` : by);
  }

  lapse(appointment) {
    if (appointment.state === 'active' && appointment.until !== null && this.now() >= appointment.until) this.finish(appointment, 'service', 'expired');
  }

  /** The appointments a new one would end, by the rule its form carries. */
  ends(agency, form, person, chosen, except) {
    if (!form.replaces || form.replaces === 'none' || (form.keep && chosen.keep)) return [];
    return [...this.appointments.values()].filter((g) => {
      if (g.id === except || g.agency !== agency.id || g.person !== person || g.state !== 'active') return false;
      if (form.replaces === 'agency') return agency.forms.get(g.form).replaces === 'agency';
      if (g.form !== form.id) return false;
      if (form.replaces === 'form') return true;
      return shared(g.matters ?? [], chosen.matters ?? []) && (!g.periods || shared(g.periods, chosen.periods ?? []));
    });
  }

  replace(appointment) {
    const agency = this.agencies.get(appointment.agency);
    for (const earlier of this.ends(agency, agency.forms.get(appointment.form), appointment.person, appointment, appointment.id)) this.finish(earlier, 'service', 'replaced');
  }

  tick() {
    const now = this.now();
    for (const request of this.requests.values()) if (OPEN.includes(request.state) && now >= request.expires) this.close(request, 'expired');
    for (const appointment of this.appointments.values()) this.lapse(appointment);
  }

  /** A browser cannot sign on the spot. There the statement leaves in a wrapper, and `local.mjs` signs it before anyone reads it. */
  sign(typ, claims) {
    const data = `${b64({ alg: 'ES256', typ })}.${b64(claims)}`;
    const signature = this.crypto.sign(data);
    return signature === null ? { unsigned: data } : `${data}.${signature}`;
  }

  /** Everything that has happened, as plain data, and the way back from it. */
  snapshot() {
    return { maps: Object.fromEntries(KEPT.map((name) => [name, [...this[name]]])), entries: this.entries, chain: this.chain };
  }

  restore(state) {
    for (const name of KEPT) this[name] = new Map(state.maps[name]);
    Object.assign(this, { entries: state.entries, chain: state.chain });
  }

  /** In the form the standards give: the person is the subject, the one acting is `act` (RFC 8693) and what they may do is `authorization_details` (RFC 9396). */
  claims(appointment, actor = appointment.representative) {
    const details = { type: 'representation', form: `${appointment.agency}/${appointment.form}`, actions: appointment.acts, until: iso(appointment.until) };
    if (appointment.matters) details.matters = appointment.matters;
    if (appointment.periods) details.periods = appointment.periods;
    const act = { sub: this.sub(appointment.agency, actor) };
    if (appointment.organization) act.org = appointment.organization;
    const as = this.standing.get(`${appointment.agency}\n${actor}`)?.forms[appointment.form] ?? (actor === appointment.representative ? appointment.designation : null);
    if (as) act.as = as;
    return { iss: this.issuer, aud: appointment.agency, iat: Math.floor(this.now() / 1000), jti: this.crypto.uuid(), appointment: appointment.id, sub: this.sub(appointment.agency, appointment.person), act, authorization_details: [details], signed: { person: iso(appointment.signed.person), representative: iso(appointment.signed.representative) }, record: appointment.record };
  }

  facts(appointment) {
    return { appointment: appointment.id, agency: appointment.agency, form: `${appointment.agency}/${appointment.form}`, person: this.sub(appointment.agency, appointment.person), representative: this.sub(appointment.agency, appointment.representative), state: appointment.state };
  }

  /** What the agency gets: its own identifiers for the two people, the choices, and the statement to keep in its file. Never a name. */
  agencyView(appointment) {
    return {
      id: appointment.id, form: appointment.form, state: appointment.state, person: this.sub(appointment.agency, appointment.person), representative: this.sub(appointment.agency, appointment.representative), organization: appointment.organization, as: appointment.designation,
      acts: appointment.acts, matters: appointment.matters, periods: appointment.periods, until: iso(appointment.until), keep: appointment.keep, signed: { person: iso(appointment.signed.person), representative: iso(appointment.signed.representative) },
      record: appointment.record, reason: appointment.state === 'active' ? null : appointment.reason, ended_by: appointment.endedBy, events: appointment.events.map((e) => ({ state: e.state, at: iso(e.at) })),
      statement: this.sign('login-appointment+jwt', this.claims(appointment)),
    };
  }

  drawn(agency, form) {
    return { agency: { id: agency.id, name: agency.name, said: agency.said, invented: agency.invented === true, record: agency.record }, form: { id: form.id, number: form.number, name: form.name, does: form.does, records: form.records, declares: form.declares, never: form.never, terms: form.terms ?? null, keep: form.keep === true, choose: form.choose ?? 0, future: form.periods?.future ?? null } };
  }

  words(form, { acts, matters, periods }) {
    return { acts: form.acts.filter((a) => acts.includes(a.id)), matters: matters ? form.matters.filter((m) => matters.includes(m.id)) : null, periods };
  }

  who(agency, form, account, organization) {
    const entry = this.standing.get(`${agency.id}\n${account}`);
    const name = this.accounts.get(account).name;
    return { name, organization: organization ? agency.organizations.find((o) => o.id === organization).name : null, listed_as: form.standing ? form.designations[entry?.forms[form.id]] ?? null : null, verified: true };
  }

  requestView(request, account) {
    const agency = this.agencies.get(request.agency);
    const form = agency.forms.get(request.form);
    const view = { id: request.id, state: request.state, started_by: request.as, ...this.drawn(agency, form), asked: this.words(form, request.asked), expires_at: iso(request.expires), appointment: request.appointment };
    if (request.starter === account.id) {
      // The one who started it sees the code and whether it has been opened, and never by whom.
      if (OPEN.includes(request.state)) view.code = `${request.code.slice(0, 4)}-${request.code.slice(4)}`;
      view.yours = true;
      return view;
    }
    view.yours = false;
    view.offered = { acts: form.acts, matters: form.matters ?? null };
    if (request.as === 'representative') {
      view.from = this.who(agency, form, request.representative, request.organization);
      view.ends = this.ends(agency, form, account.id, { ...request.asked, keep: false }).map((g) => this.label(g));
    } else {
      view.from = { name: this.accounts.get(request.person).name, verified: true };
      view.organization = request.organization ? agency.organizations.find((o) => o.id === request.organization).name : null;
      view.until = iso(request.until);
    }
    return view;
  }

  label(appointment) {
    const agency = this.agencies.get(appointment.agency);
    return { id: appointment.id, who: appointment.organization ? agency.organizations.find((o) => o.id === appointment.organization).name : this.accounts.get(appointment.representative).name, form: agency.forms.get(appointment.form).number };
  }

  /** What a person sees of an appointment. The one it is about also sees each time it was used. */
  view(appointment, account) {
    const agency = this.agencies.get(appointment.agency);
    const form = agency.forms.get(appointment.form);
    const mine = appointment.person === account.id;
    const view = {
      id: appointment.id, state: appointment.state, ...this.drawn(agency, form), ...this.words(form, appointment), until: iso(appointment.until), since: iso(appointment.created),
      person: this.accounts.get(appointment.person).name, representative: this.who(agency, form, appointment.representative, appointment.organization),
      recorded: appointment.state === 'active' && form.records, record: appointment.record,
      reason: appointment.state === 'refused' ? REASONS.refuse[appointment.reason] : appointment.state === 'ended' ? (REASONS.end[appointment.reason] ?? appointment.reason) : null, ended_by: appointment.endedBy,
    };
    if (mine) view.used = appointment.uses.map((u) => ({ at: iso(u.at), by: this.accounts.get(u.by).name }));
    return view;
  }
}
