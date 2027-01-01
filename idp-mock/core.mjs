import { createHash, createPublicKey, diffieHellman, ECDH, generateKeyPairSync, randomBytes, randomInt, scryptSync, sign, timingSafeEqual, verify } from 'node:crypto';

import { base32Encode, newSecret, otpauthUri, totp, verifyTotp } from './totp.mjs';
import { checkAssertion, readRegistration, WebauthnError } from './webauthn.mjs';

const MINUTE = 60_000;

export const LIMITS = {
  passwordAttempts: 5,
  passwordLockMs: 10 * MINUTE,
  otpAttempts: 3,
  otpLockMs: 10 * MINUTE,
  messagesPerHour: 5,
  flowsPerMinute: 30,
  flowTtlMs: 15 * MINUTE,
  codeTtlMs: 10 * MINUTE,
  recentAuthMs: 10 * MINUTE,
  rememberDeviceMs: 30 * 24 * 60 * MINUTE,
  minPasswordLength: 12,
  approvalTtlMs: 2 * MINUTE,
  approvalsPerHour: 5,
  sealsPerRequest: 16,
  sealsPerDay: 64,
  sealLifetimeDays: 30,
};

/** What a phone signs. One line per part, so no part can be mistaken for another. */
export const APP_MESSAGES = {
  enrol: (challenge) => `login-app enrol\n${challenge}`,
  pending: (device, at) => `login-app pending\n${device}\n${at}`,
  answer: (id, nonce, decision, number) => `login-app answer\n${id}\n${nonce}\n${decision}\n${number}`,
};

/** The offline code's secret: both sides derive it from a key agreement, so it is never sent. */
export const offlineSecret = (shared, device) => base32Encode(createHash('sha256').update(shared).update(`login-app offline code\n${device}`).digest().subarray(0, 20));

export class ApiError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

const fail = (status, code, message, extra) => {
  throw new ApiError(status, code, message, extra);
};

const token = (bytes = 24) => randomBytes(bytes).toString('base64url');
const digits = (n = 6) => String(randomInt(0, 10 ** n)).padStart(n, '0');
const b64url = (value) => Buffer.from(value).toString('base64url');

function hashPassword(password, salt = randomBytes(16)) {
  return { salt, hash: scryptSync(password.normalize('NFKC'), salt, 32) };
}

function passwordMatches(stored, password) {
  if (!stored) return false;
  return timingSafeEqual(stored.hash, scryptSync(String(password).normalize('NFKC'), stored.salt, 32));
}

const backupCode = () => `${token(3).replace(/[-_]/g, 'x').slice(0, 4)}-${token(3).replace(/[-_]/g, 'x').slice(0, 4)}-${token(3).replace(/[-_]/g, 'x').slice(0, 4)}`.toLowerCase();

const maskEmail = (email) => email.replace(/^(.)[^@]*(@.*)$/, '$1***$2');
const maskPhone = (phone) => `***-***-${phone.replace(/\D/g, '').slice(-4)}`;
const validEmail = (email) => typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;

export const SEED = {
  jordan: {
    email: 'jordan.rivera@example.com',
    password: 'correct horse battery staple',
    totpSecret: 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP',
    backupCodes: ['maple-dune-4821', 'quiet-harbor-7730', 'amber-field-1056'],
    phone: '+1 801-555-0142',
  },
  casey: {
    email: 'casey.morgan@example.com',
    password: 'paper lantern over water',
    phone: '+1 919-555-0117',
    backupCodes: ['north-pine-3391', 'slow-river-6612'],
  },
};

export const CLIENTS = {
  'urn:example:agency:trail-permits': {
    name: 'Canyonlands National Park',
    redirectUris: ['http://127.0.0.1:4190/callback.html', 'http://localhost:4190/callback.html'],
    tier: 'entry_and_exit',
  },
  'urn:example:agency:benefits-desk': {
    name: 'Benefits Desk',
    redirectUris: ['http://127.0.0.1:4190/callback.html'],
    tier: 'redirect_only',
  },
};

const SCOPE_ATTRIBUTES = {
  openid: [],
  email: ['email'],
  profile: ['given_name', 'family_name', 'birthdate'],
  address: ['address'],
};

const ATTRIBUTE_LABELS = {
  email: 'Email address',
  given_name: 'First name',
  family_name: 'Last name',
  birthdate: 'Date of birth',
  address: 'Mailing address',
};

const VERIFIED_SCOPES = ['profile', 'address'];

/** The apps that may ask for seals to be signed, and the facts each may seal. An invented app, as the agencies are. */
export const SEALERS = {
  'urn:example:agency:tax-app': { name: 'Tax agency app', facts: ['agi'] },
  'urn:example:agency:benefits-app': { name: 'Benefits agency app', facts: ['ssa_earnings'] },
  'urn:example:agency:veterans-app': { name: 'Veterans agency app', facts: ['va_rating'] },
  'urn:example:agency:health-app': { name: 'Health coverage app', facts: ['medicare_b'] },
  'urn:example:state:benefits-app': { name: 'State benefits app', facts: ['medicaid_ut'] },
};
/** The public detail that travels with each fact: a return type for a tax figure, `current` for the rest. */
export const SEALED_FACTS = {
  agi: ['single', 'joint'],
  ssa_earnings: ['current'],
  va_rating: ['current'],
  medicare_b: ['current'],
  medicaid_ut: ['current'],
};

/** A seal is a compressed P-256 point in base64url. It says nothing about what is sealed in it. */
function isSeal(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{44}$/.test(value)) return false;
  const point = Buffer.from(value, 'base64url');
  if (point.toString('base64url') !== value || (point[0] !== 2 && point[0] !== 3)) return false;
  try {
    ECDH.convertKey(point, 'prime256v1', undefined, undefined, 'uncompressed');
    return true;
  } catch {
    return false;
  }
}

/**
 * `sms` is the server's stance on text messages: `on` (as today), `existing` (nobody can add a phone; one already
 * on an account still works, and the app is offered in its place), or `off` (no text message is ever sent).
 */
