import { constants, createHash, createPublicKey, publicEncrypt, randomBytes, randomUUID, timingSafeEqual, verify } from 'node:crypto';

import { HEADER, RESULT } from '../attest/header.mjs';
import { ApiError } from './core.mjs';

const COOKIE = '_identity_idp_session';
const token = (n = 32) => randomBytes(n).toString('base64url');
const escape = (text) => String(text).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const hidden = (name, value = '') => ({ name, type: 'hidden', value: String(value), checked: false });
const input = (name, type = 'text', value = '', checked = false) => ({ name, type, value, checked });

const STEP_PATHS = {
  email_password: '/',
  mfa_totp: '/login/two_factor/authenticator',
  mfa_sms: '/login/two_factor/sms',
  mfa_backup_code: '/login/two_factor/backup_code',
  mfa_webauthn: '/login/two_factor/webauthn?platform=true',
  enter_email: '/sign_up/enter_email',
  confirm_email: '/sign_up/verify_email',
  setup_mfa: '/authentication_methods_setup',
  setup_totp: '/authenticator_setup',
  setup_backup_codes: '/backup_code_setup',
  setup_webauthn: '/webauthn_setup?platform=true',
  setup_phone: '/phone_setup',
};

const SELECTION_TO_METHOD = { webauthn_platform: 'webauthn', auth_app: 'totp', backup_code: 'backup_codes', phone: 'sms', sms: 'sms' };
const METHOD_TO_SELECTION = { webauthn: 'webauthn_platform', totp: 'auth_app', backup_code: 'backup_code', sms: 'sms' };

const DIGESTS = ['sha1', 'sha224', 'sha256', 'sha384', 'sha512'];

const BOUND = 'login-passport-chip-active-authentication-v1:';
const TRAILERS = { 0x33: 'sha1', 0x34: 'sha256', 0x35: 'sha512', 0x36: 'sha384', 0x38: 'sha224' };

const masked = (email) => String(email ?? '').replace(/^(.)[^@]*(@.*)$/, '$1***$2').slice(0, 64);

export function chipSigned(dg15, signature, nonce) {
  if (typeof signature !== 'string' || !signature) return false;
  try {
    const sent = Buffer.from(signature, 'base64');
    const challenge = createHash('sha256').update(`${BOUND}${nonce}`, 'latin1').digest().subarray(0, 8);
    const long = dg15[1] & 0x80 ? 2 + (dg15[1] & 0x7f) : 2;
    const key = createPublicKey({ key: dg15.subarray(long), format: 'der', type: 'spki' });
    if (key.asymmetricKeyType === 'ec') return DIGESTS.some((digest) => verify(digest, challenge, { key, dsaEncoding: 'ieee-p1363' }, sent));
    if (key.asymmetricKeyType !== 'rsa') return false;
    const direct = publicEncrypt({ key, padding: constants.RSA_NO_PADDING }, sent);
    const modulus = BigInt(`0x${Buffer.from(key.export({ format: 'jwk' }).n, 'base64url').toString('hex')}`);
    const other = Buffer.from((modulus - BigInt(`0x${direct.toString('hex')}`)).toString(16).padStart(direct.length * 2, '0'), 'hex');
    return [direct, other].some((opened) => {
      const last = opened[opened.length - 1];
      const digest = last === 0xbc ? 'sha1' : last === 0xcc ? TRAILERS[opened[opened.length - 2]] : null;
      if (!digest || opened[0] !== 0x6a) return false;
      const size = createHash(digest).digest().length;
      const end = opened.length - (last === 0xbc ? 1 : 2);
      return timingSafeEqual(opened.subarray(end - size, end), createHash(digest).update(opened.subarray(1, end - size)).update(challenge).digest());
    });
  } catch {
    return false;
  }
}

function passportClaims(dg1) {
  const at = dg1.indexOf(Buffer.from([0x5f, 0x1f]));
  if (at < 0) return null;
  const length = dg1[at + 2];
  const zone = dg1.subarray(at + 3, at + 3 + length).toString('latin1');
  if (zone.length !== 88 || zone[0] !== 'P') return null;
  const [family, given = ''] = zone.slice(5, 44).split('<<');
  const clean = (part) => part.replace(/</g, ' ').trim();
  const date = (yymmdd, future) => {
    const year = Number(yymmdd.slice(0, 2));
    const century = future || year <= new Date().getUTCFullYear() % 100 ? 2000 : 1900;
    return `${century + year}-${yymmdd.slice(2, 4)}-${yymmdd.slice(4, 6)}`;
  };
  return { given_name: clean(given), family_name: clean(family), birthdate: date(zone.slice(57, 63), false), document_expires: date(zone.slice(65, 71), true), issuing_state: zone.slice(2, 5) };
}

