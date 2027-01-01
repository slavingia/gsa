import { createHash, generateKeyPairSync, randomUUID, sign } from 'node:crypto';

import { contextOf, makeReplyKey, makeSigningKey, open, publicJwk, seal, unb64u } from '../notify/envelope.mjs';

// The mock of Forms: an agency publishes a form, someone signed in fills it in on their phone, and it goes up sealed to
// that agency. The routes, the fields and the refusals follow the identity-idp draft (`hosted_forms_enabled`). The agency
// is played here as well, with keys of its own: it opens what it got, says it has it, asks a question and then decides.
// The agency, its form and the people are all invented.

const MINUTE = 60_000;
const DAY = 86_400_000;
const STARTED_HOURS = 24;
const STARTS_PER_HOUR = 20;
export const MAX_BYTES = 1_000_000;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const VERIFIED = ['given_name', 'family_name', 'birthdate', 'address', 'phone', 'social_security_number'];
const ACR = { verified: 'urn:acr.login.gov:verified', plain: 'urn:acr.login.gov:auth-only' };

const SCHEMA = 'https://slavingia.github.io/gsa/schema/form.v1.json';
/** What the sample agency has published, in the schema at ../schema/. The second needs nothing but a signed-in account. */
export const PUBLISHED = [
  {
    id: '5f0c1b9e-7a52-4c1d-9a55-0d6f3b0c7e21',
    version: 1,
    prefill: ['given_name', 'family_name', 'birthdate', 'address'],
    retention_days: 30,
    definition: {
      $schema: SCHEMA,
      name: 'Volunteer application',
      sign: 'These answers are true, and I’m applying to volunteer.',
      fields: [
        { name: 'name', type: 'fact', fact: 'FullName' },
        { name: 'born', type: 'fact', fact: 'BirthDate' },
        { name: 'mail', type: 'fact', fact: 'MailingAddress' },
        { name: 'work', ask: 'What would you like to do?', type: 'choice', options: ['Greet visitors', 'Look after trails', 'Help in the archive'] },
        { name: 'hours', ask: 'How many hours a week can you give?', type: 'number', min: 1, max: 20 },
        { name: 'start', ask: 'When can you start?', type: 'date' },
        { name: 'before', ask: 'Have you volunteered here before?', type: 'yesno', then: [{ name: 'where', ask: 'Where?', type: 'text', max: 80 }] },
      ],
    },
  },
  {
    id: 'c0a8f6d4-2b1e-4f7a-8c93-6e5d4b3a2f10',
    version: 2,
    prefill: [],
    retention_days: 14,
    definition: {
      $schema: SCHEMA,
      name: 'Visit feedback',
      fields: [
        { name: 'again', ask: 'Would you come again?', type: 'yesno' },
        { name: 'better', ask: 'What could be better?', type: 'long', optional: true },
      ],
    },
  },
];

const AGENCY = { issuer: 'urn:example:agency:sample', name: 'Bureau of Lakes and Ferries' };

const sha = (text) => createHash('sha256').update(text).digest('base64url');
const part = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const thumbprint = ({ crv, kty, x, y }) => sha(JSON.stringify({ crv, kty, x, y }));
const digests = (envelopes) => Object.fromEntries(Object.entries(envelopes).map(([kid, { epk, salt, iv, ct, sig }]) => [kid, sha([epk, salt, iv, ct, sig].join('\n'))]));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const wellFormed = (e) => !!e && typeof e === 'object' && e.v === 1 && ['epk', 'salt', 'iv', 'ct', 'sig'].every((name) => typeof e[name] === 'string' && /^[\w-]+$/.test(e[name]));

async function authentic({ epk, salt, iv, ct, sig }, context, jwk) {
  const key = await crypto.subtle.importKey('jwk', publicJwk(jwk), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  return crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, unb64u(sig), new TextEncoder().encode([contextOf(context), epk, salt, iv, ct].join('\n')));
}

/**
 * `desk` plays the agency by itself: it picks a form up when its sender next looks at their list, asks one question and
 * decides once that is answered. `refuse` is a refusal every start gets, such as `password_needed`.
 */