export function createIdp({ now = () => Date.now(), issuer = 'http://127.0.0.1:4180', frontend = 'http://localhost:8081/', origins = [], sms = 'on', androidAttestation = null } = {}) {
  const approvals = new Map();
  const agreement = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const signedBy = (key, message, signature) => {
    try {
      return verify('sha256', Buffer.from(message), { key: createPublicKey({ key, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }, Buffer.from(String(signature ?? ''), 'base64url'));
    } catch {
      return false;
    }
  };
  const accounts = new Map();
  const flows = new Map();
  const sessions = new Map();
  const authorizations = new Map();
  const codes = new Map();
  const accessTokens = new Map();
  const devices = new Map();
  const inbox = [];
  const events = [];
  const counters = new Map();
  const signing = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const kid = 'concept-demo-key-1';
  // Seals are signed with a key of their own, so a seal can never be taken for an ID token or the other way about.
  const sealing = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const sealKid = 'concept-seal-key-1';
  const allowedOrigins = new Set([new URL(frontend).origin, new URL(issuer).origin, ...origins]);

  const emit = (name, properties = {}) => events.push({ name, at: now(), ...properties });

  const heard = new Set();

  function addAccount({ email = null, password = null, totpSecret = null, backupCodes = [], phone = null, verified = false, profile = null, connected = [] }) {
    const id = token(9);
    const account = {
      id,
      key: (email ?? `digital:${id}`).toLowerCase(),
      email,
      password: password ? hashPassword(password) : null,
      totp: totpSecret ? { id: token(6), secret: totpSecret, lastStep: -1, name: 'Authentication app' } : null,
      backupCodes: new Set(backupCodes),
      phone: phone ? { id: token(6), number: phone } : null,
      app: null,
      passkeys: [],
      verified,
      profile,
      connected,
      pendingEmail: null,
      failedPasswords: 0,
      failedCodes: 0,
      lockedUntil: 0,
      codeLockedUntil: 0,
      history: [{ event: 'Account created', at: now() }],
    };
    const add = account.history.unshift.bind(account.history);
    account.history.unshift = (entry) => {
      const size = add(entry);
      for (const hear of heard) hear(account, entry);
      return size;
    };
    accounts.set(account.key, account);
    return account;
  }

  function openSession(account, event) {
    const session = { token: token(32), account: account.id, authenticatedAt: now(), createdAt: now() };
    sessions.set(session.token, session);
    account.history.unshift({ event, at: now() });
    emit('sign_in_complete', { flow: event, sp: null });
    return session.token;
  }

  const credentialId = (value) => Buffer.from(String(value ?? ''), 'base64').toString('base64url');

  addAccount({
    ...SEED.jordan,
    verified: true,
    profile: { given_name: 'Jordan', family_name: 'Rivera', birthdate: '1988-04-12', address: '68 Elkstone Dr, Ogden, UT 84403' },
    connected: [{ client_id: 'urn:example:agency:benefits-desk', name: 'Benefits Desk', attributes: ['email'], at: now() - 40 * 24 * 60 * MINUTE }],
  });
  addAccount({ ...SEED.casey });

  const byId = (id) => [...accounts.values()].find((a) => a.id === id);

  function limit(key, max, windowMs) {
    const at = now();
    const hits = (counters.get(key) ?? []).filter((t) => at - t < windowMs);
    if (hits.length >= max) {
      const retry = Math.ceil((windowMs - (at - hits[0])) / 1000);
      emit('rate_limited', { key: key.split(':')[0] });
      fail(429, 'rate_limited', 'Too many attempts. Try again later.', { retry_after: retry });
    }
    hits.push(at);
    counters.set(key, hits);
  }

  function send(kind, to, text, code) {
    if (kind === 'sms' && sms === 'off') throw new Error('A text message was about to be sent with text messages off.');
    limit(`message:${to}`, LIMITS.messagesPerHour, 60 * MINUTE);
    if (kind === 'sms') emit('sms_sent');
    inbox.unshift({ kind, to, text, code, at: now() });
    if (inbox.length > 50) inbox.pop();
  }

  function methodsOf(account) {
    const list = [];
    for (const key of account.passkeys) list.push({ id: key.id, method: 'webauthn', label: key.name, phishing_resistant: true, ...(key.publicKey ? { device_bound: !key.flags.backupEligible, attestation: key.attestation } : {}) });
    if (account.app) list.push({ id: account.app.id, method: 'app', label: `Login app on ${account.app.name}`, phishing_resistant: false });
    if (account.totp) list.push({ id: account.totp.id, method: 'totp', label: account.totp.name, phishing_resistant: false });
    if (account.phone && sms !== 'off') list.push({ id: account.phone.id, method: 'sms', label: `Text message to ${maskPhone(account.phone.number)}`, phishing_resistant: false });
    if (account.backupCodes.size) list.push({ id: 'backup_codes', method: 'backup_code', label: `Backup codes (${account.backupCodes.size} left)`, phishing_resistant: false });
    return list;
  }

  function mfaStep(flow, account, method) {
    // Once new numbers are closed and the app is on the account, a text is no longer a way in for that person.
    const available = methodsOf(account).filter((m) => !(m.method === 'sms' && sms === 'existing' && account.app));
    // With text messages off, a person whose only second step was a phone number has none here. A password alone
    // must never be enough to add one, so this stops; how such a person gets back in is a recovery question.
    if (!available.length) fail(403, 'no_sign_in_method', 'Text messages are no longer used to sign in, and this account has no other method. Recover your account to add one.');
    const chosen = available.find((m) => m.method === method) ?? available[0];
    const alternatives = available.filter((m) => m.method !== chosen.method);
    if (chosen.method === 'app') {
      // One question at a time, and a few an hour: a stranger with the password cannot fill the phone with prompts.
      for (const [id, other] of approvals) if (other.account === account.id && (other.state === 'pending' || other.expires < now())) approvals.delete(id);
      limit(`approval:${account.id}`, LIMITS.approvalsPerHour, 60 * MINUTE);
      const number = String(randomInt(10, 100));
      const choices = new Set([number]);
      while (choices.size < 3) choices.add(String(randomInt(10, 100)));
      const approval = { id: token(12), nonce: token(24), account: account.id, flow: flow.id, number, choices: [...choices].sort(), state: 'pending', asked: now(), expires: now() + LIMITS.approvalTtlMs };
      approvals.set(approval.id, approval);
      flow.data.approval = approval.id;
      // The alert says nothing: no number, no place, no account. The question is read inside the app.
      inbox.unshift({ kind: 'push', to: account.app.name, text: 'Login.gov: Is this you signing in?', code: null, at: now() });
      emit('app_approval_asked');
      return { kind: 'mfa_app', number, device: account.app.name, expires_in: LIMITS.approvalTtlMs / 1000, alternatives, can_remember_device: true };
    }
    if (chosen.method === 'sms') {
      const code = digits();
      flow.data.sms = { code, expires: now() + LIMITS.codeTtlMs };
      send('sms', account.phone.number, `${code} is your Login.gov concept code. It expires in 10 minutes. Don't share it.`, code);
      return { kind: 'mfa_sms', phone: maskPhone(account.phone.number), alternatives, can_remember_device: true };
    }
    if (chosen.method === 'webauthn') {
      flow.data.challenge = token(32);
      return {
        kind: 'mfa_webauthn',
        public_key: { challenge: flow.data.challenge, rp_id: new URL(frontend).hostname, allow_credentials: account.passkeys.map((k) => ({ id: k.id, type: 'public-key' })), user_verification: 'preferred', timeout: 120_000 },
        alternatives,
        can_remember_device: true,
      };
    }
    if (chosen.method === 'backup_code') return { kind: 'mfa_backup_code', remaining: account.backupCodes.size, alternatives, can_remember_device: false };
    return { kind: 'mfa_totp', alternatives, can_remember_device: true };
  }

  function requested(authorization) {
    const attributes = [...new Set(authorization.scopes.flatMap((s) => SCOPE_ATTRIBUTES[s] ?? []))];
    return attributes.map((name) => ({ name, label: ATTRIBUTE_LABELS[name] }));
  }

  function afterAuthentication(flow, account) {
    if (flow.kind === 'add_authenticator') return { kind: 'complete', next: 'account', ...(flow.data.device ? { device_id: flow.data.device } : {}) };
    const authorization = flow.authorization ? authorizations.get(flow.authorization) : null;
    if (authorization) {
      const needsVerified = authorization.acr === 'verified' || authorization.scopes.some((s) => VERIFIED_SCOPES.includes(s));
      if (needsVerified && !account.verified) {
        return { kind: 'verify_start', reason: `${authorization.client.name} needs a verified identity.`, evidence: ['passport_chip', 'mobile_id'], other_ways: ['document_capture', 'in_person', 'by_mail'] };
      }
      const attributes = requested(authorization);
      const prior = account.connected.find((c) => c.client_id === authorization.client_id);
      const covered = prior && attributes.every((a) => prior.attributes.includes(a.name));
      if (!covered) {
        return {
          kind: 'consent',
          service_provider: { client_id: authorization.client_id, name: authorization.client.name },
          attributes: attributes.map((a) => ({ ...a, value: a.name === 'email' ? account.email : account.profile?.[a.name] ?? null })),
          first_time: !prior,
        };
      }
    }
    return finish(flow, account);
  }

  function finish(flow, account) {
    const authorization = flow.authorization ? authorizations.get(flow.authorization) : null;
    const session = { token: token(32), account: account.id, authenticatedAt: now(), createdAt: now() };
    sessions.set(session.token, session);
    account.history.unshift({ event: authorization ? `Signed in to ${authorization.client.name}` : 'Signed in', at: now() });
    emit('sign_in_complete', { flow: flow.kind, sp: authorization?.client_id ?? null });
    const step = { kind: 'complete', session_token: session.token };
    if (flow.data.remember) {
      const device = token(32);
      devices.set(device, { account: account.id, expires: now() + LIMITS.rememberDeviceMs });
      step.device_token = device;
    }
    if (authorization) {
      const code = token(24);
      codes.set(code, { authorization, account: account.id, expires: now() + 5 * MINUTE });
      const target = new URL(authorization.redirect_uri);
      target.searchParams.set('code', code);
      if (authorization.state) target.searchParams.set('state', authorization.state);
      step.redirect_to = target.toString();
      step.service_provider = { client_id: authorization.client_id, name: authorization.client.name };
      authorization.used = true;
    }
    return step;
  }

  function checkPasswordStrength(password) {
    if (typeof password !== 'string' || password.length < LIMITS.minPasswordLength) {
      fail(422, 'password_too_short', `Use at least ${LIMITS.minPasswordLength} characters.`, { field: 'password' });
    }
    if (/^(.)\1+$/.test(password) || ['passwordpassword', '123456789012'].includes(password.toLowerCase())) {
      fail(422, 'password_too_common', 'Choose a password that is harder to guess.', { field: 'password' });
    }
  }

  function wrongCode(flow, account) {
    account.failedCodes += 1;
    emit('mfa_failed', { flow: flow.kind });
    if (account.failedCodes >= LIMITS.otpAttempts) {
      account.failedCodes = 0;
      account.codeLockedUntil = now() + LIMITS.otpLockMs;
      account.history.unshift({ event: 'Locked after wrong codes', at: now() });
      fail(429, 'mfa_locked', 'Too many wrong codes. Wait 10 minutes and try again.', { retry_after: LIMITS.otpLockMs / 1000 });
    }
    fail(422, 'code_invalid', 'That code didn’t match. Check it and try again.', { field: 'code', attempts_remaining: LIMITS.otpAttempts - account.failedCodes });
  }

  function checkClientData(encoded, type, challenge) {
    let data;
    try {
      data = JSON.parse(Buffer.from(String(encoded), 'base64url').toString('utf8'));
    } catch {
      fail(422, 'webauthn_invalid', 'The passkey response could not be read.');
    }
    if (data.type !== type || data.challenge !== challenge) fail(422, 'webauthn_invalid', 'The passkey response was for a different request.');
    if (!allowedOrigins.has(data.origin)) fail(403, 'origin_not_allowed', 'Passkeys only work on Login.gov’s own address.');
  }

  const handlers = {
    email_password(flow, input) {
      const email = String(input.email ?? '').trim().toLowerCase();
      limit(`signin:${email}:${flow.ip}`, 10, 10 * MINUTE);
      const account = accounts.get(email);
      if (account && account.lockedUntil > now()) {
        fail(429, 'account_locked', 'Too many wrong passwords. Try again later or reset your password.', { retry_after: Math.ceil((account.lockedUntil - now()) / 1000) });
      }
      if (!account || !passwordMatches(account.password, input.password ?? '')) {
        emit('password_failed');
        if (account) {
          account.failedPasswords += 1;
          if (account.failedPasswords >= LIMITS.passwordAttempts) {
            account.failedPasswords = 0;
            account.lockedUntil = now() + LIMITS.passwordLockMs;
            account.history.unshift({ event: 'Locked after wrong passwords', at: now() });
            fail(429, 'account_locked', 'Too many wrong passwords. Try again later or reset your password.', { retry_after: LIMITS.passwordLockMs / 1000 });
          }
        }
        fail(422, 'credentials_invalid', 'The email or password didn’t match.', { field: 'password' });
      }
      account.failedPasswords = 0;
      flow.account = account.id;
      const device = input.device_token ? devices.get(input.device_token) : null;
      if (device && device.account === account.id && device.expires > now()) {
        emit('mfa_skipped_remembered_device');
        return afterAuthentication(flow, account);
      }
      if (account.codeLockedUntil > now()) {
        fail(429, 'mfa_locked', 'Too many wrong codes. Wait and try again.', { retry_after: Math.ceil((account.codeLockedUntil - now()) / 1000) });
      }
      return mfaStep(flow, account);
    },

    mfa_totp(flow, input) {
      const account = byId(flow.account);
      const step = verifyTotp(account.totp.secret, String(input.code ?? '').replace(/\s/g, ''), now(), { lastStep: account.totp.lastStep });
      if (step === null) wrongCode(flow, account);
      account.totp.lastStep = step;
      return mfaPassed(flow, account, input);
    },

    mfa_app(flow, input) {
      const account = byId(flow.account);
      // With no signal the app shows a six-digit code that changes every 30 seconds. It never travels by text.
      if (input.code !== undefined) {
        const step = verifyTotp(account.app.secret, String(input.code ?? '').replace(/\s/g, ''), now(), { lastStep: account.app.lastStep });
        if (step === null) wrongCode(flow, account);
        account.app.lastStep = step;
        approvals.delete(flow.data.approval);
        return mfaPassed(flow, account, input);
      }
      const approval = approvals.get(flow.data.approval);
      if (!approval || (approval.state === 'pending' && approval.expires < now())) fail(422, 'approval_expired', 'That request ran out. Ask again.');
      // Still waiting is not an error: the same step comes back, and the sign-in screen asks again in two seconds.
      if (approval.state === 'pending') return flow.step;
      approvals.delete(approval.id);
      if (approval.state === 'denied') {
        flows.delete(flow.id);
        fail(403, 'approval_denied', 'This sign-in was turned down in the app.');
      }
      return mfaPassed(flow, account, input);
    },

    mfa_sms(flow, input) {
      const account = byId(flow.account);
      const sent = flow.data.sms;
      if (!sent || sent.expires < now()) fail(422, 'code_expired', 'That code expired. Ask for a new one.', { field: 'code' });
      if (String(input.code ?? '').replace(/\s/g, '') !== sent.code) wrongCode(flow, account);
      flow.data.sms = null;
      return mfaPassed(flow, account, input);
    },

    mfa_backup_code(flow, input) {
      const account = byId(flow.account);
      const code = String(input.code ?? '').trim().toLowerCase();
      if (!account.backupCodes.has(code)) wrongCode(flow, account);
      account.backupCodes.delete(code);
      account.history.unshift({ event: 'Backup code used', at: now() });
      return mfaPassed(flow, account, { ...input, remember_device: false });
    },

    mfa_webauthn(flow, input) {
      const account = byId(flow.account);
      const key = account.passkeys.find((k) => k.id === input.credential_id);
      if (key?.publicKey) {
        try {
          checkAssertion({ ...input, challenge: flow.data.challenge, origins: [...allowedOrigins], publicKey: key.publicKey });
        } catch (error) {
          if (!(error instanceof WebauthnError)) throw error;
          wrongCode(flow, account);
        }
      } else {
        checkClientData(input.client_data_json, 'webauthn.get', flow.data.challenge);
        if (!key) wrongCode(flow, account);
      }
      flow.data.challenge = null;
      return mfaPassed(flow, account, input);
    },

    enter_email(flow, input) {
      const email = String(input.email ?? '').trim().toLowerCase();
      if (!validEmail(email)) fail(422, 'email_invalid', 'Enter an email address like name@example.com.', { field: 'email' });
      const code = digits();
      flow.data.email = email;
      flow.data.emailCode = { code, expires: now() + LIMITS.codeTtlMs, exists: accounts.has(email) };
      send('email', email, accounts.has(email) ? 'You already have an account. Sign in, or reset your password if you forgot it.' : `Confirm your email with this code: ${code}`, accounts.has(email) ? null : code);
      return { kind: 'confirm_email', email };
    },

    confirm_email(flow, input) {
      const sent = flow.data.emailCode;
      if (!sent || sent.expires < now()) fail(422, 'code_expired', 'That code expired. Start again to get a new one.', { field: 'code' });
      limit(`confirm:${flow.id}`, 5, LIMITS.codeTtlMs);
      if (sent.exists || String(input.code ?? '').replace(/\s/g, '') !== sent.code) fail(422, 'code_invalid', 'That code didn’t match. Check your email and try again.', { field: 'code' });
      flow.data.emailConfirmed = true;
      return { kind: 'create_password', email: flow.data.email, min_length: LIMITS.minPasswordLength };
    },

    create_password(flow, input) {
      if (!flow.data.emailConfirmed) fail(409, 'step_out_of_order', 'Confirm your email first.');
      checkPasswordStrength(input.password);
      const account = addAccount({ email: flow.data.email, password: input.password });
      flow.account = account.id;
      emit('account_created');
      return setupChoice(account);
    },

    setup_mfa(flow, input) {
      const account = byId(flow.account);
      if (input.method === 'totp') {
        flow.data.newTotp = newSecret();
        return { kind: 'setup_totp', secret: flow.data.newTotp, otpauth_uri: otpauthUri(flow.data.newTotp, account.email ?? account.key) };
      }
      if (input.method === 'backup_codes') {
        flow.data.newCodes = Array.from({ length: 10 }, backupCode);
        return { kind: 'setup_backup_codes', codes: flow.data.newCodes };
      }
      if (input.method === 'sms') {
        if (sms !== 'on') fail(422, 'method_retired', 'Text messages can no longer be added. Use the Login app or a passkey.', { field: 'method' });
        return { kind: 'setup_phone' };
      }
      if (input.method === 'app') {
        flow.data.appChallenge = token(32);
        return { kind: 'setup_app', challenge: flow.data.appChallenge, server_key: agreement.publicKey.export({ format: 'jwk' }) };
      }
      if (input.method === 'webauthn') {
        flow.data.challenge = token(32);
        return {
          kind: 'setup_webauthn',
          public_key: {
            challenge: flow.data.challenge,
            rp: { id: new URL(frontend).hostname, name: 'Login.gov concept' },
            user: { id: b64url(account.id), name: account.email ?? presentAccount(account).display, display_name: account.email ?? presentAccount(account).display },
            pub_key_cred_params: [{ type: 'public-key', alg: -7 }],
            authenticator_selection: { resident_key: 'preferred', user_verification: 'preferred' },
            timeout: 120_000,
          },
        };
      }
      return fail(422, 'method_unknown', 'Choose one of the listed methods.', { field: 'method' });
    },

    setup_totp(flow, input) {
      const account = byId(flow.account);
      const step = verifyTotp(flow.data.newTotp, String(input.code ?? '').replace(/\s/g, ''), now());
      if (step === null) fail(422, 'code_invalid', 'That code didn’t match. Check the time on your phone and try again.', { field: 'code' });
      account.totp = { id: token(6), secret: flow.data.newTotp, lastStep: step, name: 'Authentication app' };
      account.history.unshift({ event: 'Authentication app added', at: now() });
      flow.data.newTotp = null;
      return afterSetup(flow, account);
    },

    setup_backup_codes(flow, input) {
      const account = byId(flow.account);
      if (!input.saved) fail(422, 'not_acknowledged', 'Save your codes before you continue.', { field: 'saved' });
      account.backupCodes = new Set(flow.data.newCodes);
      account.history.unshift({ event: 'Backup codes created', at: now() });
      flow.data.newCodes = null;
      return afterSetup(flow, account);
    },

    /** The phone proves it holds the key it is registering. The key is made on the phone and never leaves it. */
    setup_app(flow, input) {
      const account = byId(flow.account);
      const name = String(input.name ?? '').trim().slice(0, 40) || 'this phone';
      if (!input.signing_key || !input.agreement_key || !signedBy(input.signing_key, APP_MESSAGES.enrol(flow.data.appChallenge), input.signature)) fail(422, 'device_key_invalid', 'This phone could not be set up. Try again.');
      let shared;
      try {
        shared = diffieHellman({ privateKey: agreement.privateKey, publicKey: createPublicKey({ key: input.agreement_key, format: 'jwk' }) });
      } catch {
        fail(422, 'device_key_invalid', 'This phone could not be set up. Try again.');
      }
      const id = token(9);
      account.app = { id, name, key: input.signing_key, secret: offlineSecret(shared, id), lastStep: -1, lastAsk: 0, added: now() };
      account.history.unshift({ event: `Login app added on ${name}`, at: now() });
      flow.data.appChallenge = null;
      flow.data.device = id;
      emit('app_enrolled');
      return afterSetup(flow, account);
    },

    setup_phone(flow, input) {
      if (sms !== 'on') fail(422, 'method_retired', 'Text messages can no longer be added. Use the Login app or a passkey.');
      const phone = String(input.phone ?? '').trim();
      if (phone.replace(/\D/g, '').length < 10) fail(422, 'phone_invalid', 'Enter a phone number with its area code.', { field: 'phone' });
      const code = digits();
      flow.data.newPhone = { phone, code, expires: now() + LIMITS.codeTtlMs };
      send('sms', phone, `${code} is your Login.gov concept code.`, code);
      return { kind: 'setup_phone_confirm', phone: maskPhone(phone) };
    },

    setup_phone_confirm(flow, input) {
      const account = byId(flow.account);
      const sent = flow.data.newPhone;
      if (!sent || sent.expires < now()) fail(422, 'code_expired', 'That code expired. Ask for a new one.', { field: 'code' });
      limit(`phone:${flow.id}`, 5, LIMITS.codeTtlMs);
      if (String(input.code ?? '').replace(/\s/g, '') !== sent.code) fail(422, 'code_invalid', 'That code didn’t match.', { field: 'code' });
      account.phone = { id: token(6), number: sent.phone };
      account.history.unshift({ event: 'Phone added', at: now() });
      return afterSetup(flow, account);
    },

    setup_webauthn(flow, input) {
      const account = byId(flow.account);
      if (input.attestation_object) {
        let made;
        try {
          made = readRegistration({ ...input, challenge: flow.data.challenge, origins: [...allowedOrigins], android: androidAttestation, now: new Date(now()) });
        } catch (error) {
          if (!(error instanceof WebauthnError) && error?.constructor?.name !== 'Refused') throw error;
          fail(422, 'webauthn_invalid', `That key was not accepted. ${error.message}`);
        }
        account.passkeys.push({ ...made, name: String(input.name ?? 'Passkey').slice(0, 40), verifiedSignature: true });
      } else {
        checkClientData(input.client_data_json, 'webauthn.create', flow.data.challenge);
        if (!input.credential_id) fail(422, 'webauthn_invalid', 'The passkey response could not be read.');
        account.passkeys.push({ id: String(input.credential_id), name: String(input.name ?? 'Passkey').slice(0, 40), verifiedSignature: false });
      }
      account.history.unshift({ event: 'Passkey added', at: now() });
      flow.data.challenge = null;
      return afterSetup(flow, account);
    },

    reset_request(flow, input) {
      const email = String(input.email ?? '').trim().toLowerCase();
      if (!validEmail(email)) fail(422, 'email_invalid', 'Enter an email address like name@example.com.', { field: 'email' });
      const code = digits();
      flow.data.reset = { email, code, expires: now() + LIMITS.codeTtlMs, exists: accounts.has(email) };
      send('email', email, accounts.has(email) ? `Reset your password with this code: ${code}` : 'Someone asked to reset a password for this address, which has no account.', accounts.has(email) ? code : null);
      return { kind: 'reset_confirm', email };
    },

    reset_confirm(flow, input) {
      const reset = flow.data.reset;
      if (!reset || reset.expires < now()) fail(422, 'code_expired', 'That code expired. Start again to get a new one.', { field: 'code' });
      limit(`reset:${flow.id}`, 5, LIMITS.codeTtlMs);
      if (!reset.exists || String(input.code ?? '').replace(/\s/g, '') !== reset.code) fail(422, 'code_invalid', 'That code didn’t match. Check your email and try again.', { field: 'code' });
      reset.confirmed = true;
      return { kind: 'new_password', min_length: LIMITS.minPasswordLength };
    },

    new_password(flow, input) {
      const reset = flow.data.reset;
      if (!reset?.confirmed) fail(409, 'step_out_of_order', 'Confirm the code from your email first.');
      checkPasswordStrength(input.password);
      const account = accounts.get(reset.email);
      account.password = hashPassword(input.password);
      account.failedPasswords = 0;
      account.lockedUntil = 0;
      account.history.unshift({ event: 'Password reset', at: now() });
      for (const [key, session] of sessions) if (session.account === account.id) sessions.delete(key);
      for (const [key, device] of devices) if (device.account === account.id) devices.delete(key);
      emit('password_reset');
      return { kind: 'complete', next: 'sign_in', email: account.email };
    },

    verify_start(flow, input) {
      if (!['passport_chip', 'mobile_id'].includes(input.evidence)) fail(422, 'evidence_unsupported', 'The mock accepts a passport chip or a mobile ID. Other ways are in the contract only.', { field: 'evidence' });
      flow.data.evidence = input.evidence;
      flow.data.nonce = token(16);
      return { kind: 'verify_evidence', evidence: input.evidence, nonce: flow.data.nonce };
    },

    verify_evidence(flow, input) {
      const claims = input.claims ?? {};
      if (!input.checks_passed || !claims.given_name || !claims.family_name || !claims.birthdate) {
        fail(422, 'evidence_rejected', 'That document didn’t pass its checks. Try again or choose another way.');
      }
      flow.data.claims = { given_name: String(claims.given_name), family_name: String(claims.family_name), birthdate: String(claims.birthdate), address: claims.address ? String(claims.address) : null };
      return { kind: 'verify_review', evidence: flow.data.evidence, claims: flow.data.claims, test_mode: true };
    },

    verify_review(flow, input) {
      const account = byId(flow.account);
      if (!input.confirmed) fail(422, 'not_acknowledged', 'Confirm the details are yours to continue.', { field: 'confirmed' });
      account.verified = true;
      account.profile = flow.data.claims;
      account.history.unshift({ event: 'Identity verified', at: now() });
      emit('identity_verified', { evidence: flow.data.evidence });
      return afterAuthentication(flow, account);
    },

    consent(flow, input) {
      const account = byId(flow.account);
      const authorization = authorizations.get(flow.authorization);
      if (!input.agree) {
        emit('consent_declined', { sp: authorization.client_id });
        const target = new URL(authorization.redirect_uri);
        target.searchParams.set('error', 'access_denied');
        if (authorization.state) target.searchParams.set('state', authorization.state);
        return { kind: 'complete', declined: true, redirect_to: target.toString(), service_provider: { client_id: authorization.client_id, name: authorization.client.name } };
      }
      const attributes = requested(authorization).map((a) => a.name);
      account.connected = account.connected.filter((c) => c.client_id !== authorization.client_id);
      account.connected.unshift({ client_id: authorization.client_id, name: authorization.client.name, attributes, at: now() });
      return finish(flow, account);
    },
  };

  function mfaPassed(flow, account, input) {
    account.failedCodes = 0;
    flow.data.remember = Boolean(input.remember_device);
    emit('mfa_passed', { flow: flow.kind });
    return afterAuthentication(flow, account);
  }

  function setupChoice(account) {
    return {
      kind: 'setup_mfa',
      methods: [
        { method: 'webauthn', label: 'Passkey', hint: 'Face, fingerprint or screen lock. Can’t be phished.', phishing_resistant: true },
        { method: 'totp', label: 'Authentication app', hint: 'A six-digit code from an app on your phone.', phishing_resistant: false },
        { method: 'app', label: 'Login app', hint: 'Tap a number on your phone. No code to type and no text message.', phishing_resistant: false },
        ...(sms === 'on' ? [{ method: 'sms', label: 'Text message', hint: 'A code sent to your phone. Easiest to intercept.', phishing_resistant: false }] : []),
        { method: 'backup_codes', label: 'Backup codes', hint: 'Ten single-use codes to print or save.', phishing_resistant: false },
      ],
      configured: methodsOf(account).map((m) => m.method),
    };
  }

  function afterSetup(flow, account) {
    flow.data.remember = false;
    return afterAuthentication(flow, account);
  }

  const FIRST_STEP = {
    sign_in: () => ({ kind: 'email_password' }),
    create_account: () => ({ kind: 'enter_email' }),
    reset_password: () => ({ kind: 'reset_request' }),
  };

  function present(flow) {
    const authorization = flow.authorization ? authorizations.get(flow.authorization) : null;
    return {
      id: flow.id,
      kind: flow.kind,
      step: flow.step,
      expires_at: new Date(flow.expires).toISOString(),
      service_provider: authorization ? { client_id: authorization.client_id, name: authorization.client.name } : null,
    };
  }

  function loadFlow(id, secret) {
    const flow = flows.get(id);
    if (!flow) fail(404, 'flow_not_found', 'That sign-in was not found. Start again.');
    if (!secret || secret.length !== flow.secret.length || !timingSafeEqual(Buffer.from(secret), Buffer.from(flow.secret))) fail(401, 'flow_secret_invalid', 'That sign-in belongs to another browser.');
    if (flow.expires < now()) {
      flows.delete(id);
      fail(410, 'flow_expired', 'That took too long, so we stopped for your security. Start again.');
    }
    return flow;
  }

  function loadSession(bearer) {
    const session = bearer ? sessions.get(bearer) : null;
    if (!session) fail(401, 'session_invalid', 'Sign in to continue.');
    return { session, account: byId(session.account) };
  }

  function recent(session) {
    if (now() - session.authenticatedAt > LIMITS.recentAuthMs) fail(403, 'reauthentication_required', 'Sign in again to make this change.');
  }

  /** An answer from a passkey that checked who is holding the phone. */
  function checkPasskey(key, { authenticator_data, client_data_json, signature, challenge, origins: allowed = [] }) {
    if (key.publicKey) {
      let checked;
      try {
        checked = checkAssertion({ authenticator_data, client_data_json, signature, challenge, origins: [...allowedOrigins, ...allowed], publicKey: key.publicKey });
      } catch (error) {
        if (!(error instanceof WebauthnError)) throw error;
        fail(401, 'passkey_invalid', 'That passkey did not sign in.');
      }
      if (!checked.userVerified) fail(401, 'passkey_unverified', 'That passkey did not ask for a face, a fingerprint or a screen lock.');
    } else {
      let data = null;
      try {
        data = JSON.parse(Buffer.from(String(client_data_json ?? ''), 'base64').toString('utf8'));
      } catch {}
      // Only a passkey the browser harness acted can answer in the acted way.
      if (!key.acted || data?.type !== 'webauthn.get' || data.challenge !== challenge || data.origin !== 'harness') fail(401, 'passkey_invalid', 'That passkey did not sign in.');
    }
  }

  // What the server keeps instead of the secret: enough to tell whether the same passkey made it from the same salt.
  const secretOf = (prf_output) => (/^[A-Za-z0-9+/]{43}=$/.test(String(prf_output ?? '')) ? createHash('sha256').update(String(prf_output)).digest('hex') : null);
  const opensWith = (account, id, prf_output) => !!secretOf(prf_output) && account.unlock?.get(id) === secretOf(prf_output);

  function presentAccount(account) {
    return {
      email: account.email,
      // How a screen names the account: its email, or for one made with a digital ID (no email) the name on the ID.
      handle: account.email ?? account.key,
      display: account.email ?? `${account.profile?.given_name ?? ''} ${account.profile?.family_name ?? ''}`.trim(),
      has_password: !!account.password,
      passkeys: account.passkeys.map((key) => key.id),
      sealed: !account.password && !!account.unlock?.size,
      rules_accepted: !!account.password || !!account.rulesAccepted,
      pending_email: account.pendingEmail?.email ?? null,
      identity_verified: account.verified,
      profile: account.verified ? account.profile : null,
      authenticators: methodsOf(account),
      text_messages: sms,
      // Set when a phone number is still how this person signs in and the app could take its place.
      move_off_text_messages: sms !== 'off' && !!account.phone && !account.app,
      connected_services: account.connected.map((c) => ({ client_id: c.client_id, name: c.name, attributes: c.attributes.map((name) => ATTRIBUTE_LABELS[name] ?? name), connected_at: new Date(c.at).toISOString() })),
      remembered_devices: [...devices.values()].filter((d) => d.account === account.id && d.expires > now()).length,
      history: account.history.slice(0, 20).map((h) => ({ event: h.event, at: new Date(h.at).toISOString() })),
    };
  }

  return {
    allowedOrigins,
    issuer,
    frontend,
    inbox,
    events,

    createFlow({ kind, authorization = null, ip = 'local' }) {
      limit(`flows:${ip}`, LIMITS.flowsPerMinute, MINUTE);
      if (!FIRST_STEP[kind]) fail(422, 'kind_unknown', 'Use sign_in, create_account or reset_password.', { field: 'kind' });
      if (authorization) {
        const request = authorizations.get(authorization);
        if (!request || request.used || request.expires < now()) fail(422, 'authorization_invalid', 'That request from the agency expired. Go back to the agency and start again.', { field: 'authorization' });
      }
      const flow = { id: token(12), secret: token(32), kind, authorization, ip, account: null, data: {}, step: FIRST_STEP[kind](), expires: now() + LIMITS.flowTtlMs };
      flows.set(flow.id, flow);
      emit('flow_started', { flow: kind, sp: authorization ? authorizations.get(authorization).client_id : null });
      return { ...present(flow), secret: flow.secret };
    },

    addAuthenticator(bearer) {
      const { session, account } = loadSession(bearer);
      recent(session);
      const flow = { id: token(12), secret: token(32), kind: 'add_authenticator', authorization: null, ip: 'local', account: account.id, data: {}, step: setupChoice(account), expires: now() + LIMITS.flowTtlMs };
      flows.set(flow.id, flow);
      emit('flow_started', { flow: flow.kind, sp: null });
      return { ...present(flow), secret: flow.secret };
    },

    getFlow(id, secret) {
      return present(loadFlow(id, secret));
    },

    submit(id, secret, step, input = {}) {
      const flow = loadFlow(id, secret);
      if (step === 'switch_mfa') {
        if (!flow.step.kind.startsWith('mfa_')) fail(409, 'step_out_of_order', 'There is no sign-in method to switch right now.', { current: flow.step.kind });
        const account = byId(flow.account);
        if (!methodsOf(account).some((m) => m.method === input.method)) fail(422, 'method_unknown', 'Choose one of the listed methods.', { field: 'method' });
        flow.step = mfaStep(flow, account, input.method);
        return present(flow);
      }
      if (step === 'back') {
        const account = byId(flow.account);
        if (flow.step.kind.startsWith('setup_') && flow.step.kind !== 'setup_mfa') flow.step = setupChoice(account);
        else if (flow.step.kind === 'verify_evidence' || flow.step.kind === 'verify_review') flow.step = afterAuthentication(flow, account);
        else fail(409, 'step_out_of_order', 'There is nothing to go back to from here.', { current: flow.step.kind });
        return present(flow);
      }
      if (step === 'resend' && (flow.step.kind === 'mfa_sms' || flow.step.kind === 'mfa_app')) {
        flow.step = mfaStep(flow, byId(flow.account), flow.step.kind === 'mfa_sms' ? 'sms' : 'app');
        return present(flow);
      }
      if (step !== flow.step.kind) fail(409, 'step_out_of_order', 'That step isn’t next. Ask for the flow to see where it is.', { current: flow.step.kind });
      if (flow.step.kind === 'complete') fail(409, 'flow_complete', 'This sign-in already finished.');
      flow.step = handlers[step](flow, input);
      flow.expires = now() + LIMITS.flowTtlMs;
      return present(flow);
    },

    cancelFlow(id, secret) {
      const flow = loadFlow(id, secret);
      flows.delete(flow.id);
      emit('flow_cancelled', { flow: flow.kind, at_step: flow.step.kind });
    },

    session(bearer) {
      const { session, account } = loadSession(bearer);
      return { email: account.email, authenticated_at: new Date(session.authenticatedAt).toISOString(), identity_verified: account.verified };
    },

    onHistory(hear) {
      heard.add(hear);
    },

    signOut(bearer) {
      const { account } = loadSession(bearer);
      sessions.delete(bearer);
      account.history.unshift({ event: 'Signed out', at: now() });
      emit('sign_out');
    },

    account(bearer) {
      return presentAccount(loadSession(bearer).account);
    },

    accountId(bearer) {
      return loadSession(bearer).account.id;
    },

    acceptChipEvidence(bearer, claims, evidence = 'passport_chip') {
      const { account } = loadSession(bearer);
      account.verified = true;
      account.profile = { given_name: String(claims.given_name), family_name: String(claims.family_name), birthdate: String(claims.birthdate), address: claims.address ?? null };
      account.history.unshift({ event: evidence === 'digital_id' ? 'Identity verified with a digital ID' : evidence === 'verifier_agent' ? 'Identity verified in person' : 'Identity verified with a passport chip', at: now() });
      emit('identity_verified', { evidence });
      return presentAccount(account);
    },

    /**
     * The app opened cold and a digital ID was checked: sign in the person it names, or make their account. The account
     * has no email and no password. Its way back in is a passkey, or the same digital ID again.
     */
    // Always a new account, as in the server drafts: a name and a date of birth do not say whose account it is, and two
    // people can share both. Someone who has an account already signs in with its passkey.
    digitalIdAccount(claims, evidence) {
      const account = addAccount({ profile: { given_name: String(claims.given_name), family_name: String(claims.family_name), birthdate: String(claims.birthdate), address: claims.address ?? null } });
      account.history.unshift({ event: evidence === 'digital_id' ? 'Account created with a digital ID' : 'Account created with a passport', at: now() });
      return { token: openSession(account, evidence === 'digital_id' ? 'Signed in with a digital ID' : 'Signed in with a passport') };
    },

    /** The passkeys on the signed-in account, for a check that must be this account's own passkey. */
    passkeysOf(bearer) {
      return loadSession(bearer).account.passkeys.map((k) => ({ id: k.id, publicKey: k.publicKey ?? null, acted: !!k.acted }));
    },

    /** A passkey made in the app after a cold digital ID: there is no browser to confirm it, so it is added here. */
    addAppPasskey(bearer, key) {
      const { account } = loadSession(bearer);
      const id = credentialId(key.id);
      if (!id || account.passkeys.some((k) => k.id === id)) fail(422, 'passkey_invalid', 'That passkey could not be added.');
      account.passkeys.push({ ...key, id, name: String(key.name ?? 'Passkey').slice(0, 40) });
      account.history.unshift({ event: 'Passkey added', at: now() });
    },

    /** A passkey that names no account, as the phone's passkey sheet offers it. User verification is required. */
    passkeySignIn({ credential_id, authenticator_data, client_data_json, signature, prf_output, challenge, origins: allowed = [] }) {
      const id = credentialId(credential_id);
      const account = [...accounts.values()].find((a) => a.passkeys.some((k) => credentialId(k.id) === id));
      const key = account?.passkeys.find((k) => credentialId(k.id) === id);
      if (!key) fail(401, 'passkey_unknown', 'That passkey is not on any account.');
      checkPasskey(key, { authenticator_data, client_data_json, signature, challenge, origins: allowed });
      const bearer = openSession(account, 'Signed in with a passkey');
      if (opensWith(account, id, prf_output)) sessions.get(bearer).opened = true;
      return bearer;
    },

    opened: (bearer) => !!loadSession(bearer).session.opened,

    /** A passkey in place of a password the account does not have: `create` at the last step of verifying, and to open it after that. */
    openWithPasskey(bearer, { credential_id, prf_output, create = false, ...answer }) {
      const { session, account } = loadSession(bearer);
      const id = credentialId(credential_id);
      const key = account.passkeys.find((k) => credentialId(k.id) === id);
      if (!key || !secretOf(prf_output)) return false;
      try {
        checkPasskey(key, answer);
      } catch (error) {
        if (!(error instanceof ApiError)) throw error;
        return false;
      }
      if (create) (account.unlock ??= new Map()).set(id, secretOf(prf_output));
      else if (!opensWith(account, id, prf_output)) return false;
      session.opened = true;
      return true;
    },

    /** An account made with a digital ID can have a password made for it later. */
    createPassword(bearer, { password, again }) {
      const { account } = loadSession(bearer);
      if (String(password ?? '').length < 12) fail(422, 'password_short', 'Use at least 12 characters.', { field: 'password' });
      if (password !== again) fail(422, 'password_mismatch', 'The passwords do not match.', { field: 'password' });
      account.password = hashPassword(password);
    },

    changeEmail(bearer, { email }) {
      const { session, account } = loadSession(bearer);
      recent(session);
      const next = String(email ?? '').trim().toLowerCase();
      if (!validEmail(next)) fail(422, 'email_invalid', 'Enter an email address like name@example.com.', { field: 'email' });
      const code = digits();
      account.pendingEmail = { email: next, code, expires: now() + LIMITS.codeTtlMs, taken: accounts.has(next) };
      send('email', next, accounts.has(next) ? 'This address already has an account.' : `Confirm your new email with this code: ${code}`, accounts.has(next) ? null : code);
      return presentAccount(account);
    },

    /** An email for an account made with a digital ID, which has none. Nothing changes until its link is opened. */
    addEmail(bearer, { email }) {
      const { account } = loadSession(bearer);
      const next = String(email ?? '').trim().toLowerCase();
      if (!validEmail(next)) fail(422, 'email_invalid', 'Enter a valid email address', { field: 'email' });
      if (next === account.email) fail(422, 'email_taken', 'This email address is already registered to your account.', { field: 'email' });
      limit(`email-add:${account.id}`, 5, LIMITS.codeTtlMs);
      const taken = accounts.has(next);
      const link = token(16);
      account.pendingEmail = { email: next, link, expires: now() + LIMITS.codeTtlMs, taken };
      send('email', next, taken ? 'This email address is already associated with an account.' : `Confirm your email: ${issuer}/add/email/confirm?confirmation_token=${link}`, taken ? null : link);
      return next;
    },

    acceptRules(bearer) {
      loadSession(bearer).account.rulesAccepted = true;
    },

    /** Opening the emailed link is enough: it may be in a browser that is signed in to nothing, as on the website. */
    confirmAddedEmail(link) {
      const account = [...accounts.values()].find((a) => a.pendingEmail?.link && a.pendingEmail.link === link);
      const pending = account?.pendingEmail;
      if (!pending || pending.taken || pending.expires < now() || accounts.has(pending.email)) return null;
      const before = account.key;
      accounts.delete(before);
      account.email = pending.email;
      account.key = pending.email;
      account.pendingEmail = null;
      accounts.set(account.key, account);
      account.history.unshift({ event: 'Email address added', at: now() });
      return { before, after: account.key };
    },

    confirmEmail(bearer, { code }) {
      const { account } = loadSession(bearer);
      const pending = account.pendingEmail;
      if (!pending || pending.expires < now()) fail(422, 'code_expired', 'That code expired. Enter the new address again.', { field: 'code' });
      limit(`email-change:${account.id}`, 5, LIMITS.codeTtlMs);
      if (pending.taken || String(code ?? '').replace(/\s/g, '') !== pending.code) fail(422, 'code_invalid', 'That code didn’t match.', { field: 'code' });
      accounts.delete(account.key);
      account.email = pending.email;
      account.key = pending.email;
      account.pendingEmail = null;
      accounts.set(account.key, account);
      account.history.unshift({ event: 'Email changed', at: now() });
      return presentAccount(account);
    },

    changePassword(bearer, { current_password, new_password }) {
      const { session, account } = loadSession(bearer);
      recent(session);
      limit(`password-change:${account.id}`, 5, 10 * MINUTE);
      if (!passwordMatches(account.password, current_password ?? '')) fail(422, 'credentials_invalid', 'Your current password didn’t match.', { field: 'current_password' });
      checkPasswordStrength(new_password);
      account.password = hashPassword(new_password);
      account.history.unshift({ event: 'Password changed', at: now() });
      for (const [key, other] of sessions) if (other.account === account.id && key !== bearer) sessions.delete(key);
      return presentAccount(account);
    },

    deleteAccount(bearer, { password }) {
      const { account } = loadSession(bearer);
      // An account made with a digital ID has no password; the mock lets its session delete it. The real server would ask for the passkey again.
      if (account.password && !passwordMatches(account.password, password ?? '')) fail(422, 'credentials_invalid', 'That password is not right.', { field: 'password' });
      accounts.delete(account.key);
      for (const [key, other] of sessions) if (other.account === account.id) sessions.delete(key);
      for (const [key, device] of devices) if (device.account === account.id) devices.delete(key);
      emit('account_deleted');
    },

    removeAuthenticator(bearer, id) {
      const { session, account } = loadSession(bearer);
      recent(session);
      const methods = methodsOf(account);
      const target = methods.find((m) => m.id === id);
      if (!target) fail(404, 'authenticator_not_found', 'That sign-in method was not found.');
      if (methods.length <= 1) fail(409, 'last_authenticator', 'Add another sign-in method before you remove this one.');
      if (target.method === 'totp') account.totp = null;
      if (target.method === 'sms') account.phone = null;
      if (target.method === 'app') account.app = null;
      if (target.method === 'backup_code') account.backupCodes = new Set();
      if (target.method === 'webauthn') account.passkeys = account.passkeys.filter((k) => k.id !== id);
      account.history.unshift({ event: `${target.label.split(' (')[0]} removed`, at: now() });
      for (const [key, device] of devices) if (device.account === account.id) devices.delete(key);
      return presentAccount(account);
    },

    regenerateBackupCodes(bearer) {
      const { session, account } = loadSession(bearer);
      recent(session);
      const fresh = Array.from({ length: 10 }, backupCode);
      account.backupCodes = new Set(fresh);
      account.history.unshift({ event: 'Backup codes replaced', at: now() });
      return { codes: fresh, account: presentAccount(account) };
    },

    revokeService(bearer, clientId) {
      const { account } = loadSession(bearer);
      const before = account.connected.length;
      account.connected = account.connected.filter((c) => c.client_id !== clientId);
      if (account.connected.length === before) fail(404, 'service_not_found', 'That connected service was not found.');
      account.history.unshift({ event: `Disconnected ${CLIENTS[clientId]?.name ?? clientId}`, at: now() });
      return presentAccount(account);
    },

    forgetDevices(bearer) {
      const { account } = loadSession(bearer);
      for (const [key, device] of devices) if (device.account === account.id) devices.delete(key);
      account.history.unshift({ event: 'Forgot all remembered browsers', at: now() });
      return presentAccount(account);
    },

    authorize(params) {
      const client = CLIENTS[params.client_id];
      if (!client) fail(400, 'client_unknown', 'That agency is not registered.');
      if (!client.redirectUris.includes(params.redirect_uri)) fail(400, 'redirect_uri_mismatch', 'That return address is not registered for the agency.');
      const bounce = (error) => {
        const target = new URL(params.redirect_uri);
        target.searchParams.set('error', error);
        if (params.state) target.searchParams.set('state', params.state);
        return { redirect: target.toString() };
      };
      if (params.response_type !== 'code') return bounce('unsupported_response_type');
      if (params.code_challenge_method !== 'S256' || !params.code_challenge) return bounce('invalid_request');
      const scopes = String(params.scope ?? '').split(/\s+/).filter(Boolean);
      if (!scopes.includes('openid')) return bounce('invalid_scope');
      const id = token(16);
      authorizations.set(id, {
        id,
        client_id: params.client_id,
        client,
        redirect_uri: params.redirect_uri,
        state: params.state ?? null,
        nonce: params.nonce ?? null,
        scopes,
        acr: String(params.acr_values ?? '').includes('verified') ? 'verified' : 'auth-only',
        challenge: params.code_challenge,
        expires: now() + LIMITS.flowTtlMs,
        used: false,
      });
      emit('authorization_requested', { sp: params.client_id });
      const target = new URL(frontend);
      target.searchParams.set('authorization', id);
      if (params.prompt === 'create') target.searchParams.set('flow', 'create_account');
      if (params.login_hint) target.searchParams.set('login_hint', params.login_hint);
      return { redirect: target.toString() };
    },

    authorization(id) {
      const request = authorizations.get(id);
      if (!request || request.expires < now()) fail(404, 'authorization_invalid', 'That request from the agency expired.');
      return { id, service_provider: { client_id: request.client_id, name: request.client.name, tier: request.client.tier }, scopes: request.scopes, acr: request.acr, attributes: requested(request) };
    },

    exchange({ grant_type, code, code_verifier, client_id, redirect_uri }) {
      const fault = (error, description) => fail(400, error, description);
      if (grant_type !== 'authorization_code') fault('unsupported_grant_type', 'Only authorization_code is supported. Passwords are never sent to an agency.');
      const grant = codes.get(code);
      codes.delete(code);
      if (!grant || grant.expires < now()) fault('invalid_grant', 'The code is unknown, used or expired.');
      const { authorization } = grant;
      if (authorization.client_id !== client_id || authorization.redirect_uri !== redirect_uri) fault('invalid_grant', 'The code was issued to another client.');
      const challenge = createHash('sha256').update(String(code_verifier ?? '')).digest('base64url');
      if (challenge !== authorization.challenge) fault('invalid_grant', 'The PKCE verifier did not match.');
      const account = byId(grant.account);
      const claims = { sub: createHash('sha256').update(`${account.id}:${client_id}`).digest('hex').slice(0, 32) };
      for (const { name } of requested(authorization)) claims[name] = name === 'email' ? account.email : account.profile?.[name] ?? null;
      const access = token(32);
      accessTokens.set(access, { claims, expires: now() + 15 * MINUTE, client_id, verified: account.verified && authorization.acr === 'verified' });
      const header = { alg: 'ES256', typ: 'JWT', kid };
      const body = { iss: issuer, aud: client_id, iat: Math.floor(now() / 1000), exp: Math.floor(now() / 1000) + 900, nonce: authorization.nonce, acr: authorization.acr, ...claims };
      const signingInput = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(body))}`;
      const signature = sign('sha256', Buffer.from(signingInput), { key: signing.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
      return { access_token: access, token_type: 'Bearer', expires_in: 900, id_token: `${signingInput}.${signature}` };
    },

    userinfo(bearer) {
      const grant = bearer ? accessTokens.get(bearer) : null;
      if (!grant || grant.expires < now()) fail(401, 'invalid_token', 'The access token is unknown or expired.');
      return grant.claims;
    },

    jwks() {
      return { keys: [{ ...signing.publicKey.export({ format: 'jwk' }), kid, use: 'sig', alg: 'ES256' }] };
    },

    /** The public keys seals are signed with. Anyone may read them: a checker needs nothing else from Login.gov. */
    sealKeys() {
      return { issuer, keys: [{ ...sealing.publicKey.export({ format: 'jwk' }), kid: sealKid, use: 'sig', alg: 'ES256' }] };
    },

    /**
     * Signs seals for a verified person, at the request of an app on the list. What arrives is the fact's name, a
     * tax year, a return type and the seals. No amount arrives, a request that carries anything more is refused,
     * and nothing here could open a seal to find one.
     */
    seal(bearer, request) {
      const grant = bearer ? accessTokens.get(bearer) : null;
      if (!grant || grant.expires < now()) fail(401, 'invalid_token', 'The access token is unknown or expired.');
      const { fact, year, status, seals, ...more } = request && typeof request === 'object' ? request : {};
      // Anything else is refused and never logged, so an app that sent the figure by mistake finds out at once.
      if (Object.keys(more).length) fail(422, 'seal_invalid', 'Send only the fact, the year, the return type and the seals.');
      if (!SEALERS[grant.client_id]?.facts.includes(fact)) fail(403, 'fact_not_allowed', 'This app is not on the list for sealing that fact.');
      if (!grant.verified) fail(403, 'identity_not_verified', 'Seals are signed only for a person whose identity is verified.');
      const thisYear = new Date(now()).getUTCFullYear();
      if (!Number.isInteger(year) || year < thisYear - 7 || year > thisYear || !SEALED_FACTS[fact].includes(status)) {
        fail(422, 'seal_invalid', 'Send a year, and the status this fact takes: single or joint for a tax figure, current for the rest.');
      }
      if (!Array.isArray(seals) || !seals.length || seals.length > LIMITS.sealsPerRequest || new Set(seals).size !== seals.length || !seals.every(isSeal)) {
        fail(422, 'seal_invalid', `Send 1 to ${LIMITS.sealsPerRequest} different seals, each a compressed P-256 point in base64url.`);
      }
      const day = 24 * 60 * MINUTE;
      const key = `seals:${grant.claims.sub}`;
      const signed = (counters.get(key) ?? []).filter((t) => now() - t < day);
      if (signed.length + seals.length > LIMITS.sealsPerDay) {
        emit('rate_limited', { key: 'seals' });
        fail(429, 'rate_limited', 'Too many seals for one day. Try again later.', { retry_after: Math.ceil((day - (now() - signed[0])) / 1000) });
      }
      counters.set(key, [...signed, ...seals.map(() => now())]);
      // Dated by the day, so the date on a seal cannot tell two people apart or two of one person's seals.
      const iat = Math.floor(now() / day) * 86_400;
      const exp = iat + LIMITS.sealLifetimeDays * 86_400;
      const head = b64url(JSON.stringify({ alg: 'ES256', typ: 'sealed-fact+jwt', kid: sealKid }));
      const tokens = seals.map((seal) => {
        const input = `${head}.${b64url(JSON.stringify({ iss: issuer, fact, year, status, seal, iat, exp }))}`;
        return `${input}.${sign('sha256', Buffer.from(input), { key: sealing.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
      });
      emit('seals_signed', { client_id: grant.client_id, fact, year, count: seals.length });
      return { tokens, expires_at: exp };
    },

    mockSealingToken(fact) {
      const account = [...accounts.values()].find((a) => a.verified);
      const client_id = Object.keys(SEALERS).find((id) => SEALERS[id].facts.includes(fact)) ?? Object.keys(SEALERS)[0];
      const access = token(32);
      const sub = createHash('sha256').update(`${account.id}:${client_id}`).digest('hex').slice(0, 32);
      accessTokens.set(access, { claims: { sub }, expires: now() + 15 * MINUTE, client_id, verified: true });
      return {
        notice: 'Mock only. An agency’s app holds this token already, from a verified sign-in. The wallet prototype has no sign-in on this path.',
        access_token: access, token_type: 'Bearer', expires_in: 900,
      };
    },

    configuration() {
      return {
        issuer,
        authorization_endpoint: `${issuer}/openid_connect/authorize`,
        token_endpoint: `${issuer}/api/openid_connect/token`,
        userinfo_endpoint: `${issuer}/api/openid_connect/userinfo`,
        jwks_uri: `${issuer}/api/openid_connect/certs`,
        end_session_endpoint: `${issuer}/openid_connect/logout`,
        response_types_supported: ['code'],
        grant_types_supported: ['authorization_code'],
        code_challenge_methods_supported: ['S256'],
        scopes_supported: Object.keys(SCOPE_ATTRIBUTES),
        acr_values_supported: ['auth-only', 'verified'],
        id_token_signing_alg_values_supported: ['ES256'],
        subject_types_supported: ['pairwise'],
      };
    },

    /** What a phone is waiting to be asked. Only the phone that holds the key can ask, and the right number is not marked. */
    pendingApprovals(input = {}) {
      const account = [...accounts.values()].find((a) => a.app?.id === input.device_id);
      const at = Number(input.at);
      // `at` only has to be higher than the last one this phone used, so a captured request cannot be sent again
      // and a phone whose clock is wrong still works.
      if (!account || !Number.isSafeInteger(at) || at <= account.app.lastAsk || !signedBy(account.app.key, APP_MESSAGES.pending(input.device_id, at), input.signature)) fail(401, 'device_unknown', 'This phone is not set up for this account.');
      account.app.lastAsk = at;
      return {
        approvals: [...approvals.values()]
          .filter((a) => a.account === account.id && a.state === 'pending' && a.expires > now())
          .map((a) => ({ id: a.id, nonce: a.nonce, choices: a.choices, asked_at: new Date(a.asked).toISOString(), expires_in: Math.ceil((a.expires - now()) / 1000), account: maskEmail(account.email) })),
      };
    },

    /** The phone's answer, signed with its key. A wrong number counts as No: someone else is signing in. */
    answerApproval(id, input = {}) {
      const approval = approvals.get(id);
      const account = approval ? byId(approval.account) : null;
      if (!approval || approval.state !== 'pending' || approval.expires < now() || account.app?.id !== input.device_id) fail(404, 'approval_not_found', 'That request ran out.');
      const decision = input.decision === 'approve' ? 'approve' : 'deny';
      const number = String(input.number ?? '');
      if (!signedBy(account.app.key, APP_MESSAGES.answer(id, approval.nonce, decision, number), input.signature)) fail(401, 'device_unknown', 'This phone is not set up for this account.');
      const yes = decision === 'approve' && number === approval.number;
      approval.state = yes ? 'approved' : 'denied';
      account.history.unshift({ event: yes ? 'Sign-in approved in the app' : decision === 'approve' ? 'Sign-in stopped: wrong number chosen in the app' : 'Sign-in turned down in the app', at: now() });
      emit(yes ? 'app_approval_approved' : 'app_approval_denied');
      return { state: approval.state, ...(yes ? {} : { next: 'If you did not try to sign in, change your password.' }) };
    },

    mockInbox() {
      return {
        text_messages: sms,
        sent: { sms: events.filter((e) => e.name === 'sms_sent').length, push: inbox.filter((m) => m.kind === 'push').length },
        notice: 'Mock only. A real identity provider never returns messages or codes over its API.',
        messages: inbox.slice(0, 10).map((m) => ({ ...m, at: new Date(m.at).toISOString() })),
        authenticator_codes: [
          ...[...accounts.values()].filter((a) => a.totp).map((a) => ({ email: a.email, code: totp(a.totp.secret, now()) })),
          ...[...flows.values()].filter((f) => f.data.newTotp).map((f) => ({ email: byId(f.account).email, code: totp(f.data.newTotp, now()) })),
        ],
      };
    },
  };
}