const CAPTURE_VALID_MS = 15 * 60_000;

const STYLE = 'body{margin:0;background:#f0f0f0;color:#1b1b1b;font:17px/1.5 system-ui,sans-serif}main{max-width:30rem;margin:3rem auto;background:#fff;padding:2rem 2.25rem;border-radius:.5rem}h1{font-size:1.6rem;line-height:1.25;margin:0 0 1rem}input:not([type=hidden]):not([type=radio]):not([type=checkbox]){display:block;width:100%;box-sizing:border-box;font:inherit;padding:.55rem;margin:.35rem 0 1rem;border:1px solid #565c65;border-radius:.25rem}label{display:block;font-weight:600}button,.button{display:inline-block;font:inherit;font-weight:700;color:#fff;background:#005ea2;border:0;border-radius:.25rem;padding:.7rem 1.25rem;text-decoration:none;cursor:pointer}.usa-alert{border-left:.5rem solid #d54309;background:#f4e3db;padding:.75rem 1rem;margin-bottom:1rem}.usa-alert p{margin:0}.note{color:#565c65;font-size:.9rem}.done{border-left:.5rem solid #00a91c;background:#ecf3ec;padding:.75rem 1rem}code{word-break:break-all;font-size:.85rem}.mock{background:#1b1b1b;color:#fff;font-size:.8rem;padding:.3rem 1rem}';

const LABELS = { 'user[email]': 'Email address', 'user[password]': 'Password', code: 'One-time code', 'backup_code_verification_form[backup_code]': 'Backup code', 'password_form[password]': 'Password', name: 'Name' };

