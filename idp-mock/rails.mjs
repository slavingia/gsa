import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';

import { HEADER, RESULT } from '../attest/header.mjs';
import { checkChipRead } from './chip.mjs';
import { createVerifier } from './verifier.mjs';
import { ApiError, SEED } from './core.mjs';
import { createPush } from './push.mjs';
import { portraitIn, REFUSALS } from './rekognition.mjs';
import { readRegistration, WebauthnError } from './webauthn.mjs';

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

const META = {
  'user[email]': { label: 'Email address', autocomplete: 'email' },
  'user[password]': { label: 'Password', autocomplete: 'current-password' },
  code: { label: 'One-time code', mask: 'code', autocomplete: 'one-time-code' },
  name: { label: 'Name for this app', hint: 'For example, Authenticator' },
  remember_device: { label: 'Remember this phone' },
  'backup_code_verification_form[backup_code]': { label: 'Backup code' },
  'password_form[password]': { label: 'Password', hint: '12 characters or more', autocomplete: 'new-password' },
  'password_form[password_confirmation]': { label: 'Password again', autocomplete: 'new-password' },
  'user[terms_accepted]': { label: 'I agree to the rules of use.' },
  'backup_code_accepted_form[backup_code_notice_accepted]': { label: 'I have saved these codes.' },
};
const CHOICES = {
  webauthn_platform: { label: 'Face or touch unlock' },
  auth_app: { label: 'Authentication app' },
  phone: { label: 'Text message' },
  sms: { label: 'Text message' },
  backup_code: { label: 'Backup codes', hint: 'Ten codes to keep somewhere safe' },
};
const describe = (page) => ({
  ...page,
  body: page.body ?? [],
  links: page.links ?? [],
  forms: page.forms.filter((f) => !f.chrome).map((f) => ({
    ...f,
    submits: f.submits ?? [{ label: page.submit ?? 'Continue', primary: true }],
    fields: f.fields.map((x) => (x.type === 'hidden' ? x : { ...(x.type === 'radio' || (x.type === 'checkbox' && CHOICES[x.value] && !META[x.name]) ? CHOICES[x.value] : META[x.name]), ...x })),
  })),
});
const office = (name, street, zip, distance) => {
  const details = { name, street_address: street, formatted_city_state_zip: `SAMPLE CITY, DC, ${zip}-9998`, weekday_hours: '9:00 AM - 5:00 PM', saturday_hours: '9:00 AM - 1:00 PM', sunday_hours: 'Closed' };
  return { value: JSON.stringify(details), label: name, hint: [street, details.formatted_city_state_zip, distance].join(' · ') };
};
const LOCATIONS = [office('SAMPLE STATION', '100 EXAMPLE ST', '20001', '0.4 mi'), office('EXAMPLE ANNEX', '2500 INVENTED AVE', '20002', '1.9 mi')];
const ONE_LINE = /^([^,]+),\s*([^,]+),\s*([A-Za-z]{2}),?\s+(\d{5})(?:-\d{4})?$/;
const ONE_LINE_HINT = 'Enter the street, city, state and ZIP Code. For example: 100 Main St, Helena, MT 59601';
const WEBAUTHN = { user_verification: 'discouraged', timeout: 800000, form: 0, encoding: 'base64' };
const STATES = [['AL', 'Alabama'], ['AK', 'Alaska'], ['AZ', 'Arizona'], ['CA', 'California'], ['CO', 'Colorado'], ['DC', 'District of Columbia'], ['FL', 'Florida'], ['GA', 'Georgia'], ['IL', 'Illinois'], ['MD', 'Maryland'], ['NY', 'New York'], ['TX', 'Texas'], ['VA', 'Virginia'], ['WA', 'Washington']];
const TOTAL = 5;
const at = (current, label) => ({ current, total: TOTAL, label });

export { chipSigned } from './chip.mjs';

const masked = (email) => String(email ?? '').replace(/^(.)[^@]*(@.*)$/, '$1***$2').slice(0, 64);

const CAPTURE_PARAM = 'document-capture-session';
const NONCE_SECONDS = 300;
const CAPTURE_VALID_MS = 15 * 60_000;

const STYLE = 'body{margin:0;background:#f0f0f0;color:#1b1b1b;font:17px/1.5 system-ui,sans-serif}main{max-width:30rem;margin:3rem auto;background:#fff;padding:2rem 2.25rem;border-radius:.5rem}h1{font-size:1.6rem;line-height:1.25;margin:0 0 1rem}input:not([type=hidden]):not([type=radio]):not([type=checkbox]){display:block;width:100%;box-sizing:border-box;font:inherit;padding:.55rem;margin:.35rem 0 1rem;border:1px solid #565c65;border-radius:.25rem}label{display:block;font-weight:600}button,.button{display:inline-block;font:inherit;font-weight:700;color:#fff;background:#005ea2;border:0;border-radius:.25rem;padding:.7rem 1.25rem;text-decoration:none;cursor:pointer}.usa-alert{border-left:.5rem solid #d54309;background:#f4e3db;padding:.75rem 1rem;margin-bottom:1rem}.usa-alert p{margin:0}.note{color:#565c65;font-size:.9rem}.done{border-left:.5rem solid #00a91c;background:#ecf3ec;padding:.75rem 1rem}code{word-break:break-all;font-size:.85rem}.mock{background:#1b1b1b;color:#fff;font-size:.8rem;padding:.3rem 1rem}';

const LABELS = { 'user[email]': 'Email address', 'user[password]': 'Password', code: 'One-time code', 'backup_code_verification_form[backup_code]': 'Backup code', 'password_form[password]': 'Password', name: 'Name' };

function olderThan(version, minimum) {
  if (!/^\d+(\.\d+){0,3}$/.test(version) || !/^\d+(\.\d+){0,3}$/.test(minimum)) return true;
  const have = version.split('.').map(Number);
  const need = minimum.split('.').map(Number);
  for (let at = 0; at < Math.max(have.length, need.length); at++) if ((have[at] ?? 0) !== (need[at] ?? 0)) return (have[at] ?? 0) < (need[at] ?? 0);
  return false;
}

/** The public keys. The rest of the mock answers for them too, and only the app in a browser asks with its own headers. */
const CERTS = '/api/openid_connect/certs';