export function createForms({ idp, issuer, now = () => Date.now(), published = PUBLISHED, desk = true, refuse = null }) {
  const base = issuer.replace(/\/$/, '');
  const forms = new Map(published.map((form) => [form.id, { ...form, definition: JSON.stringify(form.definition, null, 2) }]));
  const submissions = new Map();
  const starts = new Map();
  const iso = (at) => new Date(at).toISOString();
  const answer = (status, json) => ({ status, json });
  const no = (status, error, more = {}) => answer(status, { error, ...more });

  const newKey = async (role) => {
    const [forSeal, forSign] = [await makeReplyKey(), await makeSigningKey()];
    return { role, kid: thumbprint(forSeal.jwk), seal: forSeal, sign: forSign };
  };
  let keys = null;
  /** The agency's current key and its spare. Making them is slow enough to wait until something needs them. */
  const agencyKeys = () => (keys ??= Promise.all([newKey('current'), newKey('spare')]));
  const shown = (all) => all.map(({ kid, role, seal: s, sign: g }) => ({ kid, role, seal: s.jwk, sign: g.jwk }));

  // Login.gov signs ID tokens with RS256, and its word about a form with the same key. The rest of this mock signs ES256.
  let signer = null;
  const signing = () => {
    if (!signer) {
      const pair = generateKeyPairSync('rsa', { modulusLength: 2048 });
      const { n, e } = pair.publicKey.export({ format: 'jwk' });
      signer = { key: pair.privateKey, jwk: { kty: 'RSA', n, e, alg: 'RS256', use: 'sig', kid: sha(JSON.stringify({ e, kty: 'RSA', n })) } };
    }
    return signer;
  };

  const person = (bearer) => {
    try {
      return bearer ? { id: idp.accountId(bearer), ...idp.account(bearer) } : null;
    } catch {
      return null;
    }
  };
  const reference = (form) => ({ id: form.id, version: form.version, digest: sha(form.definition) });
  const nameOf = (form) => JSON.parse(form.definition).name;
  const needsVerified = (form) => form.prefill.some((name) => VERIFIED.includes(name));
  const shares = (form, who) => {
    const { profile, email } = who;
    const all = { email, given_name: profile?.given_name, family_name: profile?.family_name, birthdate: profile?.birthdate, address: profile?.address ? { formatted: profile.address.replace(', ', '\n') } : undefined };
    return Object.fromEntries(form.prefill.filter((name) => all[name]).map((name) => [name, all[name]]));
  };

  const up = (s, about, device) => ({ agency: s.issuer, recipient: s.subject, reply: about, device });
  const down = (s, letter) => ({ agency: s.issuer, recipient: s.subject, category: 'status', template: `form/${s.id}/${letter}`, device: s.device });
  const answersFor = (s) => `form/${s.form.id}/${s.form.version}/${s.id}`;

  /** What is wrong with envelopes from a phone, or null. What is inside can't be checked here. */
  async function trouble(envelopes, recipients, context, jwk) {
    if (!envelopes || typeof envelopes !== 'object' || Array.isArray(envelopes) || !Object.values(envelopes).length) return no(422, 'invalid_envelope');
    if (Object.values(envelopes).some((e) => JSON.stringify(e).length > MAX_BYTES)) return no(413, 'too_large');
    if (!Object.values(envelopes).every(wellFormed)) return no(422, 'invalid_envelope');
    if (!same(Object.keys(envelopes).sort(), [...recipients].sort())) return no(409, 'keys_changed');
    for (const envelope of Object.values(envelopes)) if (!(await authentic(envelope, context, jwk).catch(() => false))) return no(422, 'invalid_signature');
    return null;
  }

  const receipt = (s) => ({ id: s.id, form: { ...reference(s.form), name: nameOf(s.form) }, agency: AGENCY.name, status: s.status, submitted_at: iso(s.at), expires_at: iso(s.until), ...(s.had ? { acknowledged_at: iso(s.had) } : {}), device: s.device, statement: s.statement });

  function state(s) {
    const { key, jwk } = signing();
    const claims = { iss: `${base}/`, aud: s.issuer, sub: s.subject, iat: Math.floor(s.at / 1000), jti: randomUUID(), acr: needsVerified(s.form) ? ACR.verified : ACR.plain, ...(needsVerified(s.form) ? { verified_at: Math.floor((s.at - 90 * DAY) / 1000) } : {}), submission: s.id, form: reference(s.form), device: s.device, shared: s.form.prefill, envelopes: digests(s.envelopes), identity: digests(s.identity) };
    const text = `${part({ alg: 'RS256', typ: 'form-statement+jwt', kid: jwk.kid })}.${part(claims)}`;
    return `${text}.${sign('sha256', Buffer.from(text), key).toString('base64url')}`;
  }

  async function start(form, who, body) {
    if (refuse) return no(403, refuse, { url: { password_needed: `${base}/login/password`, second_factor_needed: `${base}/users/two_factor_authentication`, identity_verification_needed: `${base}/verify` }[refuse] });
    if (body.version !== form.version) return no(409, 'version_changed', { version: form.version });
    if (needsVerified(form) && !who.identity_verified) return no(403, 'identity_verification_needed', { url: `${base}/verify` });
    if (!Array.isArray(body.consent) || !same([...body.consent].sort(), [...form.prefill].sort())) return no(422, 'consent_needed', { prefill: form.prefill });
    const recent = (starts.get(who.id) ?? []).filter((at) => now() - at < 60 * MINUTE);
    if (recent.length >= STARTS_PER_HOUR) return no(429, 'rate_limited');
    starts.set(who.id, [...recent, now()]);

    const all = await agencyKeys();
    const s = { id: randomUUID(), owner: who.id, issuer: AGENCY.issuer, subject: sha(`${who.id}:${AGENCY.issuer}`).slice(0, 36), form, keys: all, status: 'started', until: now() + STARTED_HOURS * 60 * MINUTE, prefill: shares(form, who), identity: {}, letters: [], wrote: [] };
    // What the person agreed to share is sealed to the agency now, with a key made for this and forgotten.
    if (form.prefill.length) {
      const once = await makeSigningKey();
      s.identityJwk = once.jwk;
      for (const { kid, seal: to } of all) s.identity[kid] = await seal({ body: s.prefill, context: { agency: s.issuer, recipient: s.subject, category: 'status', template: `form/${s.id}/identity`, device: kid }, deviceJwk: to.jwk, signingJwk: once.privateJwk });
    }
    submissions.set(s.id, s);
    return answer(201, { id: s.id, issuer: s.issuer, subject: s.subject, form: reference(form), keys: shown(all), prefill: s.prefill, expires_at: iso(s.until) });
  }

  async function send(s, body) {
    if (s.status !== 'started') return same(s.envelopes, body.envelopes) ? answer(200, receipt(s)) : no(409, 'already_sent');
    if (s.until < now()) return no(409, 'start_expired');
    if (s.form.retired) return no(409, 'retired');
    if (!same(s.keys, await agencyKeys())) return no(409, 'keys_changed');
    let device;
    try {
      device = publicJwk(body.device);
    } catch {
      return no(422, 'invalid_device');
    }
    const wrong = await trouble(body.envelopes, s.keys.map((key) => key.kid), up(s, answersFor(s), thumbprint(device)), device);
    if (wrong) return wrong;
    Object.assign(s, { status: 'submitted', deviceJwk: device, device: thumbprint(device), envelopes: body.envelopes, at: now(), until: now() + s.form.retention_days * DAY });
    s.statement = state(s);
    return answer(200, receipt(s));
  }

  async function listen(s, id, body) {
    if (!UUID.test(id)) return no(422, 'invalid_id');
    if (s.status === 'expired') return no(410, 'closed');
    const wrong = await trouble(body.envelopes, (await agencyKeys()).map((key) => key.kid), up(s, `form/${s.id}/${id}`, s.device), s.deviceJwk);
    if (wrong) return wrong;
    const had = s.wrote.find((letter) => letter.id === id);
    if (had) return same(had.envelopes, body.envelopes) ? answer(200, { id, sent_at: iso(had.at) }) : no(409, 'id_taken');
    s.wrote.push({ id, at: now(), envelopes: body.envelopes });
    if (desk) await decide(s);
    return answer(201, { id, sent_at: iso(now()) });
  }

  // The agency's side. It uses only what the real agency API would give it, and the private keys that only it has.
  const mine = (s) => s.keys[0];
  const openFrom = (s, envelopes, about) => open({ envelope: envelopes[mine(s).kid], context: up(s, about, s.device), privateJwk: mine(s).seal.privateJwk, agencyJwk: s.deviceJwk });
  /** What someone sent, opened the way an agency opens it. */
  const read = (id) => openFrom(submissions.get(id), submissions.get(id).envelopes, answersFor(submissions.get(id)));
  const readReply = (id, letter) => openFrom(submissions.get(id), submissions.get(id).wrote.find((l) => l.id === letter).envelopes, `form/${id}/${letter}`);
  const identity = (id) => {
    const s = submissions.get(id);
    return open({ envelope: s.identity[mine(s).kid], context: { agency: s.issuer, recipient: s.subject, category: 'status', template: `form/${s.id}/identity`, device: mine(s).kid }, privateJwk: mine(s).seal.privateJwk, agencyJwk: s.identityJwk });
  };
  function acknowledge(id) {
    const s = submissions.get(id);
    Object.assign(s, { status: 'acknowledged', had: now() });
  }
  /**
   * @param {string} id
   * @param {object} body
   * @param {{ as?: Awaited<ReturnType<typeof newKey>> | null }} [options] `as` signs with some other key, for tests
   */
  async function write(id, body, { as = null } = {}) {
    const s = submissions.get(id);
    const { back } = await read(id);
    const letter = randomUUID();
    const by = as ?? mine(s);
    s.letters.push({ id: letter, at: now(), until: now() + s.form.retention_days * DAY, signed_by: mine(s).kid, envelopes: { [s.device]: await seal({ body, context: down(s, letter), deviceJwk: back, signingJwk: by.sign.privateJwk }) } });
    return letter;
  }

  async function collect(owner) {
    for (const s of submissions.values()) {
      if (s.owner !== owner || s.status !== 'submitted') continue;
      await read(s.id);
      acknowledge(s.id);
      await write(s.id, { kind: 'question', ask: 'Which day suits you for a first visit?', replies: ['Saturday', 'Sunday'] });
    }
  }
  async function decide(s) {
    const said = await readReply(s.id, s.wrote.at(-1).id);
    await write(s.id, { kind: 'decision', allowed: true, why: `See you on ${said.text}. Come to the front desk at 9:00 AM.` });
  }

  function owns(path) {
    return /^\/api\/(forms|form_submissions)(\/|$)/.test(path);
  }

  async function handle({ method, path, bearer, body = {} }) {
    const [, , kind, id, part3, letter] = path.split('/');
    if (kind === 'forms' && id && !part3 && method === 'GET') {
      const form = forms.get(id);
      if (!form) return no(404, 'not_found');
      if (form.retired) return no(410, 'retired');
      return answer(200, { ...reference(form), definition: form.definition, agency: AGENCY.name, acr_values: needsVerified(form) ? ACR.verified : ACR.plain, prefill: form.prefill, sign_in_again: false, retention_days: form.retention_days, max_bytes: MAX_BYTES });
    }
    const who = person(bearer);
    if (!who) return no(401, 'unauthorized');
    if (kind === 'forms' && part3 === 'submissions' && method === 'POST') {
      const form = forms.get(id);
      return !form ? no(404, 'not_found') : form.retired ? no(410, 'retired') : start(form, who, body);
    }
    if (kind !== 'form_submissions') return no(404, 'not_found');
    if (!id && method === 'GET') {
      if (desk) await collect(who.id);
      const sent = [...submissions.values()].filter((s) => s.owner === who.id && s.status !== 'started').sort((a, b) => b.at - a.at);
      return answer(200, { submissions: sent.map((s) => ({ ...receipt(s), messages_waiting: s.letters.length })) });
    }
    const s = submissions.get(id);
    if (!s || s.owner !== who.id) return no(404, 'not_found');
    if (!part3 && method === 'PUT') return send(s, body);
    if (part3 !== 'messages' || s.status === 'started') return no(404, 'not_found');
    if (!letter && method === 'GET') return answer(200, { device: s.device, keys: shown(await agencyKeys()), messages: s.letters.map(({ until, at, ...rest }) => ({ ...rest, sent_at: iso(at), expires_at: iso(until) })) });
    if (letter && method === 'PUT') return listen(s, letter, body);
    if (letter && method === 'DELETE') {
      if (!s.letters.some((l) => l.id === letter)) return no(404, 'not_found');
      s.letters = s.letters.filter((l) => l.id !== letter);
      return { status: 204 };
    }
    return no(404, 'not_found');
  }

  return {
    owns,
    handle,
    /** The key that signs receipts, to go with the rest at `/api/openid_connect/certs`. */
    jwk: () => signing().jwk,
    /** The agency's side, for tests. */
    agency: { read, readReply, identity, acknowledge, write, rotate: () => (keys = Promise.all([newKey('current'), newKey('spare')])), newKey, retire: (id) => (forms.get(id).retired = true), expire: (id) => Object.assign(submissions.get(id), { status: 'expired', letters: [] }) },
  };
}
