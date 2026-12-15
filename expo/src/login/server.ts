export type Field = { name: string; type: string; value: string; checked: boolean };
export type Form = { id: string; action: string; method: string; fields: Field[] };

export type Kind =
  | 'sign_in'
  | 'totp'
  | 'sms'
  | 'backup_code'
  | 'webauthn'
  | 'options'
  | 'enter_email'
  | 'verify_email'
  | 'enter_password'
  | 'methods_setup'
  | 'totp_setup'
  | 'backup_codes'
  | 'webauthn_setup'
  | 'second_method'
  | 'completed'
  | 'account'
  | 'methods'
  | 'blocked'
  | 'other';

export type Page = {
  url: string;
  path: string;
  kind: Kind;
  title: string;
  heading: string;
  alert: string | null;
  errors: string[];
  forms: Form[];
  csrf: string | null;
  html: string;
  data: Data | null;
};

export type Data = {
  user_challenge?: number[];
  credentials?: { id: string; transports?: string[] | null }[];
  user_id?: string;
  exclude_credentials?: string[];
  totp_secret?: string;
  backup_codes?: string[];
  email?: string;
  identity_verified?: boolean;
  authenticators?: Authenticator[];
  methods?: string[];
};

export type Request = { url: string; method: 'GET' | 'POST' | 'PUT' | 'DELETE'; form?: [string, string][]; json?: unknown; headers?: Record<string, string> };
export type Response = { url: string; status: number; body: string; type?: string | null; attestation?: string | null };

export const encodeForm = (pairs: [string, string][]) => pairs.map(([name, value]) => `${encodeURIComponent(name)}=${encodeURIComponent(value)}`).join('&');

export const bodyOf = (request: Request) => (request.form ? encodeForm(request.form) : request.json === undefined ? '' : JSON.stringify(request.json));
export type Transport = (request: Request) => Promise<Response>;

export class ServerError extends Error {
  code: string;
  field?: string;
  retryAfter?: number;
  attemptsRemaining?: number;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

const ENTITIES: Record<string, string> = { amp: '&', quot: '"', lt: '<', gt: '>', apos: "'", nbsp: ' ' };

export function decode(text: string) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] !== '#') return ENTITIES[code.toLowerCase()] ?? whole;
    const point = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
    return Number.isFinite(point) ? String.fromCodePoint(point) : whole;
  });
}

const attribute = (tag: string, name: string) => {
  const found = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(tag);
  return found ? decode(found[1] ?? found[2] ?? '') : null;
};

const has = (tag: string, name: string) => new RegExp(`\\s${name}(?:[\\s=>/]|$)`, 'i').test(tag);

const words = (html: string) => decode(html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

export function forms(html: string): Form[] {
  const found: Form[] = [];
  for (const match of html.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/gi)) {
    const fields: Field[] = [];
    for (const input of match[2].matchAll(/<(input|select|textarea|button)\b([^>]*)>/gi)) {
      const name = attribute(input[2], 'name');
      if (!name) continue;
      const type = input[1].toLowerCase() === 'input' ? (attribute(input[2], 'type') ?? 'text').toLowerCase() : input[1].toLowerCase();
      fields.push({ name, type, value: attribute(input[2], 'value') ?? '', checked: has(input[2], 'checked') });
    }
    const override = fields.find((f) => f.name === '_method')?.value;
    found.push({ id: attribute(match[1], 'id') ?? '', action: attribute(match[1], 'action') ?? '', method: (override ?? attribute(match[1], 'method') ?? 'get').toLowerCase(), fields });
  }
  return found;
}

const KINDS: [RegExp, Kind][] = [
  [/^\/sign_in_security_check_failed$/, 'blocked'],
  [/^\/login\/two_factor\/authenticator$/, 'totp'],
  [/^\/login\/two_factor\/sms$/, 'sms'],
  [/^\/login\/two_factor\/backup_code$/, 'backup_code'],
  [/^\/login\/two_factor\/webauthn$/, 'webauthn'],
  [/^\/login\/two_factor\/options$/, 'options'],
  [/^\/sign_up\/enter_email$/, 'enter_email'],
  [/^\/sign_up\/verify_email$/, 'verify_email'],
  [/^\/sign_up\/(enter|create)_password$/, 'enter_password'],
  [/^\/authentication_methods_setup$/, 'methods_setup'],
  [/^\/authenticator_setup$/, 'totp_setup'],
  [/^\/backup_code_(setup|confirm_setup|continue)$/, 'backup_codes'],
  [/^\/webauthn_setup$/, 'webauthn_setup'],
  [/^\/auth_method_confirmation$/, 'second_method'],
  [/^\/sign_up\/completed$/, 'completed'],
  [/^\/account$/, 'account'],
  [/^\/account\/two_factor_authentication$/, 'methods'],
];