export function createRails({ idp, attestation, recaptcha = false, origins = [], app = 'http://127.0.0.1:8081/', portrait = false, selfie = false, selfieOutcome = 'match', selfieVendor = null, livenessJudged = true, passkey = false, relyingParty = 'secure.login.gov', digitalId = false, now = () => Date.now() }) {
  const sessions = new Map();
  const captures = new Map();
  const allowed = new Set(origins);

  function sessionFor(request, headers) {
    const sent = /(?:^|;\s*)_identity_idp_session=([^;]+)/.exec(request.headers.cookie ?? '')?.[1];
    let session = sent ? sessions.get(sent) : null;
    if (!session) {
      session = { id: token(16), csrf: token(), flow: null, bearer: null, ids: new Map() };
      sessions.set(session.id, session);
      headers['Set-Cookie'] = `${COOKIE}=${session.id}; path=/; httponly; samesite=lax`;
    }
    return session;
  }

  const step = (session) => {
    if (!session.flow) return null;
    try {
      return idp.getFlow(session.flow.id, session.flow.secret).step;
    } catch {
      session.flow = null;
      return null;
    }
  };

  function land(session, next) {
    if (next.kind === 'complete') {
      session.flow = null;
      if (next.session_token) session.bearer = next.session_token;
      return next.next === 'account' ? '/account/two_factor_authentication' : '/account';
    }
    return STEP_PATHS[next.kind] ?? '/verify';
  }

  const start = (session, kind) => {
    const flow = idp.createFlow({ kind });
    session.flow = { id: flow.id, secret: flow.secret };
    return flow.step;
  };

  const submit = (session, name, values) => idp.submit(session.flow.id, session.flow.secret, name, values).step;

  const form = (session, action, fields, { id = '', method = 'post' } = {}) => ({
    id,
    action,
    method,
    fields: [hidden('authenticity_token', session.csrf), ...(method === 'post' ? [] : [hidden('_method', method)]), ...fields],
  });

  function pages(session, path, current, alert) {
    const base = { path, alert: alert ?? null, errors: [], forms: [], data: {}, extra: '' };
    const remember = input('remember_device', 'checkbox', 'true');
    if (path === '/') {
      return { ...base, screen: 'sign_in', heading: 'Sign in for existing users', forms: [form(session, '/', [input('user[email]', 'email'), input('user[password]', 'password'), hidden('platform_authenticator_available')], { id: 'new_user' })] };
    }
    if (path === '/sign_in_security_check_failed') return { ...base, screen: 'blocked', heading: 'Security check failed' };
    if (path === '/login/two_factor/authenticator' && current?.kind === 'mfa_totp') {
      return { ...base, screen: 'totp', heading: 'Enter your one-time code', forms: [form(session, path, [input('code'), remember])] };
    }
    if (path === '/login/two_factor/sms' && current?.kind === 'mfa_sms') {
      return { ...base, screen: 'sms', heading: 'Enter your one-time code', forms: [form(session, path, [input('code'), remember])], data: { phone: current.phone } };
    }
    if (path === '/login/two_factor/backup_code' && current?.kind === 'mfa_backup_code') {
      return { ...base, screen: 'backup_code', heading: 'Enter your backup code', forms: [form(session, path, [input('backup_code_verification_form[backup_code]')])] };
    }
    if (path === '/login/two_factor/webauthn' && current?.kind === 'mfa_webauthn') {
      const challenge = [...Buffer.from(current.public_key.challenge, 'base64url')];
      const credentials = current.public_key.allow_credentials.map((c) => ({ id: c.id, transports: ['internal'] }));
      const fields = [hidden('platform', 'true'), remember, hidden('credential_id'), hidden('authenticator_data'), hidden('signature'), hidden('client_data_json'), hidden('webauthn_error'), hidden('screen_lock_error')];
      return {
        ...base,
        screen: 'webauthn',
        heading: 'Use face or touch unlock',
        forms: [form(session, '/login/two_factor/webauthn', fields, { id: 'webauthn-form', method: 'patch' })],
        data: { user_challenge: challenge, credentials },
        extra: `<lg-webauthn-verify-button data-credentials="${escape(JSON.stringify(credentials))}" data-user-challenge="${escape(JSON.stringify(challenge))}"></lg-webauthn-verify-button>`,
      };
    }
    if (path === '/login/two_factor/options' && current?.kind?.startsWith('mfa_')) {
      const all = [current.kind.slice(4), ...current.alternatives.map((a) => a.method)];
      const fields = [...new Set(all)].map((m) => input('two_factor_options_form[selection]', 'radio', METHOD_TO_SELECTION[m] ?? m));
      return { ...base, screen: 'options', heading: 'Choose your authentication method', forms: [form(session, path, fields)] };
    }
    if (path === '/sign_up/enter_email') {
      const fields = [input('user[email]', 'email'), hidden('user[email_language]', 'en'), hidden('user[terms_accepted]', '0'), input('user[terms_accepted]', 'checkbox', '1'), ...(recaptcha ? [hidden('user[recaptcha_token]')] : [])];
      return { ...base, screen: 'enter_email', heading: 'Create an account for new users', forms: [form(session, path, fields, { id: 'new_user' })] };
    }
    if (path === '/sign_up/verify_email' && current?.kind === 'confirm_email') return { ...base, screen: 'verify_email', heading: 'Check your email', data: { email: current.email } };
    if (path === '/sign_up/enter_password' && current?.kind === 'create_password') {
      const fields = [input('password_form[password]', 'password'), input('password_form[password_confirmation]', 'password'), hidden('confirmation_token', session.confirmation ?? ''), hidden('platform_authenticator_available')];
      return { ...base, screen: 'enter_password', heading: 'Create a strong password', forms: [form(session, '/sign_up/create_password', fields)] };
    }
    if (path === '/authentication_methods_setup' && current?.kind === 'setup_mfa') {
      const fields = ['webauthn_platform', 'auth_app', 'phone', 'backup_code'].map((value) => input('two_factor_options_form[selection][]', 'checkbox', value));
      return { ...base, screen: 'methods_setup', heading: 'Authentication method setup', forms: [form(session, path, [...fields, hidden('platform_authenticator_available')], { method: 'patch' })] };
    }
    if (path === '/authenticator_setup' && current?.kind === 'setup_totp') {
      return { ...base, screen: 'totp_setup', heading: 'Add an authentication app', forms: [form(session, path, [input('name'), input('code'), remember], { method: 'patch' })], data: { totp_secret: current.secret }, extra: `<code id="qr-code">${escape(current.secret)}</code>` };
    }
    if (path === '/backup_code_setup' && current?.kind === 'setup_backup_codes') {
      return {
        ...base,
        screen: 'backup_codes',
        heading: 'Save these backup codes',
        forms: [form(session, '/backup_code_continue', [input('backup_code_accepted_form[backup_code_notice_accepted]', 'checkbox', '1')], { method: 'patch' })],
        data: { backup_codes: current.codes },
        extra: current.codes.map((code) => `<code>${escape(code)}</code>`).join(''),
      };
    }
    if (path === '/webauthn_setup' && current?.kind === 'setup_webauthn') {
      const challenge = [...Buffer.from(current.public_key.challenge, 'base64url')];
      const fields = [hidden('user_id', current.public_key.user.id), hidden('user_email', current.public_key.user.name), hidden('user_challenge', JSON.stringify(challenge)), hidden('exclude_credentials'), hidden('webauthn_id'), hidden('attestation_object'), hidden('client_data_json'), hidden('authenticator_data_value'), hidden('transports'), hidden('platform_authenticator', 'true'), remember];
      return { ...base, screen: 'webauthn_setup', heading: 'Set up face or touch unlock', forms: [form(session, '/webauthn_setup', fields, { id: 'webauthn-form', method: 'patch' })], data: { user_challenge: challenge, user_id: current.public_key.user.id, exclude_credentials: [] } };
    }
    return null;
  }

  function accountPages(session, path) {
    const account = idp.account(session.bearer);
    const signOut = form(session, '/logout', [], { method: 'delete' });
    if (path === '/account') {
      return { path, screen: 'account', heading: 'Your account', alert: null, errors: [], forms: [signOut], data: { email: account.email, identity_verified: account.identity_verified }, extra: `<p id="account-email">${escape(account.email)}</p>${account.identity_verified ? '<span class="verified-badge">Verified</span>' : ''}` };
    }
    const keys = account.authenticators.filter((a) => a.method === 'webauthn');
    session.ids = new Map(keys.map((key, index) => [String(index + 1), key.id]));
    const authenticators = keys.map((key, index) => ({ id: String(index + 1), name: key.label, remove: `/api/internal/two_factor_authentication/webauthn/${index + 1}` }));
    const others = account.authenticators.filter((a) => a.method !== 'webauthn').map((a) => METHOD_TO_SELECTION[a.method]);
    const links = { auth_app: '/manage/auth_app/1', backup_code: '/backup_code_regenerate', sms: '/manage/phone/1' };
    const extra = authenticators.map((a) => `<lg-manageable-authenticator api-url="${a.remove}" configuration-name="${escape(a.name)}" unique-id="${a.id}"></lg-manageable-authenticator>`).join('') + others.map((o) => `<a href="${links[o]}">Manage</a>`).join('');
    return { path, screen: 'methods', heading: 'Your authentication methods', alert: null, errors: [], forms: [signOut], data: { authenticators, methods: others.map((o) => links[o]) }, extra };
  }

  function html(session, page) {
    const fields = (f) =>
      f.fields
        .map((x) => `${LABELS[x.name] && x.type !== 'hidden' ? `<label for="${escape(x.name)}">${LABELS[x.name]}</label>` : ''}<input type="${x.type}" id="${escape(x.name)}" name="${escape(x.name)}" value="${escape(x.value)}"${x.checked ? ' checked' : ''} />`)
        .join('');
    const alert = page.alert ? `<div class="usa-alert usa-alert--error" role="alert"><div class="usa-alert__body"><p class="usa-alert__text">${escape(page.alert)}</p></div></div>` : '';
    const body = page.forms.map((f) => `<form${f.id ? ` id="${f.id}"` : ''} action="${f.action}" accept-charset="UTF-8" method="post">${fields(f)}<button name="button" type="submit">Submit</button></form>`).join('');
    return `<!doctype html><html lang="en"><head><meta charset="utf-8" /><title>${escape(page.heading)} | Mock identity provider</title><meta name="csrf-param" content="authenticity_token" /><meta name="csrf-token" content="${session.csrf}" /><style>${STYLE}</style></head><body><div class="mock">A mock identity provider with invented accounts. Not Login.gov.</div><main>${alert}<h1>${escape(page.heading)}</h1>${page.extra ?? ''}${body}</main></body></html>`;
  }

  const safeEqual = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

  return async function handle(request, response, url) {
    const path = url.pathname.replace(/(.)\/$/, '$1');
    const known =
      path === '/' ||
      /^\/(login\/two_factor|sign_up|account|logout|otp\/send|authentication_methods_setup|authenticator_setup|backup_code_|webauthn_setup|sign_in_security_check_failed|verify$|phone_setup|verify\/(hybrid_handoff|link_sent\/poll|passport_chip)$)/.test(path) ||
      /^\/api\/(internal|verify\/passport_chip|verify\/digital_id)/.test(path);
    if (!known) return false;

    const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
    const origin = request.headers.origin;
    if (origin && allowed.has(origin)) {
      headers['Access-Control-Allow-Origin'] = origin;
      headers['Access-Control-Allow-Credentials'] = 'true';
      headers['Access-Control-Allow-Headers'] = 'Content-Type, Accept, X-CSRF-Token, X-Login-App, X-Login-App-Attestation';
      headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, DELETE, OPTIONS';
      headers['Access-Control-Expose-Headers'] = RESULT;
      headers.Vary = 'Origin';
    }
    if (request.method === 'OPTIONS') {
      response.writeHead(origin && allowed.has(origin) ? 204 : 403, headers);
      response.end();
      return true;
    }

    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const raw = Buffer.concat(chunks).toString('utf8');
    const json = (request.headers['content-type'] ?? '').includes('application/json');
    let params = new URLSearchParams();
    let body = {};
    if (json) {
      try {
        body = raw ? JSON.parse(raw) : {};
      } catch {
        body = {};
      }
    } else params = new URLSearchParams(raw);
    const method = (params.get('_method') ?? request.method).toUpperCase();
    const session = sessionFor(request, headers);
    const wantsJson = request.headers['x-login-app'] === '1';
    const attested = request.method === 'GET' || /^\/api\/verify\/(passport_chip|digital_id)/.test(url.pathname) ? { result: 'unverified' } : attestation.verify(request.headers[HEADER], { method: request.method, path: url.pathname, body: raw });
    if (attested.result !== 'unverified') headers[RESULT] = attested.result;

    const redirect = (to) => {
      response.writeHead(302, { ...headers, Location: to });
      response.end();
      return true;
    };
    const sendJson = (status, value) => {
      response.writeHead(status, { ...headers, 'Content-Type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify(value));
      return true;
    };
    const render = (page, status = 200) => {
      if (wantsJson) {
        const { extra: _extra, ...rest } = page;
        return sendJson(status, { v: 1, csrf_token: session.csrf, ...rest });
      }
      response.writeHead(status, { ...headers, 'Content-Type': 'text/html; charset=utf-8' });
      response.end(html(session, page));
      return true;
    };
    const other = (heading) => render({ path, screen: 'other', heading, alert: null, errors: [], forms: [], data: {} });

    if (method !== 'GET' && !/^\/api\/verify\/(passport_chip|digital_id)/.test(path)) {
      const sent = params.get('authenticity_token') ?? request.headers['x-csrf-token'] ?? '';
      if (!safeEqual(String(sent), session.csrf)) {
        if (path.startsWith('/api/')) return sendJson(403, { error: 'Invalid authenticity token' });
        return redirect('/');
      }
    }

    try {
      if (path.startsWith('/api/')) {
        if (method === 'GET' && path === '/api/internal/sessions') {
          return sendJson(200, session.bearer ? { live: true, timeout: new Date(now() + 15 * 60_000).toISOString() } : { live: false, timeout: null });
        }
        if (method === 'GET' && path === '/api/internal/app_attestation/challenge') {
          return attestation.configured ? sendJson(200, attestation.challenge({ platform: url.searchParams.get('platform'), keyId: url.searchParams.get('key_id') })) : sendJson(404, { error: 'Not found' });
        }
        const key = /^\/api\/internal\/two_factor_authentication\/webauthn\/(\d+)$/.exec(path);
        if (key && method === 'DELETE') {
          const id = session.ids.get(key[1]);
          if (!session.bearer || !id) return sendJson(401, { error: 'Unauthorized' });
          idp.removeAuthenticator(session.bearer, id);
          return sendJson(200, { success: true });
        }
        const native = /^\/api\/verify\/(passport_chip|digital_id|passport_chip\/selfie|passport_chip\/passkey)$/.exec(path)?.[1];
        if (native && (method === 'GET' || method === 'POST')) {
          const uuid = String(method === 'GET' ? (url.searchParams.get('document-capture-session') ?? '') : (body.document_capture_session_uuid ?? ''));
          const capture = captures.get(uuid);
          if (!capture || capture.requested + CAPTURE_VALID_MS < now()) return sendJson(404, { error: 'not_found' });
          if (capture.cancelled) return sendJson(410, { error: 'cancelled' });
          if (native === 'digital_id' && !digitalId) return sendJson(404, { error: 'not_found' });
          if (native === 'passport_chip/selfie' && !selfie) return sendJson(404, { error: 'not_found' });
          if (native === 'passport_chip/passkey' && !passkey) return sendJson(404, { error: 'not_found' });
          const refuse = (error) => sendJson(422, { verified: false, error });
          if (method === 'GET') {
            const nonce = token(32);
            session.chip = { nonce, uuid, kind: native, expires: now() + 300_000 };
            const account = idp.account(capture.bearer);
            if (native === 'passport_chip') return sendJson(200, { nonce, expires_in: 300, account: masked(account.email), ...(portrait || selfie ? { portrait: true } : {}) });
            if (native === 'digital_id') {
              return sendJson(200, { nonce, expires_in: 300, digital_id: { apple_identity_document: true, openid4vp_dc_api: { request: JSON.stringify({ requests: [{ protocol: 'openid4vp-v1-unsigned', data: { response_type: 'vp_token', response_mode: 'dc_api.jwt', nonce, mock: true } }] }) } } });
            }
            if (native === 'passport_chip/selfie') return capture.portrait ? sendJson(200, { nonce, expires_in: 300, ...(selfieVendor ? { capture: { kind: selfieVendor, session_id: token(8) } } : {}) }) : refuse('chip_read_missing');
            session.chip.challenge = token(32);
            const hint = masked(account.email);
            return sendJson(200, {
              nonce,
              expires_in: 300,
              public_key: {
                challenge: session.chip.challenge,
                rp: { id: relyingParty, name: 'Login.gov' },
                user: { id: createHash('sha256').update(String(account.email)).digest('base64url').slice(0, 22), name: hint, display_name: hint },
                pub_key_cred_params: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
                exclude_credentials: [],
                authenticator_selection: { authenticator_attachment: 'platform', resident_key: 'required', user_verification: 'required' },
                attestation: 'none',
              },
            });
          }
          const issued = session.chip;
          session.chip = null;
          const fresh = issued && issued.kind === native && issued.uuid === uuid && issued.expires >= now() && safeEqual(String(body.nonce ?? ''), issued.nonce);
          const attestedHere = !attestation.configured || attestation.verify(request.headers[HEADER], { method: request.method, path: url.pathname, body: raw }, { challenge: issued?.nonce ?? '' }).result === 'verified';
          if (native === 'passport_chip/passkey') {
            if (!attestedHere) return refuse('attestation');
            if (!fresh) return refuse('nonce');
            let client = null;
            try {
              client = JSON.parse(Buffer.from(String(body.client_data_json ?? ''), 'base64').toString('utf8'));
            } catch {
              return refuse('passkey');
            }
            if (!String(body.attestation_object ?? '') || client?.type !== 'webauthn.create' || !safeEqual(String(client.challenge ?? ''), issued.challenge)) return refuse('passkey');
            capture.pendingPasskey = { acted: client.origin === 'harness', device: String(body.device_name ?? '').slice(0, 80) };
            return sendJson(200, { verified: true, pending: 'browser_confirmation' });
          }
          if (native === 'passport_chip/selfie') {
            if (!attestedHere) return refuse('attestation');
            if (!fresh) return refuse('nonce');
            if (!capture.portrait) return refuse('chip_read_missing');
            capture.faces = (capture.faces ?? 0) + 1;
            const image = Buffer.from(String(body.selfie?.image ?? ''), 'base64');
            if (!image.length || image.length > 4 * 1024 * 1024) return refuse('selfie_malformed');
            const said = /^acted-face:(\w+)$/.exec(image.toString('latin1'))?.[1];
            const outcome = said ?? selfieOutcome;
            if (outcome === 'exhausted' || capture.faces > 3) return sendJson(429, { error: 'rate_limited' });
            if (outcome === 'unavailable') return refuse('selfie_unavailable');
            if (outcome === 'poor_quality') return refuse('selfie_quality');
            if (outcome !== 'match') return refuse(outcome === 'not_live' ? 'selfie_not_live' : 'selfie_no_match');
            if (!livenessJudged) return refuse('selfie_liveness_unavailable');
            capture.portrait = false;
            capture.result = { ...capture.result, selfie: said ? 'acted' : 'mock', prompts: body.selfie?.liveness?.provider ?? 'none' };
            return sendJson(200, { verified: true });
          }
          if (native === 'digital_id') {
            if (!attestedHere) return refuse('attestation');
            if (!fresh || capture.result) return refuse('nonce');
            const shown = body.digital_id;
            if (typeof shown?.format !== 'string' || typeof shown?.response !== 'string') return refuse('digital_id_format');
            const [wallet, bound] = shown.response.split(':');
            if (shown.format !== 'harness' || !/^(apple|google)$/.test(wallet) || bound !== issued.nonce) return refuse('digital_id_unsupported');
            capture.result = { success: true, evidence: 'digital_id', digital_id: `acted:${wallet}` };
            idp.acceptChipEvidence(capture.bearer, { given_name: 'Alex', family_name: 'Sample', birthdate: '1991-02-17' });
            return sendJson(200, { verified: true });
          }
          if (capture.result || !fresh) return refuse('nonce');
          if (!attestedHere) return refuse('attestation');
          const sod = Buffer.from(String(body.sod ?? ''), 'base64');
          const groups = Object.entries(body.data_groups ?? {}).map(([number, value]) => [number, Buffer.from(String(value), 'base64')]);
          const dg1 = groups.find(([number]) => number === '1')?.[1];
          if (!sod.length || !groups.length) return refuse('malformed');
          if (!dg1) return refuse('data_group_missing');
          if ((portrait || selfie) && !groups.some(([number]) => number === '2')) return refuse('portrait_missing');
          if (!groups.every(([, bytes]) => DIGESTS.some((d) => sod.includes(createHash(d).update(bytes).digest())))) return refuse('data_group_hash');
          const claims = passportClaims(dg1);
          if (!claims) return refuse('unsupported_document');
          if (new Date(`${claims.document_expires}T23:59:59Z`).getTime() < now()) return refuse('expired_document');
          const dg15 = groups.find(([number]) => number === '15')?.[1];
          if (dg15 && !chipSigned(dg15, body.active_authentication?.signature, issued.nonce)) return refuse('active_authentication');
          const checks = body.device?.clone_checks ?? [];
          if (!checks.length || !checks.every((c) => c.ok === true)) return refuse('clone_check');
          capture.result = { success: true, passive_authentication: 'not_checked' };
          capture.portrait = selfie;
          idp.acceptChipEvidence(capture.bearer, claims);
          return sendJson(200, { verified: true, ...(portrait || selfie ? { next: 'selfie' } : {}) });
        }
        return sendJson(404, { error: 'Not found' });
      }

      if (path === '/logout' && method === 'DELETE') {
        if (session.bearer) idp.signOut(session.bearer);
        session.bearer = null;
        session.flow = null;
        return redirect('/');
      }

      if (path === '/verify/passport_chip' && method === 'GET') {
        return render({ path, screen: 'other', heading: 'Open this link on your phone, in the Login app', alert: null, errors: [], forms: [], data: {}, extra: '<p>The Login app reads the chip in your passport to prove who you are. Install it on a phone that can read a chip, then open this link again or scan the code on the page you came from.</p>' });
      }

      if (path === '/verify/link_sent/poll' && method === 'GET') {
        const capture = session.bearer && session.capture ? captures.get(session.capture) : null;
        if (!capture) return sendJson(401, {});
        if (capture.cancelled) return sendJson(410, {});
        return sendJson(capture.result ? 200 : 202, {});
      }

      if (path === '/verify/hybrid_handoff' && method === 'GET') {
        if (!session.bearer) return redirect('/');
        idp.account(session.bearer);
        const uuid = randomUUID();
        captures.set(uuid, { bearer: session.bearer, requested: now(), cancelled: false, result: null });
        session.capture = uuid;
        const link = `${app}${app.includes('?') ? '&' : '?'}document-capture-session=${uuid}`;
        const extra = `<div id="waiting"><p>Use the Login app to read your passport’s chip. Open this link on your phone, or scan it:</p><p><a class="button" id="app-link" href="${escape(link)}">Open the Login app</a></p><p><code>${escape(link)}</code></p><p class="note">The link works for 15 minutes. This page carries on by itself when the app has read your passport.</p><p class="note" id="status" role="status">Waiting for the app…</p></div><div id="done" class="done" hidden><p><strong>The app sent its result.</strong> On the real website the next step would be a photo of your face, to check the passport is yours. This mock stops here.</p></div><script>(function poll(){fetch('/verify/link_sent/poll',{credentials:'same-origin'}).then(function(r){if(r.status===200){document.getElementById('waiting').hidden=true;document.getElementById('done').hidden=false;document.querySelector('h1').textContent='Identity proved';}else if(r.status===202){setTimeout(poll,1500);}else{document.getElementById('status').textContent='This request has ended. Start again.';}}).catch(function(){setTimeout(poll,3000);});})();</script>`;
        return render({ path, screen: 'other', heading: 'Prove who you are with your passport', alert: null, errors: [], forms: [], data: { document_capture_session_uuid: uuid, link }, extra });
      }

      if (path === '/account' || path === '/account/two_factor_authentication') {
        if (!session.bearer) return redirect('/');
        return render(accountPages(session, path));
      }

      if (method === 'GET') {
        if (path === '/' && session.bearer) return redirect('/account');
        if (path === '/otp/send') {
          if (!step(session)?.kind?.startsWith('mfa_')) return redirect('/');
          return redirect(land(session, submit(session, 'switch_mfa', { method: 'sms' })));
        }
        if (path === '/sign_up/email/confirm') {
          if (step(session)?.kind !== 'confirm_email') return redirect('/sign_up/enter_email');
          session.confirmation = url.searchParams.get('confirmation_token') ?? '';
          submit(session, 'confirm_email', { code: session.confirmation });
          return redirect(`/sign_up/enter_password?confirmation_token=${encodeURIComponent(session.confirmation)}`);
        }
        if (path === '/webauthn_setup' && session.bearer && step(session)?.kind !== 'setup_webauthn') {
          const flow = idp.addAuthenticator(session.bearer);
          session.flow = { id: flow.id, secret: flow.secret };
          submit(session, 'setup_mfa', { method: 'webauthn' });
        }
        const page = pages(session, path, step(session));
        if (page) return render(page);
        if (path === '/verify' || path === '/phone_setup') return other('Continue in a browser');
        return redirect('/');
      }

      const fail = (message) => {
        const page = pages(session, path === '/sign_up/create_password' ? '/sign_up/enter_password' : path === '/backup_code_continue' ? '/backup_code_setup' : path, step(session), message);
        return page ? render(page) : redirect('/');
      };
      const advance = (name, values) => redirect(land(session, submit(session, name, values)));
      const remember = params.get('remember_device') === 'true';
      const current = step(session);

      if (path === '/' && method === 'POST') {
        start(session, 'sign_in');
        return advance('email_password', { email: params.get('user[email]'), password: params.get('user[password]') });
      }
      if (path === '/login/two_factor/authenticator' && current?.kind === 'mfa_totp') return advance('mfa_totp', { code: params.get('code'), remember_device: remember });
      if (path === '/login/two_factor/sms' && current?.kind === 'mfa_sms') return advance('mfa_sms', { code: params.get('code'), remember_device: remember });
      if (path === '/login/two_factor/backup_code' && current?.kind === 'mfa_backup_code') return advance('mfa_backup_code', { code: params.get('backup_code_verification_form[backup_code]') });
      if (path === '/login/two_factor/webauthn' && method === 'PATCH' && current?.kind === 'mfa_webauthn') {
        return advance('mfa_webauthn', { credential_id: params.get('credential_id'), authenticator_data: params.get('authenticator_data'), client_data_json: params.get('client_data_json'), signature: params.get('signature'), remember_device: remember });
      }
      if (path === '/login/two_factor/options' && current?.kind?.startsWith('mfa_')) {
        const method = SELECTION_TO_METHOD[params.get('two_factor_options_form[selection]')] ?? params.get('two_factor_options_form[selection]');
        return advance('switch_mfa', { method: method === 'backup_codes' ? 'backup_code' : method });
      }
      if (path === '/sign_up/enter_email') {
        if (recaptcha && !params.get('user[recaptcha_token]') && attested.result !== 'verified') return redirect('/sign_in_security_check_failed');
        if (params.getAll('user[terms_accepted]').pop() !== '1') return fail('You must agree to the rules of use to continue.');
        start(session, 'create_account');
        return advance('enter_email', { email: params.get('user[email]') });
      }
      if (path === '/sign_up/create_password' && current?.kind === 'create_password') {
        if (params.get('password_form[password]') !== params.get('password_form[password_confirmation]')) return fail('Your passwords don’t match.');
        return advance('create_password', { password: params.get('password_form[password]') });
      }
      if (path === '/authentication_methods_setup' && method === 'PATCH' && current?.kind === 'setup_mfa') {
        const chosen = params.getAll('two_factor_options_form[selection][]')[0];
        if (!SELECTION_TO_METHOD[chosen]) return fail('Select an authentication method.');
        return advance('setup_mfa', { method: SELECTION_TO_METHOD[chosen] });
      }
      if (path === '/authenticator_setup' && method === 'PATCH' && current?.kind === 'setup_totp') return advance('setup_totp', { code: params.get('code') });
      if (path === '/backup_code_continue' && method === 'PATCH' && current?.kind === 'setup_backup_codes') return advance('setup_backup_codes', { saved: true });
      if (path === '/webauthn_setup' && method === 'PATCH' && current?.kind === 'setup_webauthn') {
        return advance('setup_webauthn', { credential_id: params.get('webauthn_id'), attestation_object: params.get('attestation_object'), client_data_json: params.get('client_data_json'), name: 'Login app on this phone' });
      }
      return redirect('/');
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      if (path.startsWith('/api/')) return sendJson(error.status, { success: false, error: error.message });
      const back = path === '/sign_up/create_password' ? '/sign_up/enter_password' : path === '/backup_code_continue' ? '/backup_code_setup' : path === '/sign_up/email/confirm' ? '/sign_up/verify_email' : path;
      const page = pages(session, back, step(session), error.message) ?? pages(session, '/', null, error.message);
      return render(page);
    }
  };
}