export function createRails({ idp, attestation, cold = true, ial2 = true, recaptcha = false, origins = [], app = 'http://127.0.0.1:8081/', portrait = false, selfie = false, selfieOutcome = 'match', selfieVendor = null, faceCheck = null, livenessJudged = true, passkey = false, passkeyUnlock = false, relyingParty = 'secure.login.gov', digitalId = false, fixtures = false, appGate = {}, withoutCopyCheck = false, refuseChip = null, push = createPush(), verifierAgents = true, forms = null, issuer = 'http://127.0.0.1:4180', now = () => Date.now() }) {
  let acting = null;
  const verifier = verifierAgents ? createVerifier({ idp, issuer, ...(typeof verifierAgents === 'object' ? verifierAgents : {}), now, mockDocument: fixtures, harness: fixtures, relyingParty, origins }) : null;
  idp.onHistory((account, entry) => {
    push.heard(account.id, entry.event, acting);
  });
  const sessions = new Map();
  const captures = new Map();
  const waiting = new Map();
  let rpId = 'localhost';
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
      // In the digital path the passkey comes before the phone: the website's phone page needs a second factor.
      if (session.idv?.digital) return afterPasskey(session);
      return next.next === 'account' ? '/account/two_factor_authentication' : '/account';
    }
    return STEP_PATHS[next.kind] ?? '/verify';
  }

  const afterPasskey = (session) => (idp.account(session.bearer).rules_accepted ? '/verify/phone' : '/rules_of_use');

  // Once the first email address is confirmed: the Rules of Use if they are still to be accepted, then the agency. Here an agency that has what it needs is the account page.
  const afterEmail = (session) => {
    if (!idp.account(session.bearer).rules_accepted) return '/rules_of_use';
    session.agency = null;
    return '/account';
  };

  const start = (session, kind) => {
    const flow = idp.createFlow({ kind });
    session.flow = { id: flow.id, secret: flow.secret };
    return flow.step;
  };

  const submit = (session, name, values) => idp.submit(session.flow.id, session.flow.secret, name, values).step;

  const form = (session, action, fields, { id = '', method = 'post', submits } = {}) => ({
    id,
    action,
    method,
    ...(submits ? { submits } : {}),
    fields: [hidden('authenticity_token', session.csrf), ...(method === 'post' ? [] : [hidden('_method', method)]), ...fields],
  });

  function pages(session, path, current, alert) {
    const base = { path, alert: alert ?? null, errors: [], forms: [], data: {}, extra: '' };
    const remember = input('remember_device', 'checkbox', 'true');
    if (path === '/') {
      return { ...base, screen: 'sign_in', heading: 'Sign in', submit: 'Sign in', body: [{ type: 'text', text: 'PIV or CAC? Sign in on the website.' }], links: [{ text: 'Create an account', href: '/sign_up/enter_email' }], forms: [form(session, '/', [input('user[email]', 'email'), input('user[password]', 'password'), hidden('platform_authenticator_available')], { id: 'new_user' })] };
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
        submit: 'Continue',
        links: [{ text: 'Choose another way', href: '/login/two_factor/options' }],
        webauthn: { kind: 'get', rp_id: rpId, challenge: current.public_key.challenge, allow: credentials.map((c) => c.id), ...WEBAUTHN, fields: { credential_id: 'credential_id', authenticator_data: 'authenticator_data', client_data_json: 'client_data_json', signature: 'signature' } },
        forms: [form(session, '/login/two_factor/webauthn', fields, { id: 'webauthn-form', method: 'patch' })],
        data: { user_challenge: challenge, credentials },
        extra: `<lg-webauthn-verify-button data-credentials="${escape(JSON.stringify(credentials))}" data-user-challenge="${escape(JSON.stringify(challenge))}"></lg-webauthn-verify-button>`,
      };
    }
    if (path === '/login/two_factor/options' && current?.kind?.startsWith('mfa_')) {
      const all = [current.kind.slice(4), ...current.alternatives.map((a) => a.method)];
      const fields = [...new Set(all)].map((m) => input('two_factor_options_form[selection]', 'radio', METHOD_TO_SELECTION[m] ?? m));
      return { ...base, screen: 'options', heading: 'Choose another way', forms: [form(session, path, fields)] };
    }
    if (path === '/sign_up/enter_email') {
      const fields = [input('user[email]', 'email'), hidden('user[email_language]', 'en'), hidden('user[terms_accepted]', '0'), input('user[terms_accepted]', 'checkbox', '1'), ...(recaptcha ? [hidden('user[recaptcha_token]')] : [])];
      return { ...base, screen: 'enter_email', heading: 'Create an account', links: [{ text: 'Rules of Use', href: 'https://www.login.gov/policy/rules-of-use/', external: true }], forms: [form(session, path, fields, { id: 'new_user' })] };
    }
    if (path === '/sign_up/verify_email' && current?.kind === 'confirm_email') return { ...base, screen: 'verify_email', heading: 'Check your email', body: [{ type: 'text', text: `Open the link sent to ${current.email} on this phone.` }], data: { email: current.email } };
    if (path === '/sign_up/enter_password' && current?.kind === 'create_password') {
      const fields = [input('password_form[password]', 'password'), input('password_form[password_confirmation]', 'password'), hidden('confirmation_token', session.confirmation ?? ''), hidden('platform_authenticator_available')];
      return { ...base, screen: 'enter_password', heading: 'Create a strong password', forms: [form(session, '/sign_up/create_password', fields)] };
    }
    if (path === '/authentication_methods_setup' && current?.kind === 'setup_mfa') {
      const fields = ['webauthn_platform', 'auth_app', 'phone', 'backup_code'].map((value) => input('two_factor_options_form[selection][]', 'checkbox', value));
      return { ...base, screen: 'methods_setup', heading: 'Add a second step', forms: [form(session, path, [...fields, hidden('platform_authenticator_available')], { method: 'patch' })] };
    }
    if (path === '/authenticator_setup' && current?.kind === 'setup_totp') {
      return { ...base, screen: 'totp_setup', heading: 'Add an authentication app', body: [{ type: 'text', text: 'Enter this key in your authentication app, then the code it shows.' }, { type: 'code', text: current.secret }], links: [{ text: 'Open in an authentication app', href: `otpauth://totp/Login.gov?secret=${current.secret}&issuer=Login.gov`, external: true }], forms: [form(session, path, [input('name'), input('code'), remember], { method: 'patch' })], data: { totp_secret: current.secret }, extra: `<code id="qr-code">${escape(current.secret)}</code>` };
    }
    if (path === '/backup_code_setup' && current?.kind === 'setup_backup_codes') {
      return {
        ...base,
        screen: 'backup_codes',
        heading: 'Save these backup codes',
        body: [{ type: 'code', items: current.codes }],
        forms: [form(session, '/backup_code_continue', [input('backup_code_accepted_form[backup_code_notice_accepted]', 'checkbox', '1')], { method: 'patch' })],
        data: { backup_codes: current.codes },
        extra: current.codes.map((code) => `<code>${escape(code)}</code>`).join(''),
      };
    }
    if (path === '/webauthn_setup' && current?.kind === 'setup_webauthn') {
      const challenge = [...Buffer.from(current.public_key.challenge, 'base64url')];
      const fields = [hidden('user_id', current.public_key.user.id), hidden('user_email', current.public_key.user.name), hidden('user_challenge', JSON.stringify(challenge)), hidden('exclude_credentials'), hidden('webauthn_id'), hidden('attestation_object'), hidden('client_data_json'), hidden('authenticator_data_value'), hidden('transports'), hidden('platform_authenticator', 'true'), remember];
      return { ...base, screen: 'webauthn_setup', heading: 'Set up face or touch unlock', submit: 'Add it', webauthn: { kind: 'create', rp_id: rpId, challenge: current.public_key.challenge, user: { id: current.public_key.user.id, name: current.public_key.user.name }, exclude: [], platform: true, algorithms: [-7, -35, -36, -37, -38, -39, -257], ...WEBAUTHN, user_verification: 'required', ...(passkeyUnlock ? { prf_salt: PRF_SALT } : {}), fields: { credential_id: 'webauthn_id', attestation_object: 'attestation_object', client_data_json: 'client_data_json', authenticator_data_flags: 'authenticator_data_value', transports: 'transports' } }, forms: [form(session, '/webauthn_setup', fields, { id: 'webauthn-form', method: 'patch' })], data: { user_challenge: challenge, user_id: current.public_key.user.id, exclude_credentials: [] } };
    }
    return null;
  }

  // Same for everyone, as on the server: with it, each passkey makes a secret of its own (WebAuthn's PRF extension).
  const PRF_SALT = createHash('sha256').update('login-mock-passkey-unlock').digest('base64url');
  const unlocks = (session) => passkeyUnlock && !!session.bearer && !idp.account(session.bearer).has_password && idp.account(session.bearer).passkeys.length > 0;

  // The passkey where a page would ask for a password, for an account that has none.
  function passkeyPage(session, { path, method, body, other, alert }) {
    session.unlockAsk = token(32);
    const fields = ['credential_id', 'authenticator_data', 'client_data_json', 'signature', 'prf_output'];
    return {
      path, alert: alert ?? null, errors: [], data: {}, extra: '', screen: 'other', heading: 'Use your passkey', submit: 'Use passkey',
      body: [{ type: 'text', text: body }],
      links: [other],
      webauthn: { kind: 'get', rp_id: rpId, challenge: session.unlockAsk, allow: idp.account(session.bearer).passkeys, ...WEBAUTHN, user_verification: 'required', prf_salt: PRF_SALT, fields: Object.fromEntries(fields.map((name) => [name, name])) },
      forms: [form(session, path, fields.map((name) => hidden(name)), { id: 'webauthn-form', method })],
    };
  }

  function passkeyAnswer(session, params, create) {
    const challenge = session.unlockAsk;
    session.unlockAsk = null;
    if (!challenge) return false;
    const answer = Object.fromEntries(['credential_id', 'authenticator_data', 'client_data_json', 'signature', 'prf_output'].map((name) => [name, params.get(name)]));
    return idp.openWithPasskey(session.bearer, { ...answer, challenge, origins: [`https://${relyingParty}`], create });
  }

  function idvPages(session, path, alert) {
    const idv = (session.idv ??= {});
    const pending = waiting.get(session.email)?.kind;
    const base = { path, alert: alert ?? null, errors: [], forms: [], data: { ...(session.email?.includes('@') ? { email: session.email } : {}), identity_verified: false, session_expires_in: 900, ...(pending ? { pending } : {}) }, extra: '', body: [], links: [] };
    const put = (fields, options = {}) => form(session, path, fields, { method: 'put', ...options });
    const text = (value) => ({ type: 'text', text: value });
    if (path === '/verify/welcome') {
      return { ...base, screen: 'idv_welcome', heading: 'Verify your identity', step: at(1, 'Getting started'), body: [text('You need your passport or the ID in your phone’s wallet, your Social Security number and a phone number.')], forms: [put([])] };
    }
    if (path === '/verify/agreement') {
      const agree = { ...input('doc_auth[idv_consent_given]', 'checkbox', '1'), label: 'I agree to share my information to verify my identity.' };
      return { ...base, screen: 'idv_agreement', heading: 'How this works', step: at(1, 'Getting started'), body: [text('Login.gov checks your ID and your information against records.')], links: [{ text: 'Privacy and security', href: 'https://www.login.gov/policy/', external: true }], forms: [put([hidden('doc_auth[idv_consent_given]', '0'), agree])] };
    }
    if (path === '/verify/how_to_verify') {
      const choice = (value, label, hint, checked) => ({ ...input('idv_how_to_verify_form[selection]', 'radio', value, checked), label, hint });
      return { ...base, screen: 'idv_how_to_verify', heading: 'Choose how to verify', step: at(2, 'Verify your ID'), forms: [put([choice('remote', 'On this phone', 'Passport chip or wallet ID', true), choice('ipp', 'In person', 'At a participating Post Office')])] };
    }
    if (path === '/verify/in_person/usps_locations') {
      const where = { name: 'usps_location', type: 'lookup', value: '', checked: false, label: 'Search for a Post Office', hint: ONE_LINE_HINT, autocomplete: 'street-address', lookup: { path: '/verify/in_person/location/search', param: 'address' }, required: true };
      return { ...base, screen: 'idv_in_person_location', heading: 'Find a participating Post Office', step: at(2, 'Verify your ID'), body: [text('You show your ID there within 30 days.')], forms: [form(session, '/verify/in_person/location', [where], { method: 'put' })] };
    }
    if (path === '/verify/in_person/state_id') {
      const field = (name, label, more = {}) => ({ ...input(`identity_doc[${name}]`), label, ...more });
      const piece = (name, label, pattern) => field(`dob][${name}`, label, { mask: name, input_mode: 'numeric', pattern, group: 'Date of birth' });
      const states = (name, label) => ({ name: `identity_doc[${name}]`, type: 'select', value: '', checked: false, label, options: [{ value: '', label: '- Select -' }, ...STATES.map(([value, option]) => ({ value, label: option }))] });
      const fields = [field('first_name', 'First name', { autocomplete: 'given-name' }), field('last_name', 'Last name', { autocomplete: 'family-name' }), piece('month', 'Month', '(1[0-2])|(0?[1-9])'), piece('day', 'Day', '(3[01])|([12][0-9])|(0?[1-9])'), piece('year', 'Year', '\\d{4}'), states('state_id_jurisdiction', 'Issuing state'), field('id_number', 'ID number'), field('address1', 'Address line 1', { autocomplete: 'street-address' }), field('city', 'City', { autocomplete: 'address-level2' }), states('identity_doc_address_state', 'State'), field('zipcode', 'ZIP Code', { mask: 'zip', autocomplete: 'postal-code' })];
      return { ...base, screen: 'idv_in_person_state_id', heading: 'Enter the information on your ID', step: at(2, 'Verify your ID'), body: [text('As it appears on your state-issued ID.')], forms: [put(fields)] };
    }
    if (path === '/verify/in_person/ready_to_verify' && waiting.get(session.email)?.kind === 'in_person') {
      const held = waiting.get(session.email);
      return {
        ...base,
        screen: 'idv_in_person_ready',
        heading: 'Take this to the Post Office',
        data: { ...base.data, in_person: { enrollment_code: held.code, barcode_format: 'code128', due_date: held.deadline, location: held.details } },
        body: [text(`Go by ${held.deadline}.`), { type: 'barcode', format: 'code128', value: held.code, text: held.code.replace(/(\d{4})(?=\d)/g, '$1-') }, { type: 'facts', facts: [{ label: 'Post Office', value: held.location }] }, { type: 'heading', text: 'Bring' }, { type: 'list', items: ['This barcode', 'Your state-issued ID, not expired'] }],
        links: [{ text: 'Your account', href: '/account' }],
      };
    }
    if (path === '/verify/by_mail/letter_enqueued' && waiting.get(session.email)?.kind === 'letter') {
      return { ...base, screen: 'idv_letter_sent', heading: 'Your letter is on its way', body: [text('It arrives in 5 to 10 days. Enter its code here when it does.')], links: [{ text: 'Enter the code', href: '/verify/by_mail/enter_code' }, { text: 'Your account', href: '/account' }] };
    }
    if (path === '/verify/by_mail/enter_code' && waiting.get(session.email)?.kind === 'letter') {
      return { ...base, screen: 'idv_enter_letter_code', heading: 'Enter the code from your letter', forms: [form(session, path, [{ ...input('gpo_verify_form[otp]'), label: 'Code from your letter', max_length: 10, autocomplete: 'off' }])], links: [{ text: 'Your account', href: '/account' }] };
    }
    if (path === '/verify/choose_id_type') {
      if (!idv.capture || !captures.has(idv.capture) || captures.get(idv.capture).result) {
        idv.capture = randomUUID();
        captures.set(idv.capture, { bearer: session.bearer, requested: now(), cancelled: false, result: null, inApp: true });
      }
      return { ...base, data: { ...base.data, in_person: { path: '/verify/in_person/usps_locations' } }, screen: 'idv_document', heading: 'Verify your ID', step: at(2, 'Verify your ID'), capture: { session: idv.capture, next: '/verify/link_sent' } };
    }
    if (path === '/verify/link_sent') {
      return { ...base, screen: 'idv_document_waiting', heading: 'Finish checking your ID', step: at(2, 'Verify your ID'), body: [text('When your ID has been checked, continue.')], forms: [put([])] };
    }
    if (path === '/verify/ssn') {
      const ssn = { ...input('doc_auth[ssn]', 'text'), label: 'Social Security number', hint: '000-00-0000', mask: 'ssn', max_length: 11, required: true, ...(alert ? { error: alert } : {}) };
      return { ...base, alert: null, errors: alert ? [alert] : [], screen: 'idv_ssn', heading: 'Enter your Social Security number', step: at(3, 'Verify your information'), forms: [put([ssn])] };
    }
    if (path === '/verify/verify_info') {
      const claims = captures.get(idv.capture)?.claims ?? idv.stateId;
      const facts = [
        { label: 'Name', value: claims ? `${claims.given_name} ${claims.family_name}` : 'From your wallet ID' },
        { label: 'Date of birth', value: claims?.birthdate ?? 'From your wallet ID' },
        { label: 'Social Security number', value: `***-**-${String(idv.ssn ?? '').slice(-4)}` },
      ];
      return { ...base, screen: 'idv_verify_info', heading: 'Check your information', step: at(3, 'Verify your information'), submit: 'Submit', body: [{ type: 'facts', facts }], links: [{ text: 'Change the number', href: '/verify/ssn' }], forms: [put([])] };
    }
    if (path === '/verify/phone') {
      const phone = { ...input('idv_phone_form[phone]', 'tel'), label: 'Phone number', hint: 'A number in your name', mask: 'phone', autocomplete: 'tel', required: true };
      const how = (value, label, checked) => ({ ...input('idv_phone_form[otp_delivery_preference]', 'radio', value, checked), label });
      return { ...base, screen: 'idv_phone', heading: 'Verify your phone number', step: at(4, 'Verify your phone number'), links: [{ text: 'Get a letter instead', href: '/verify/by_mail/request_letter' }], forms: [put([phone, how('sms', 'Text message', true), how('voice', 'Phone call')], { submits: [{ label: 'Send code', primary: true }] })] };
    }
    if (path === '/verify/phone_confirmation' && idv.code) {
      const resend = form(session, '/verify/phone/resend_code', [], { submits: [{ label: 'Send another code' }] });
      return { ...base, screen: 'idv_phone_confirmation', heading: 'Enter your code', step: at(4, 'Verify your phone number'), body: [text(`Sent to ${idv.phone}.`)], forms: [put([{ ...input('code'), label: 'One-time code', mask: 'code', autocomplete: 'one-time-code', max_length: 6 }]), resend] };
    }
    if (path === '/verify/by_mail/request_letter') {
      return { ...base, screen: 'idv_request_letter', heading: 'Get a letter', step: at(4, 'Verify your phone number'), body: [text('A letter with a code arrives in 5 to 10 days. You enter the code here.')], links: [{ text: 'Use a phone instead', href: '/verify/phone' }], forms: [put([], { submits: [{ label: 'Send a letter', primary: true }] })] };
    }
    // Someone with no password has none to enter again: the page is named for what it does.
    const last = session.bearer && !idp.account(session.bearer).has_password ? 'Secure your account' : 'Re-enter your password';
    if (path === '/verify/enter_password' && unlocks(session)) {
      return { ...passkeyPage(session, { path, method: 'put', alert, body: 'Login.gov will encrypt your information with your passkey. This means that your information is secure and only you will be able to access or change it.', other: { text: 'Create a password instead', href: '/manage/password' } }), screen: 'idv_enter_password', step: at(5, last) };
    }
    if (path === '/verify/enter_password') {
      return { ...base, screen: 'idv_enter_password', heading: 'Enter your password again', step: at(5, last), body: [text('It encrypts your verified information.')], forms: [put([{ ...input('user[password]', 'password'), label: 'Password', autocomplete: 'current-password' }])] };
    }
    if (path === '/verify/personal_key' && idv.key) {
      const kept = { ...input('acknowledgment', 'checkbox', '1'), label: 'I have saved my personal key.' };
      return { ...base, screen: 'idv_personal_key', heading: 'Save your personal key', step: at(5, last), body: [text('It is the only way to keep your verified information if you forget your password.'), { type: 'code', text: idv.key }], forms: [form(session, path, [kept])] };
    }
    return null;
  }

  // The digital path: a digital ID, a Social Security number matched, then a phone (or a letter to the address). The last
  // step encrypts what was verified, with a passkey or with a password made for it, as in the server drafts.
  const digitalDone = (capture) => ({ to: capture?.ssnMatched && capture.claims ? '/verify/enter_password' : '/verify/welcome' });

  function idvSubmit(session, path, params) {
    const idv = (session.idv ??= {});
    const capture = idv.capture ? captures.get(idv.capture) : null;
    if (path === '/verify/welcome') return { to: '/verify/agreement' };
    if (path === '/verify/agreement') return params.getAll('doc_auth[idv_consent_given]').pop() === '1' ? { to: '/verify/how_to_verify' } : { alert: 'Agree to continue.' };
    if (path === '/verify/how_to_verify') return { to: params.get('idv_how_to_verify_form[selection]') === 'ipp' ? '/verify/in_person/usps_locations' : '/verify/choose_id_type' };
    if (path === '/verify/link_sent') return captures.get(idv.capture)?.result?.success ? { to: '/verify/ssn' } : { alert: 'Finish checking your ID first.' };
    if (path === '/verify/in_person/location') {
      let chosen = null;
      try {
        chosen = JSON.parse(params.get('usps_location') ?? '');
      } catch {}
      if (!chosen || typeof chosen.name !== 'string' || !chosen.name) return { to: '/verify/in_person/usps_locations', flash: ONE_LINE_HINT };
      idv.location = chosen;
      return { to: '/verify/in_person/state_id' };
    }
    if (path === '/verify/in_person/state_id') {
      const sent = (name) => String(params.get(`identity_doc[${name}]`) ?? '').trim();
      const [month, day, year] = ['month', 'day', 'year'].map((name) => String(params.get(`identity_doc[dob][${name}]`) ?? '').trim());
      if (!sent('first_name') || !sent('last_name') || !/^\d{1,2}$/.test(month) || !/^\d{1,2}$/.test(day) || !/^\d{4}$/.test(year) || !sent('state_id_jurisdiction') || !sent('id_number') || !sent('address1') || !/^\d{5}$/.test(sent('zipcode'))) return { alert: 'Fill in every field.' };
      idv.stateId = { given_name: sent('first_name').toUpperCase(), family_name: sent('last_name').toUpperCase(), birthdate: `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}` };
      idv.inPerson = true;
      return { to: '/verify/ssn' };
    }
    if (path === '/verify/by_mail/enter_code') {
      const held = waiting.get(session.email);
      if (held?.kind !== 'letter') return { to: '/account' };
      if (String(params.get('gpo_verify_form[otp]') ?? '').trim().toUpperCase() !== held.code) return { alert: 'That code is not right.' };
      waiting.delete(session.email);
      idp.acceptChipEvidence(session.bearer, held.claims);
      return { to: '/account' };
    }
    if (path === '/verify/ssn') {
      const digits = String(params.get('doc_auth[ssn]') ?? '').replace(/\D/g, '');
      if (digits.length !== 9) return { alert: 'Enter a 9-digit Social Security number.' };
      idv.ssn = digits;
      return { to: '/verify/verify_info' };
    }
    if (path === '/verify/verify_info') return { to: '/verify/phone' };
    if (path === '/verify/phone' || path === '/verify/phone/resend_code') {
      const phone = path === '/verify/phone' ? String(params.get('idv_phone_form[phone]') ?? '').trim() : idv.phone;
      if (!phone || phone.replace(/\D/g, '').length < 10) return { back: '/verify/phone', alert: 'Enter a 10-digit phone number.' };
      idv.phone = phone;
      idv.code = String(100000 + (randomBytes(4).readUInt32BE() % 900000));
      idp.inbox.unshift({ kind: 'sms', to: phone, text: `Your identity verification code is ${idv.code}.`, code: idv.code, at: now() });
      return { to: '/verify/phone_confirmation' };
    }
    if (path === '/verify/phone_confirmation') {
      if (!idv.code || params.get('code') !== idv.code) return { alert: 'That code is not right.' };
      idv.phoneConfirmed = true;
      if (idv.digital) return digitalDone(capture);
      return { to: '/verify/enter_password' };
    }
    if (path === '/verify/by_mail/request_letter') {
      idv.letter = true;
      if (idv.digital) return digitalDone(capture);
      return { to: '/verify/enter_password' };
    }
    if (path === '/verify/enter_password' && unlocks(session)) {
      if (!capture?.ssnMatched || !capture.claims) return { to: '/verify/welcome' };
      if (!passkeyAnswer(session, params, true)) return { alert: 'We couldn’t protect your information with that passkey. Try again, or create a password instead.' };
      idv.key = Array.from({ length: 4 }, () => randomBytes(2).toString('hex').toUpperCase()).join('-');
      return { to: '/verify/personal_key' };
    }
    if (path === '/verify/enter_password') {
      if (!params.get('user[password]')) return { alert: 'Enter your password.' };
      if ((!capture?.result?.success && !idv.inPerson) || !idv.ssn) return { to: '/verify/welcome' };
      idv.key = Array.from({ length: 4 }, () => randomBytes(2).toString('hex').toUpperCase()).join('-');
      return { to: '/verify/personal_key' };
    }
    if (path === '/verify/personal_key' && idv.key) {
      if (params.get('acknowledgment') !== '1') return { alert: 'Save your personal key to continue.' };
      const claims = capture?.claims ?? idv.stateId ?? { given_name: 'ANA', family_name: 'LIMA', birthdate: '1991-02-17' };
      const digits = (n) => Array.from(randomBytes(n), (b) => b % 10).join('');
      session.idv = null;
      if (idv.inPerson) {
        waiting.set(session.email, { kind: 'in_person', code: digits(16), location: idv.location?.name, details: idv.location, deadline: new Date(now() + 30 * 86400000).toISOString().slice(0, 10), claims });
        return { to: '/verify/in_person/ready_to_verify' };
      }
      if (idv.letter) {
        const code = randomBytes(5).toString('hex').toUpperCase();
        waiting.set(session.email, { kind: 'letter', code, claims });
        idp.inbox.unshift({ kind: 'letter', to: session.email, text: `Your Login.gov letter code is ${code}.`, code, at: now() });
        return { to: '/verify/by_mail/letter_enqueued' };
      }
      idp.acceptChipEvidence(session.bearer, claims, ...(idv.digital ? ['digital_id'] : []));
      return { to: '/account' };
    }
    return null;
  }

  function accountPages(session, path, alert) {
    const account = idp.account(session.bearer);
    session.email = account.handle;
    const base = { path, alert: alert ?? null, errors: [], data: { ...(account.email ? { email: account.email } : {}), identity_verified: account.identity_verified, session_expires_in: 900 }, extra: '', body: [], links: [] };
    const signOut = { ...form(session, '/logout', [], { method: 'delete' }), submits: [{ label: 'Sign out' }], chrome: true };
    const held = waiting.get(account.handle);
    const text = (value) => ({ type: 'text', text: value });
    if (path === '/account') {
      const count = account.authenticators.length;
      const manage = [{ text: 'Sign-in methods', href: '/account/two_factor_authentication', note: `${count} sign-in ${count === 1 ? 'method' : 'methods'}` }, { text: 'Delete account', href: '/account/delete', note: 'This cannot be undone' }];
      // An account made with a digital ID has no email. An agency's website needs one, so the page offers to add it.
      if (!account.email) manage.unshift({ text: 'Add email address', href: '/add/email', note: 'Agencies’ websites ask for one' });
      const extra = `<p id="account-email">${escape(account.display)}</p>${account.identity_verified ? '<span class="verified-badge">Verified</span>' : ''}`;
      if (account.identity_verified) return { ...base, screen: 'account', heading: 'Identity verified', body: [text(account.display)], forms: [signOut], links: manage, extra };
      if (held) {
        const next = held.kind === 'letter' ? { text: 'Enter the code from your letter', href: '/verify/by_mail/enter_code' } : { text: 'Show the Post Office barcode', href: '/verify/in_person/ready_to_verify' };
        return { ...base, data: { ...base.data, pending: held.kind }, screen: 'account', heading: 'Almost verified', body: [text(account.display), text(held.kind === 'letter' ? 'A letter is on its way.' : `Go to the Post Office by ${held.deadline}.`)], forms: [signOut], links: [next, ...manage], extra };
      }
      return { ...base, screen: 'account', heading: 'You’re signed in', body: [text(account.display)], forms: [signOut], links: [{ text: 'Verify your identity', href: '/verify', note: 'With a passport or wallet ID' }, ...manage], extra };
    }
    if (path === '/add/email') {
      const email = { ...input('user[email]', 'email'), label: 'Email', autocomplete: 'email', required: true, ...(alert ? { error: alert } : {}) };
      const why = session.agency ? [text(`Before you continue to ${session.agency}, add an email address. We’ll send you a link to confirm it.`)] : [];
      const back = session.agency ? { text: `Back to ${session.agency}`, href: '/return_to_sp/cancel?step=add_email' } : { text: 'Cancel', href: '/account' };
      return { ...base, alert: null, errors: alert ? [alert] : [], screen: 'add_email', heading: 'Add a new email address', body: why, forms: [form(session, path, [email])], links: [back] };
    }
    if (path === '/add/email/verify_email') {
      if (!account.pending_email) return null;
      return { ...base, screen: 'add_email_sent', heading: 'Check your email', body: [text(`We sent an email to ${account.pending_email} with a link to confirm your email address.`)], forms: [form(session, '/add/email/resend', [], { submits: [{ label: 'Resend', primary: false }] })], links: [{ text: 'Use a different email address', href: '/add/email' }] };
    }
    if (path === '/account/delete') {
      const password = { ...input('user[password]', 'password'), label: 'Password', autocomplete: 'current-password', ...(alert ? { error: alert } : {}) };
      return { ...base, alert: null, errors: alert ? [alert] : [], screen: 'delete_account', heading: 'Delete your account', body: [text('This deletes your Login.gov account and your verified information. It cannot be undone.')], forms: [form(session, path, account.has_password ? [password] : [], { submits: [{ label: 'Delete account', primary: true }] })], links: [{ text: 'Keep my account', href: '/account' }] };
    }
    const keys = account.authenticators.filter((a) => a.method === 'webauthn');
    session.ids = new Map(keys.map((key, index) => [String(index + 1), key.id]));
    session.methods = new Map(account.authenticators.map((a, index) => [String(index + 1), a.id]));
    const authenticators = keys.map((key, index) => ({ id: String(index + 1), name: key.label, remove: `/api/internal/two_factor_authentication/webauthn/${index + 1}` }));
    const others = account.authenticators.filter((a) => a.method !== 'webauthn').map((a) => METHOD_TO_SELECTION[a.method]);
    const links = { auth_app: '/manage/auth_app/1', backup_code: '/backup_code_regenerate', sms: '/manage/phone/1' };
    const extra = authenticators.map((a) => `<lg-manageable-authenticator api-url="${a.remove}" configuration-name="${escape(a.name)}" unique-id="${a.id}"></lg-manageable-authenticator>`).join('') + others.map((o) => `<a href="${links[o]}">Manage</a>`).join('');
    const managed = /^\/manage\/method\/(\d+)$/.exec(path);
    if (managed) {
      const method = account.authenticators[Number(managed[1]) - 1];
      if (!method) return null;
      return { ...base, screen: 'other', heading: method.label, forms: [form(session, path, [], { method: 'delete', submits: [{ label: 'Delete this method', primary: false }] })], links: [{ text: 'Cancel', href: '/account/two_factor_authentication' }] };
    }
    return {
      ...base,
      screen: 'methods',
      heading: 'Sign-in methods',
      body: [{ type: 'facts', facts: account.authenticators.map((a) => ({ label: a.phishing_resistant ? 'Passkey' : 'Second step', value: a.label })) }],
      forms: [signOut],
      links: [...account.authenticators.map((a, index) => ({ text: 'Manage', label: `Manage: ${a.label}`, href: `/manage/method/${index + 1}` })), ...(keys.length ? [] : [{ text: 'Add face or touch unlock', href: '/webauthn_setup?platform=true' }]), { text: 'Your account', href: '/account' }],
      data: { ...base.data, authenticators, methods: others.map((o) => links[o]) },
      extra,
    };
  }

  function rulesOfUse(session, alert) {
    const agree = { ...input('rules_of_use_form[terms_accepted]', 'checkbox', '1'), label: 'I read and accept the Login.gov Rules of Use' };
    return { path: '/rules_of_use', screen: 'other', alert: alert ?? null, errors: [], data: {}, extra: '', heading: 'Rules of Use', body: [{ type: 'text', text: 'Accept these before you go on.' }], links: [{ text: 'Rules of Use', href: 'https://www.login.gov/policy/rules-of-use/', external: true }], forms: [form(session, '/rules_of_use', [hidden('rules_of_use_form[terms_accepted]', '0'), agree])] };
  }

  function documents(path) {
    const text = (value) => ({ type: 'text', text: value });
    const heading = (value) => ({ type: 'heading', text: value });
    const pagesOf = {
      '/app/documents/rules-of-use': { heading: 'Rules of use', body: [text('Mock text. The real rules of use would be returned here as headings and paragraphs.'), heading('Your account'), text('Use your own account and keep your sign-in methods to yourself.'), heading('Your information'), text('Give true information about yourself.')] },
      '/app/documents/privacy': { heading: 'Privacy and security', body: [text('Mock text. The real privacy statement would be returned here.'), heading('What is collected'), text('What you enter and what your ID holds, to verify your identity.')] },
    };
    const found = pagesOf[path];
    return found ? { path, screen: 'document', alert: null, errors: [], forms: [], data: {}, extra: '', links: [{ text: 'Back', href: '/' }], ...found } : null;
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

  // A digital ID checked with no website behind it: make the person's account (no email, no
  // password, and always a new one), and this phone's session holds it. With `ial2` the server then asks for a Social Security number. A
  // passport chip read shows only that the passport is genuine, so it asks for a face compared with the chip's photo
  // first (NIST SP 800-63A-4, the biometric pathway). A wallet ID's own unlock is the digital evidence pathway: no face.
  function coldResult(capture, evidence) {
    const made = idp.digitalIdAccount(capture.claims, evidence);
    capture.bearer = made.token;
    capture.holder.bearer = made.token;
    capture.holder.flow = null;
    capture.evidence = evidence;
    const verified = idp.account(made.token).identity_verified;
    const next = evidence === 'passport_chip' && !capture.faceMatched ? 'selfie' : 'ssn';
    return { verified: true, account: 'new', ...(ial2 && !verified ? { next } : {}) };
  }

  const safeEqual = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

  // The face compared with the chip's photo, as the server's comparison would answer it. Returns the refusal's code,
  // 'rate_limited', or null for a match, which uses the chip's photo up. Shared by the hand-off's selfie endpoint and
  // the digital evidence steps' one.
  async function faceVerdict(capture, body) {
    capture.faces = (capture.faces ?? 0) + 1;
    if (faceCheck) {
      const live = capture.live;
      capture.live = null;
      const sent = body.selfie?.liveness;
      if (capture.faces > 3) return 'rate_limited';
      if (!live || sent?.provider !== faceCheck.kind || (sent.session_id !== undefined && sent.session_id !== live) || body.selfie?.image !== undefined) return 'selfie_malformed';
      const verdict = await faceCheck.judge(live, capture.chipPortrait, typeof sent.acted === 'string' ? sent.acted : undefined);
      if (verdict.outcome !== 'match') return REFUSALS[verdict.outcome] ?? 'selfie_unavailable';
      capture.portrait = false;
      capture.chipPortrait = null;
      capture.result = { ...capture.result, selfie: faceCheck.kind, prompts: faceCheck.kind };
      return null;
    }
    const image = Buffer.from(String(body.selfie?.image ?? ''), 'base64');
    if (!image.length || image.length > 4 * 1024 * 1024) return 'selfie_malformed';
    const said = /^acted-face:(\w+)$/.exec(image.toString('latin1'))?.[1];
    const outcome = said ?? selfieOutcome;
    if (outcome === 'exhausted' || capture.faces > 3) return 'rate_limited';
    if (outcome === 'unavailable') return 'selfie_unavailable';
    if (outcome === 'poor_quality') return 'selfie_quality';
    if (outcome !== 'match') return outcome === 'not_live' ? 'selfie_not_live' : 'selfie_no_match';
    if (!livenessJudged) return 'selfie_liveness_unavailable';
    capture.portrait = false;
    capture.result = { ...capture.result, selfie: said ? 'acted' : 'mock', prompts: body.selfie?.liveness?.provider ?? 'none' };
    return null;
  }

  return async function handle(request, response, url) {
    const path = url.pathname.replace(/(.)\/$/, '$1');
    const known =
      path === '/' ||
      /^\/(login\/two_factor|sign_up|account|add\/email|return_to_sp\/cancel$|login\/password$|manage\/password$|rules_of_use|logout|otp\/send|authentication_methods_setup|authenticator_setup|backup_code_|webauthn_setup|sign_in_security_check_failed|verify(\/|$)|phone_setup|manage\/method|app\/documents)/.test(path) ||
      /^\/api\/(internal|verify\/passport_chip|verify\/digital_id|app\/)/.test(path) ||
      (!!verifier && verifier.owns(path)) ||
      (!!forms && (forms.owns(path) || (path === CERTS && allowed.has(request.headers.origin))));
    if (!known && !(fixtures && (path === '/mock/session' || path === '/mock/agency' || path === '/mock/push'))) return false;

    const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
    const origin = request.headers.origin;
    if (origin && allowed.has(origin)) {
      headers['Access-Control-Allow-Origin'] = origin;
      headers['Access-Control-Allow-Credentials'] = 'true';
      headers['Access-Control-Allow-Headers'] = 'Content-Type, Accept, X-CSRF-Token, X-Login-App, X-Login-App-Version, X-Login-App-Attestation, X-Login-Managed-Device';
      headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, DELETE, OPTIONS';
      headers['Access-Control-Expose-Headers'] = `${RESULT}, X-CSRF-Token`;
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
    acting = request.headers['x-login-app'] === '1' ? session.id : null;
    rpId = String(request.headers.host ?? 'localhost').split(':')[0];
    const wantsJson = request.headers['x-login-app'] === '1';
    const attested = request.method === 'GET' || /^\/api\/verify\/(passport_chip|digital_id)/.test(url.pathname) || /^\/api\/verifier_agent\/verifications\/[^/]+\/evidence$/.test(url.pathname) ? { result: 'unverified' } : attestation.verify(request.headers[HEADER], { method: request.method, path: url.pathname, body: raw });
    if (attested.result !== 'unverified') headers[RESULT] = attested.result;

    const redirect = (to) => {
      response.writeHead(302, { ...headers, Location: to });
      response.end();
      return true;
    };
    if (fixtures && url.pathname === '/mock/push' && method === 'GET') {
      response.writeHead(200, { ...headers, 'Content-Type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify({ notice: 'Mock only. What the server would hand to Apple and Google. Nothing is sent.', devices: push.devices().map(({ platform, kinds, previews, environment }) => ({ platform, kinds, previews, environment })), outbox: push.outbox }));
      return true;
    }
    if (fixtures && url.pathname === '/mock/session' && method === 'GET') {
      const to = url.searchParams.get('to') ?? '/account';
      // `as=casey` signs in the unverified sample account instead, so two browsers can play two phones.
      const who = url.searchParams.get('as') === 'casey' ? SEED.casey : SEED.jordan;
      for (const code of who.backupCodes) {
        start(session, 'sign_in');
        submit(session, 'email_password', { email: who.email, password: who.password });
        submit(session, 'switch_mfa', { method: 'backup_code' });
        try {
          land(session, submit(session, 'mfa_backup_code', { code }));
          break;
        } catch {}
      }
      return redirect(to.startsWith('/') && !to.startsWith('//') ? to : '/account');
    }
    // An agency's website asks for an email at every sign-in, so an account without one adds it first.
    if (fixtures && url.pathname === '/mock/agency' && method === 'GET') {
      if (!session.bearer) return redirect('/');
      if (idp.account(session.bearer).email) return redirect(idp.account(session.bearer).sealed && !idp.opened(session.bearer) ? '/login/password' : '/account');
      session.agency = 'Bureau of Lakes and Ferries';
      return redirect('/add/email');
    }
    const sendJson = (status, value) => {
      response.writeHead(status, { ...headers, 'Content-Type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify(value));
      return true;
    };
    const render = (page, status = 200) => {
      if (wantsJson) {
        const { extra: _extra, ...rest } = page;
        const described = describe(rest);
        const leave = { id: 'sign_out', action: '/logout', method: 'delete', legend: null, fields: [hidden('authenticity_token', session.csrf)], submits: [{ label: 'Sign out', primary: false }] };
        return sendJson(status, { v: 2, csrf_token: session.csrf, ...described, forms: session.bearer ? [...described.forms, leave] : described.forms });
      }
      response.writeHead(status, { ...headers, 'Content-Type': 'text/html; charset=utf-8' });
      response.end(html(session, page));
      return true;
    };
    const other = (heading) => render({ path, screen: 'other', heading, alert: null, errors: [], forms: [], data: {} });

    if (method !== 'GET' && !/^\/api\/(verify\/(passport_chip|digital_id)|app\/)/.test(path) && path !== '/verify/digital_evidence/selfie') {
      const sent = params.get('authenticity_token') ?? request.headers['x-csrf-token'] ?? '';
      if (!safeEqual(String(sent), session.csrf)) {
        if (forms?.owns(path)) return sendJson(422, { error: 'csrf' });
        if (path.startsWith('/api/')) return sendJson(403, { error: 'Invalid authenticity token' });
        return redirect('/');
      }
    }

    try {
      // identity-idp #14224's digital evidence steps, the face check only: after a passport chip read opened cold, a
      // selfie compared with the chip's photo. The answer names the next step, as the other steps there do.
      if (path === '/verify/digital_evidence/selfie' && (method === 'GET' || method === 'POST')) {
        const uuid = String(method === 'GET' ? (url.searchParams.get('document_capture_session_uuid') ?? '') : (body.document_capture_session_uuid ?? ''));
        const capture = captures.get(uuid);
        if (!cold || !ial2) return sendJson(503, { error: 'unavailable' });
        if (!session.bearer) return sendJson(401, { error: 'unauthenticated' });
        if (!capture?.cold || capture.holder !== session || capture.requested + CAPTURE_VALID_MS < now()) return sendJson(404, { error: 'not_found' });
        if (capture.evidence !== 'passport_chip') return sendJson(409, { error: 'selfie_not_needed' });
        if (capture.faceMatched) return sendJson(200, { step: 'ssn', evidence: 'passport_chip' });
        if (!capture.portrait) return sendJson(409, { error: 'chip_read_missing' });
        if (method === 'GET') {
          const nonce = token(32);
          session.evidenceFace = { nonce, uuid, expires: now() + NONCE_SECONDS * 1000 };
          if (faceCheck) {
            const begun = await faceCheck.begin();
            if (!begun.ok) return sendJson(422, { step: 'selfie', error: 'selfie_unavailable' });
            capture.live = begun.capture.session_id;
            return sendJson(200, { step: 'selfie', nonce, expires_in: 180, capture: begun.capture });
          }
          return sendJson(200, { step: 'selfie', nonce, expires_in: NONCE_SECONDS, ...(selfieVendor ? { capture: { kind: selfieVendor, session_id: token(8) } } : {}) });
        }
        const issued = session.evidenceFace;
        session.evidenceFace = null;
        const refuse = (error) => sendJson(422, { step: 'selfie', error });
        const attestedHere = !attestation.configured || attestation.verify(request.headers[HEADER], { method: request.method, path: url.pathname, body: raw }, { challenge: issued?.nonce ?? '' }).result === 'verified';
        if (!attestedHere) return refuse('attestation');
        if (!issued || issued.uuid !== uuid || issued.expires < now() || !safeEqual(String(body.nonce ?? ''), issued.nonce)) return refuse('nonce');
        const failed = await faceVerdict(capture, body);
        if (failed === 'rate_limited') return sendJson(429, { error: 'rate_limited' });
        if (failed) return refuse(failed);
        capture.faceMatched = true;
        return sendJson(200, { step: 'ssn', evidence: 'passport_chip', path: '/verify/ssn' });
      }
      if (verifier?.owns(path)) {
        if (method === 'GET') headers['X-CSRF-Token'] = session.csrf;
        // The evidence is signed over its own nonce, as the passport chip's is.
        const attestedHere = { configured: attestation.configured, check: (challenge) => attestation.verify(request.headers[HEADER], { method: request.method, path: url.pathname, body: raw }, { challenge }).result === 'verified' };
        const out = verifier.handle({ method, path, bearer: session.bearer, body, query: url.searchParams, attested: attestedHere, device: request.headers['x-login-managed-device'] ?? null });
        return sendJson(out.status, out.json);
      }
      if (forms && path === CERTS) return sendJson(200, { keys: [...idp.jwks().keys, forms.jwk()] });
      if (forms?.owns(path)) {
        // As on the server: every answer for someone signed in carries the token, and a published form's doesn't.
        if (session.bearer && !/^\/api\/forms\/[^/]+$/.test(path)) headers['X-CSRF-Token'] = session.csrf;
        const out = await forms.handle({ method, path, bearer: session.bearer, body });
        return sendJson(out.status, out.json);
      }
      if (path.startsWith('/api/')) {
        if (method === 'GET' && path === '/api/internal/sessions') {
          return sendJson(200, session.bearer ? { live: true, timeout: new Date(now() + 15 * 60_000).toISOString() } : { live: false, timeout: null });
        }
        if (method === 'GET' && path === '/api/internal/app_attestation/challenge') {
          return attestation.configured ? sendJson(200, attestation.challenge({ platform: url.searchParams.get('platform'), keyId: url.searchParams.get('key_id') })) : sendJson(404, { error: 'Not found' });
        }
        if (path === '/api/internal/app/push_device' && (method === 'PUT' || method === 'DELETE')) {
          if (!session.bearer) return sendJson(401, { error: 'Unauthorized' });
          const owner = idp.accountId(session.bearer);
          if (method === 'DELETE') {
            push.remove(owner, String(body.token ?? ''));
            return sendJson(200, { registered: false });
          }
          const made = push.register(owner, session.id, body);
          return made ? sendJson(200, made) : sendJson(422, { error: 'invalid_device' });
        }
        if (path === '/api/internal/app/notices' && method === 'GET') {
          if (!session.bearer) return sendJson(401, { error: 'Unauthorized' });
          return sendJson(200, push.list(idp.accountId(session.bearer)));
        }
        if (path === '/api/internal/app/notices/seen' && method === 'POST') {
          if (!session.bearer) return sendJson(401, { error: 'Unauthorized' });
          return sendJson(200, push.seen(idp.accountId(session.bearer)));
        }
        const key = /^\/api\/internal\/two_factor_authentication\/webauthn\/(\d+)$/.exec(path);
        if (key && method === 'DELETE') {
          const id = session.ids.get(key[1]);
          if (!session.bearer || !id) return sendJson(401, { error: 'Unauthorized' });
          idp.removeAuthenticator(session.bearer, id);
          return sendJson(200, { success: true });
        }
        if (path.startsWith('/api/app/')) {
          if (!cold) return sendJson(404, { error: 'not_found' });
          const gate = { available: appGate.available !== false };
          if (!gate.available) return sendJson(503, { error: 'unavailable' });
          if (appGate.minimumVersion && olderThan(String(request.headers['x-login-app-version'] ?? ''), appGate.minimumVersion)) return sendJson(426, { error: 'upgrade_required', minimum_version: appGate.minimumVersion, ...(appGate.storeUrl ? { store_url: appGate.storeUrl } : {}) });
          // The app opens cold, with no website behind it. Every post must come from the real app on a real phone.
          if (method === 'POST' && attestation.configured && attested.result !== 'verified') return sendJson(403, { error: 'attestation' });
          if (path === '/api/app/digital_id_sessions' && method === 'POST') {
            // The website asks with a checkbox before it looks at an ID. The app asks the same and says so here.
            if (body.consent_given !== true) return sendJson(422, { error: 'consent_required' });
            const uuid = randomUUID();
            captures.set(uuid, { bearer: null, cold: true, requested: now(), cancelled: false, result: null });
            return sendJson(201, { document_capture_session_uuid: uuid, expires_in: CAPTURE_VALID_MS / 1000 });
          }
          if (path === '/api/app/passkey_sign_in' && method === 'GET') {
            const nonce = token(32);
            session.passkeyAsk = { nonce, challenge: token(32), expires: now() + NONCE_SECONDS * 1000 };
            return sendJson(200, { nonce, expires_in: NONCE_SECONDS, public_key: { challenge: session.passkeyAsk.challenge, rp_id: relyingParty, allow_credentials: [], user_verification: 'required', timeout: 120_000, ...(passkeyUnlock ? { prf_salt: PRF_SALT } : {}) } });
          }
          if (path === '/api/app/passkey_sign_in' && method === 'POST') {
            const asked = session.passkeyAsk;
            session.passkeyAsk = null;
            if (!asked || asked.expires < now() || !safeEqual(String(body.nonce ?? ''), asked.nonce)) return sendJson(422, { signed_in: false, error: 'nonce' });
            try {
              session.bearer = idp.passkeySignIn({ ...body, challenge: asked.challenge, origins: [`https://${relyingParty}`] });
            } catch (error) {
              if (!(error instanceof ApiError)) throw error;
              return sendJson(401, { signed_in: false, error: error.code });
            }
            session.flow = null;
            return sendJson(200, { signed_in: true, next: '/account' });
          }
          if (path === '/api/app/digital_id_sessions/ssn' && method === 'POST') {
            const uuid = String(body.document_capture_session_uuid ?? '');
            const capture = captures.get(uuid);
            if (!capture?.cold || capture.requested + CAPTURE_VALID_MS < now()) return sendJson(404, { error: 'not_found' });
            if (capture.holder !== session || !capture.result?.success || !capture.bearer) return sendJson(409, { error: 'claimed' });
            if (!ial2) return sendJson(404, { error: 'not_found' });
            if (capture.evidence === 'passport_chip' && !capture.faceMatched) return sendJson(409, { error: 'selfie_required', step: 'selfie', path: '/verify/digital_evidence/selfie' });
            capture.ssnTries = (capture.ssnTries ?? 0) + 1;
            if (capture.ssnTries > 5) return sendJson(429, { error: 'rate_limited' });
            // The number is checked and dropped. Nothing here keeps it, logs it or returns it.
            const digits = String(body.ssn ?? '').replace(/\D/g, '');
            const [area, group, serial] = [digits.slice(0, 3), digits.slice(3, 5), digits.slice(5)];
            if (digits.length !== 9 || area === '000' || area === '666' || area[0] === '9' || group === '00' || serial === '0000') return sendJson(422, { result: 'failed', error: 'ssn_invalid' });
            // Mock of the Social Security Administration's match on number, name and date of birth: invented numbers ending 9999 do not match.
            if (serial === '9999') return sendJson(422, { result: 'failed', error: 'ssn_no_match' });
            session.bearer = capture.bearer;
            session.email = idp.account(capture.bearer).handle;
            session.idv = { capture: uuid, digital: true, ssn: `*****${serial}` };
            capture.ssnMatched = true;
            const keys = idp.account(capture.bearer).authenticators.filter((a) => a.method === 'webauthn');
            return sendJson(200, { result: 'needs_phone', next: keys.length ? afterPasskey(session) : '/webauthn_setup?platform=true' });
          }
          return sendJson(404, { error: 'Not found' });
        }
        const native = /^\/api\/verify\/(passport_chip|digital_id|passport_chip\/selfie|passport_chip\/passkey)$/.exec(path)?.[1];
        const portraitWanted = (capture) => portrait || selfie || (capture?.cold && ial2);
        if (native && (method === 'GET' || method === 'POST')) {
          const uuid = String(method === 'GET' ? (url.searchParams.get(CAPTURE_PARAM) ?? '') : (body.document_capture_session_uuid ?? ''));
          const capture = captures.get(uuid);
          if (!capture || capture.requested + CAPTURE_VALID_MS < now()) return sendJson(404, { error: 'not_found' });
          if (capture.cancelled) return sendJson(410, { error: 'cancelled' });
          if (native === 'digital_id' && !digitalId) return sendJson(404, { error: 'not_found' });
          if (native === 'passport_chip/selfie' && !selfie) return sendJson(404, { error: 'not_found' });
          if (native === 'passport_chip/passkey' && !passkey) return sendJson(404, { error: 'not_found' });
          const refuse = (error) => sendJson(422, { verified: false, error });
          const gate = { available: appGate.available !== false, ...(appGate.minimumVersion ? { minimum_version: appGate.minimumVersion } : {}) };
          if (!gate.available) return sendJson(503, { error: 'unavailable' });
          if (gate.minimum_version && olderThan(String(request.headers['x-login-app-version'] ?? ''), gate.minimum_version)) return sendJson(426, { error: 'upgrade_required', minimum_version: gate.minimum_version, ...(appGate.storeUrl ? { store_url: appGate.storeUrl } : {}) });
          if (capture.holder && capture.holder !== session) return sendJson(409, { error: 'claimed' });
          capture.holder = session;
          if (method === 'GET') {
            const nonce = token(32);
            session.chip = { nonce, uuid, kind: native, expires: now() + NONCE_SECONDS * 1000 };
            const account = capture.bearer ? idp.account(capture.bearer) : null;
            if (native === 'passport_chip') return sendJson(200, { nonce, expires_in: NONCE_SECONDS, app: gate, ...(account?.email ? { account: masked(account.email) } : {}), ...(portraitWanted(capture) ? { portrait: true } : {}) });
            if (native === 'digital_id') {
              return sendJson(200, { nonce, expires_in: NONCE_SECONDS, digital_id: { apple_identity_document: true, openid4vp_dc_api: { request: JSON.stringify({ requests: [{ protocol: 'openid4vp-v1-unsigned', data: { response_type: 'vp_token', response_mode: 'dc_api.jwt', nonce, mock: true } }] }) } } });
            }
            if (!account && native === 'passport_chip/passkey') return sendJson(404, { error: 'not_found' });
            if (native === 'passport_chip/selfie' && capture.portrait && faceCheck) {
              const begun = await faceCheck.begin();
              if (!begun.ok) return refuse('selfie_unavailable');
              capture.live = begun.capture.session_id;
              return sendJson(200, { nonce, expires_in: 180, capture: begun.capture });
            }
            if (native === 'passport_chip/selfie') return capture.portrait ? sendJson(200, { nonce, expires_in: NONCE_SECONDS, ...(selfieVendor ? { capture: { kind: selfieVendor, session_id: token(8) } } : {}) }) : refuse('chip_read_missing');
            session.chip.challenge = token(32);
            const hint = account.email ? masked(account.email) : account.display.slice(0, 64) || 'Your account';
            return sendJson(200, {
              nonce,
              expires_in: NONCE_SECONDS,
              public_key: {
                challenge: session.chip.challenge,
                rp: { id: relyingParty, name: 'Login.gov' },
                user: { id: createHash('sha256').update(String(account.handle)).digest('base64url').slice(0, 22), name: hint, display_name: hint },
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
            const device = String(body.device_name ?? '').slice(0, 80);
            if (capture.cold) {
              // Opened cold there is no browser to confirm the passkey, so it is added to the account now.
              let key = null;
              if (client.origin === 'harness') key = { id: String(body.credential_id ?? ''), acted: true, name: device || 'Passkey' };
              else {
                try {
                  key = { ...readRegistration({ attestation_object: body.attestation_object, client_data_json: body.client_data_json, challenge: issued.challenge, origins: [...allowed, `https://${relyingParty}`] }), name: device || 'Passkey', verifiedSignature: true };
                } catch (error) {
                  if (!(error instanceof WebauthnError)) throw error;
                  return refuse('passkey');
                }
              }
              try {
                idp.addAppPasskey(capture.bearer, key);
              } catch (error) {
                if (!(error instanceof ApiError)) throw error;
                return refuse('passkey');
              }
              return sendJson(200, { verified: true });
            }
            capture.pendingPasskey = { acted: client.origin === 'harness', device };
            return sendJson(200, { verified: true, pending: 'browser_confirmation' });
          }
          if (native === 'passport_chip/selfie') {
            if (!attestedHere) return refuse('attestation');
            if (!fresh) return refuse('nonce');
            if (!capture.portrait) return refuse('chip_read_missing');
            const failed = await faceVerdict(capture, body);
            if (failed === 'rate_limited') return sendJson(429, { error: 'rate_limited' });
            if (failed) return refuse(failed);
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
            capture.claims = { given_name: 'ANA', family_name: 'LIMA', birthdate: '1991-02-17', address: '12 Sample St, Springfield, IL 62701' };
            if (capture.cold) return sendJson(200, coldResult(capture, 'digital_id'));
            if (!capture.inApp) idp.acceptChipEvidence(capture.bearer, capture.claims);
            return sendJson(200, { verified: true });
          }
          if (capture.result || !fresh) return refuse('nonce');
          if (!attestedHere) return refuse('attestation');
          const checked = checkChipRead(body, issued.nonce, { portrait: portraitWanted(capture), withoutCopyCheck, now: now() });
          if (checked.error) return refuse(checked.error);
          const { claims } = checked;
          if (refuseChip) return refuse(refuseChip);
          capture.result = { success: true, passive_authentication: 'not_checked' };
          capture.portrait = selfie || (capture.cold && ial2);
          const dg2 = checked.dg2;
          capture.chipPortrait = capture.portrait && faceCheck && dg2 ? (portraitIn(dg2) ?? faceCheck.placeholder?.(dg2) ?? null) : null;
          capture.claims = claims;
          if (capture.cold) return sendJson(200, coldResult(capture, 'passport_chip'));
          if (!capture.inApp) idp.acceptChipEvidence(capture.bearer, claims);
          return sendJson(200, { verified: true, ...(portrait || selfie ? { next: 'selfie' } : {}) });
        }
        return sendJson(404, { error: 'Not found' });
      }

      if (path === '/logout' && method === 'DELETE') {
        if (session.bearer) idp.signOut(session.bearer);
        push.dropSession(session.id);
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
        const link = `${app}${app.includes('?') ? '&' : '?'}${CAPTURE_PARAM}=${uuid}`;
        const extra = `<div id="waiting"><p>Use the Login app to read your passport’s chip. Open this link on your phone, or scan it:</p><p><a class="button" id="app-link" href="${escape(link)}">Open the Login app</a></p><p><code>${escape(link)}</code></p><p class="note">The link works for 15 minutes. This page carries on by itself when the app has read your passport.</p><p class="note" id="status" role="status">Waiting for the app…</p></div><div id="done" class="done" hidden><p><strong>The app sent its result.</strong> On the real website the next step would be a photo of your face, to check the passport is yours. This mock stops here.</p></div><script>(function poll(){fetch('/verify/link_sent/poll',{credentials:'same-origin'}).then(function(r){if(r.status===200){document.getElementById('waiting').hidden=true;document.getElementById('done').hidden=false;document.querySelector('h1').textContent='Identity proved';}else if(r.status===202){setTimeout(poll,1500);}else{document.getElementById('status').textContent='This request has ended. Start again.';}}).catch(function(){setTimeout(poll,3000);});})();</script>`;
        return render({ path, screen: 'other', heading: 'Prove who you are with your passport', alert: null, errors: [], forms: [], data: { document_capture_session_uuid: uuid, link }, extra });
      }

      if (path === '/verify' || (path.startsWith('/verify/') && !/^\/verify\/(passport_chip|digital_id|hybrid_handoff|link_sent\/)/.test(path))) {
        if (!session.bearer) return redirect('/');
        session.email = idp.account(session.bearer).handle;
        if (path === '/verify') return redirect('/verify/welcome');
        if (path === '/verify/enter_password' && session.idv?.digital && !idp.account(session.bearer).has_password && !unlocks(session)) return redirect('/manage/password');
        if (method === 'GET') {
          const flash = session.flash;
          session.flash = null;
          const page = idvPages(session, path, flash ?? undefined);
          return page ? render(page) : redirect('/verify/welcome');
        }
        if (path === '/verify/in_person/location/search' && method === 'POST') {
          const asked = String(body.address ?? '').trim();
          const address = ONE_LINE.exec(asked);
          if (!address) return sendJson(200, { results: [], message: ONE_LINE_HINT });
          if (address[4].startsWith('9')) return sendJson(200, { results: [], message: `Sorry, there are no participating Post Offices within 50 miles of ${asked}` });
          return sendJson(200, { results: LOCATIONS });
        }
        const moved = idvSubmit(session, path, params);
        if (!moved) return redirect('/verify/welcome');
        if (moved.flash) session.flash = moved.flash;
        if (moved.to) return redirect(moved.to);
        const page = idvPages(session, moved.back ?? path, moved.alert);
        return page ? render(page) : redirect('/verify/welcome');
      }

      if (path.startsWith('/app/documents/') && method === 'GET') {
        const page = documents(path);
        return page ? render({ ...page, links: [{ text: 'Back', href: url.searchParams.get('from') ?? (session.bearer ? '/account' : '/') }] }) : redirect('/');
      }

      if (path.startsWith('/manage/method/') && method === 'DELETE') {
        if (!session.bearer) return redirect('/');
        const id = session.methods?.get(path.slice('/manage/method/'.length));
        try {
          if (!id) throw new ApiError(404, 'authenticator_not_found', 'That sign-in method was not found.');
          idp.removeAuthenticator(session.bearer, id);
        } catch (error) {
          if (!(error instanceof ApiError)) throw error;
          return render(accountPages(session, '/account/two_factor_authentication', error.message));
        }
        return redirect('/account');
      }

      if (path.startsWith('/manage/method/') && method === 'GET') {
        if (!session.bearer) return redirect('/');
        const page = accountPages(session, path);
        return page ? render(page) : redirect('/account/two_factor_authentication');
      }

      if (path === '/account/delete' && method === 'POST') {
        if (!session.bearer) return redirect('/');
        try {
          const owner = idp.accountId(session.bearer);
          idp.deleteAccount(session.bearer, { password: params.get('user[password]') });
          push.dropAccount(owner);
        } catch (error) {
          if (!(error instanceof ApiError)) throw error;
          return render(accountPages(session, path, error.message));
        }
        session.bearer = null;
        session.flow = null;
        return redirect('/');
      }

      if (path === '/add/email/confirm' && method === 'GET') {
        const added = idp.confirmAddedEmail(String(url.searchParams.get('confirmation_token') ?? ''));
        if (added && waiting.has(added.before)) {
          waiting.set(added.after, waiting.get(added.before));
          waiting.delete(added.before);
        }
        return redirect(session.bearer ? (added ? afterEmail(session) : '/account') : '/');
      }
      if (path === '/add/email' || path === '/add/email/verify_email' || path === '/add/email/resend') {
        if (!session.bearer) return redirect('/');
        if (method === 'POST') {
          try {
            idp.addEmail(session.bearer, { email: path === '/add/email' ? params.get('user[email]') : idp.account(session.bearer).pending_email });
          } catch (error) {
            if (!(error instanceof ApiError)) throw error;
            return render(accountPages(session, '/add/email', error.message));
          }
          return redirect('/add/email/verify_email');
        }
        const page = accountPages(session, path);
        // Confirmed in another browser: asked for again, this page goes on.
        return page ? render(page) : redirect(idp.account(session.bearer).email ? afterEmail(session) : '/add/email');
      }

      // What was verified is encrypted, and the sign-in did not open it: an agency that asks for it sends the person here.
      if (path === '/login/password') {
        if (!session.bearer) return redirect('/');
        if (!unlocks(session) || !idp.account(session.bearer).sealed) return redirect('/account');
        if (method === 'POST' && passkeyAnswer(session, params, false)) return redirect('/account');
        return render(passkeyPage(session, { path, method: 'post', body: 'Your information is encrypted with your passkey. Use your passkey to continue.', other: { text: 'Cancel', href: '/account' }, alert: method === 'POST' ? 'We couldn’t open your information with that passkey. Try again, or use the passkey you used to verify your identity.' : null }));
      }
      if (path === '/manage/password') {
        if (!session.bearer) return redirect('/');
        const back = session.idv?.digital ? '/verify/enter_password' : '/account';
        let wrong = null;
        if (method !== 'GET') {
          try {
            idp.createPassword(session.bearer, { password: params.get('update_user_password_form[password]'), again: params.get('update_user_password_form[password_confirmation]') });
            return redirect(back);
          } catch (error) {
            if (!(error instanceof ApiError)) throw error;
            wrong = error.message;
          }
        }
        const field = (name, label, more = {}) => ({ ...input(`update_user_password_form[${name}]`, 'password'), label, autocomplete: 'new-password', ...more });
        return render({ path, screen: 'other', alert: null, errors: wrong ? [wrong] : [], data: {}, extra: '', heading: 'Create a password', body: [], links: [{ text: 'Cancel', href: back }], forms: [form(session, path, [field('password', 'New password', wrong ? { error: wrong } : {}), field('password_confirmation', 'Confirm password')], { method: 'patch' })] });
      }

      if (path === '/return_to_sp/cancel' && method === 'GET') {
        session.agency = null;
        return redirect(session.bearer ? '/account' : '/');
      }

      if (path === '/rules_of_use') {
        if (!session.bearer) return redirect('/');
        if (method === 'GET') return render(rulesOfUse(session));
        if (params.getAll('rules_of_use_form[terms_accepted]').pop() !== '1') return render(rulesOfUse(session, 'Please check this box to continue'));
        idp.acceptRules(session.bearer);
        return redirect(session.idv?.digital ? '/verify/phone' : afterEmail(session));
      }

      if (path === '/account' || path === '/account/two_factor_authentication' || path === '/account/delete') {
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