export function parsePage(url: string, html: string): Page {
  const path = new URL(url).pathname.replace(/(.)\/$/, '$1');
  const all = forms(html);
  let kind: Kind = KINDS.find(([test]) => test.test(path))?.[1] ?? 'other';
  if (path === '/' && all.some((f) => f.fields.some((x) => x.name === 'user[password]'))) kind = 'sign_in';
  const alerts = [...html.matchAll(/<div[^>]*class="[^"]*usa-alert--(error|warning|info|success)[^"]*"[^>]*>([\s\S]*?)<\/div>\s*<\/div>/gi)];
  const failed = alerts.find((a) => a[1] === 'error') ?? alerts.find((a) => a[1] === 'warning');
  const errors = [...html.matchAll(/<[a-z]+[^>]*class="[^"]*usa-error-message[^"]*"[^>]*>([\s\S]*?)<\/[a-z]+>/gi)].map((m) => words(m[1])).filter(Boolean);
  const meta = /<meta[^>]*name="csrf-token"[^>]*>/i.exec(html)?.[0];
  return {
    url,
    path,
    kind,
    title: words(/<title>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? ''),
    heading: words(/<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html)?.[1] ?? ''),
    alert: failed ? words(failed[2]) : null,
    errors,
    forms: all,
    csrf: meta ? attribute(meta, 'content') : null,
    html,
    data: null,
  };
}

type Answer = { v: number; screen: Kind; path: string; csrf_token?: string | null; heading?: string; alert?: string | null; errors?: string[]; forms?: Form[]; data?: Data };

export function pageFromJson(url: string, body: string): Page | null {
  const answer = json<Answer>(body);
  if (!answer || answer.v !== 1 || typeof answer.screen !== 'string') return null;
  const forms = (answer.forms ?? []).map((f) => ({ id: f.id ?? '', action: f.action ?? '', method: (f.method ?? 'post').toLowerCase(), fields: (f.fields ?? []).map((x) => ({ name: x.name, type: x.type ?? 'text', value: x.value ?? '', checked: !!x.checked })) }));
  return { url, path: answer.path ?? new URL(url).pathname, kind: answer.screen, title: answer.heading ?? '', heading: answer.heading ?? '', alert: answer.alert ?? null, errors: answer.errors ?? [], forms, csrf: answer.csrf_token ?? null, html: '', data: answer.data ?? {} };
}

export const problem = (page: Page) => page.alert ?? page.errors[0] ?? null;

export const formWith = (page: Page, name: string) => page.forms.find((f) => f.fields.some((x) => x.name === name)) ?? null;

export const choices = (form: Form | null, name: string) => (form ? form.fields.filter((f) => f.name === name && (f.type === 'radio' || f.type === 'checkbox')).map((f) => f.value) : []);

export function filled(form: Form, values: Record<string, string | string[] | null>): [string, string][] {
  const out: [string, string][] = [];
  const done = new Set<string>();
  for (const field of form.fields) {
    if (field.type === 'submit' || field.type === 'button') continue;
    if (field.name in values) {
      if (done.has(field.name)) continue;
      done.add(field.name);
      const value = values[field.name];
      if (value === null) continue;
      for (const one of Array.isArray(value) ? value : [value]) out.push([field.name, one]);
    } else if (field.type === 'hidden' || ((field.type === 'radio' || field.type === 'checkbox') && field.checked)) {
      out.push([field.name, field.value]);
    }
  }
  for (const [name, value] of Object.entries(values)) {
    if (done.has(name) || value === null) continue;
    for (const one of Array.isArray(value) ? value : [value]) out.push([name, one]);
  }
  return out;
}

const dataOf = (html: string, name: string) => {
  const tag = new RegExp(`<[^>]*\\sdata-${name}\\s*=\\s*(?:"[^"]*"|'[^']*')[^>]*>`, 'i').exec(html)?.[0];
  return tag ? attribute(tag, `data-${name}`) : null;
};

const json = <T>(text: string | null | undefined): T | null => {
  try {
    return text ? (JSON.parse(text) as T) : null;
  } catch {
    return null;
  }
};

export function setupChallenge(page: Page) {
  const form = page.forms.find((f) => f.id === 'webauthn-form') ?? formWith(page, 'attestation_object');
  const value = (name: string) => form?.fields.find((f) => f.name === name)?.value ?? '';
  const challenge = page.data?.user_challenge ?? json<number[]>(value('user_challenge'));
  if (!form || !challenge) return null;
  return { form, challenge, userId: page.data?.user_id ?? value('user_id'), exclude: page.data?.exclude_credentials ?? value('exclude_credentials').split(',').filter(Boolean) };
}

export function verifyChallenge(page: Page) {
  const form = page.forms.find((f) => f.id === 'webauthn-form') ?? formWith(page, 'authenticator_data');
  const challenge = page.data?.user_challenge ?? json<number[]>(dataOf(page.html, 'user-challenge'));
  const credentials = page.data?.credentials ?? json<{ id: string; transports?: string[] | null }[]>(dataOf(page.html, 'credentials')) ?? [];
  return form && challenge ? { form, challenge, credentials } : null;
}

export const totpSecret = (page: Page) => page.data?.totp_secret ?? (words(/<code[^>]*id="qr-code"[^>]*>([\s\S]*?)<\/code>/i.exec(page.html)?.[1] ?? '').replace(/\s+/g, '') || null);

export const backupCodes = (page: Page) => page.data?.backup_codes ?? [...page.html.matchAll(/<code(?![^>]*id="qr-code")[^>]*>([\s\S]*?)<\/code>/gi)].map((m) => words(m[1])).filter((code) => /^[a-z0-9-]{8,24}$/i.test(code));

export type Authenticator = { id: string; name: string; remove: string };

export function platformAuthenticators(page: Page): Authenticator[] {
  if (page.data?.authenticators) return page.data.authenticators;
  return [...page.html.matchAll(/<lg-manageable-authenticator\b[^>]*>/gi)].flatMap((m) => {
    const remove = attribute(m[0], 'api-url');
    const name = attribute(m[0], 'configuration-name');
    const id = attribute(m[0], 'unique-id') ?? remove ?? '';
    return remove && name ? [{ id, name, remove }] : [];
  });
}

export const hasLink = (page: Page, test: RegExp) => (page.data?.methods ?? []).some((m) => test.test(m)) || [...page.html.matchAll(/<a\b[^>]*href="([^"]*)"/gi)].some((m) => test.test(decode(m[1])));

const APP = { 'X-Login-App': '1' };

export function connect(base: string, transport: Transport) {
  const origin = new URL(base).origin;
  const absolute = (target: string) => new URL(target, `${origin}/`).toString();
  const within = (url: string) => new URL(url).origin === origin;

  async function page(request: Request): Promise<Page> {
    let response: Response;
    try {
      response = await transport(request);
    } catch {
      throw new ServerError('unreachable', 'The sign-in server did not answer. Check your connection and try again.');
    }
    if (!within(response.url)) throw new ServerError('left_server', 'The sign-in server sent this somewhere else, so the app stopped.');
    if (response.status === 429) throw new ServerError('rate_limited', 'Too many attempts. Wait a few minutes and try again.');
    if (response.status === 403) throw new ServerError('refused', 'The sign-in server refused this request.');
    if (response.status >= 500) throw new ServerError('server_error', 'The sign-in server had a problem. Try again.');
    return (response.type?.includes('json') ? pageFromJson(response.url, response.body) : null) ?? parsePage(response.url, response.body);
  }

  return {
    origin,
    open: (path: string) => page({ url: absolute(path), method: 'GET', headers: APP }),
    send: (form: Form, values: Record<string, string | string[] | null> = {}) => page({ url: absolute(form.action || '/'), method: 'POST', form: filled(form, values), headers: APP }),
    async api<T>(method: Request['method'], path: string, csrf: string | null, body?: unknown): Promise<{ status: number; body: T | null }> {
      let response: Response;
      try {
        response = await transport({ url: absolute(path), method, json: body, headers: { ...APP, Accept: 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) } });
      } catch {
        throw new ServerError('unreachable', 'The sign-in server did not answer. Check your connection and try again.');
      }
      return { status: response.status, body: json<T>(response.body) };
    },
  };
}

export type Server = ReturnType<typeof connect>;
