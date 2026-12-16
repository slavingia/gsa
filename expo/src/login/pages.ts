import { ServerError, type Request, type Response, type Transport } from './wire';

export type Option = { value: string; label: string };
export type Field = {
  name: string;
  type: string;
  value: string;
  checked: boolean;
  label?: string;
  hint?: string;
  error?: string;
  mask?: 'ssn' | 'phone' | 'code' | 'date' | 'zip';
  autocomplete?: string;
  max_length?: number;
  required?: boolean;
  options?: Option[];
};
export type Submit = { label: string; name?: string; value?: string; primary?: boolean };
export type Form = { id: string; action: string; method: string; legend?: string; fields: Field[]; submits: Submit[] };
export type Block = { type: 'text' | 'list' | 'code' | 'facts'; text?: string; items?: string[]; facts?: { label: string; value: string }[] };
export type Link = { text: string; href: string; external?: boolean };
export type Step = { current: number; total: number; label?: string };
export type Capture = { session: string; next: string };

export type Page = {
  url: string;
  path: string;
  screen: string;
  heading: string;
  alert: string | null;
  errors: string[];
  step: Step | null;
  body: Block[];
  forms: Form[];
  links: Link[];
  script: boolean;
  capture: Capture | null;
  signedIn: boolean;
  verified: boolean;
  email: string | null;
  csrf: string | null;
};

type Answer = {
  v?: number;
  screen?: string;
  path?: string;
  csrf_token?: string | null;
  heading?: string | null;
  alert?: string | null;
  errors?: string[];
  step?: Step | null;
  body?: Block[];
  forms?: (Partial<Form> & { fields?: Partial<Field>[] })[];
  links?: Link[];
  script?: boolean;
  capture?: Capture | null;
  data?: { email?: string; identity_verified?: boolean };
};

export const VERSIONS = [1, 2];

const FALLBACK: Submit[] = [{ label: 'Continue', primary: true }];

export function read(url: string, type: string | null | undefined, body: string): Page {
  const path = new URL(url).pathname;
  const outside: Page = { url, path, screen: 'outside', heading: '', alert: null, errors: [], step: null, body: [], forms: [], links: [], script: true, capture: null, signedIn: false, verified: false, email: null, csrf: null };
  if (!type?.includes('json')) return outside;
  let answer: Answer;
  try {
    answer = JSON.parse(body) as Answer;
  } catch {
    return outside;
  }
  if (!answer || !VERSIONS.includes(answer.v ?? 0) || typeof answer.screen !== 'string') return outside;
  const forms = (answer.forms ?? []).map((f) => ({
    id: f.id ?? '',
    action: f.action ?? '',
    method: (f.method ?? 'post').toLowerCase(),
    legend: f.legend,
    fields: (f.fields ?? []).filter((x) => typeof x.name === 'string').map((x) => ({ ...x, name: x.name as string, type: x.type ?? 'text', value: x.value ?? '', checked: !!x.checked })),
    submits: f.submits?.length ? f.submits : FALLBACK,
  }));
  const capture = answer.capture && typeof answer.capture.session === 'string' && typeof answer.capture.next === 'string' ? answer.capture : null;
  return {
    url,
    path: answer.path ?? path,
    screen: answer.screen,
    heading: answer.heading ?? '',
    alert: answer.alert ?? null,
    errors: answer.errors ?? [],
    step: answer.step && answer.step.total > 0 ? answer.step : null,
    body: answer.body ?? [],
    forms,
    links: answer.links ?? [],
    script: !!answer.script,
    capture,
    signedIn: answer.screen === 'account' || answer.screen === 'methods' || answer.screen.startsWith('idv_'),
    verified: !!answer.data?.identity_verified,
    email: answer.data?.email ?? null,
    csrf: answer.csrf_token ?? null,
  };
}

export type Typed = { values: Record<string, string>; checks: Record<string, boolean> };

export const tick = (field: Field) => `${field.name}=${field.value}`;

export const shown = (field: Field) => field.type !== 'hidden' && field.type !== 'submit' && field.type !== 'button';

export function initial(page: Page): Typed {
  const typed: Typed = { values: {}, checks: {} };
  for (const form of page.forms) {
    for (const field of form.fields) {
      if (!shown(field)) continue;
      if (field.type === 'checkbox') typed.checks[tick(field)] = field.checked;
      else if (field.type === 'radio') {
        if (field.checked) typed.values[field.name] = field.value;
      } else typed.values[field.name] = field.value;
    }
  }
  return typed;
}

export function filled(form: Form, typed: Typed, submit?: Submit): [string, string][] {
  const pairs: [string, string][] = [];
  for (const field of form.fields) {
    if (field.type === 'submit' || field.type === 'button') continue;
    if (field.type === 'hidden') pairs.push([field.name, field.value]);
    else if (field.type === 'checkbox') {
      if (typed.checks[tick(field)]) pairs.push([field.name, field.value]);
    } else if (field.type === 'radio') {
      if (typed.values[field.name] === field.value) pairs.push([field.name, field.value]);
    } else pairs.push([field.name, typed.values[field.name] ?? field.value]);
  }
  if (submit?.name) pairs.push([submit.name, submit.value ?? '']);
  return pairs;
}

export function masked(mask: Field['mask'], text: string) {
  const digits = text.replace(/\D/g, '');
  if (mask === 'ssn') return [digits.slice(0, 3), digits.slice(3, 5), digits.slice(5, 9)].filter(Boolean).join('-');
  if (mask === 'code') return digits.slice(0, 10);
  if (mask === 'zip') return digits.slice(0, 5);
  if (mask === 'date') return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)].filter(Boolean).join('/');
  return text;
}

const APP = { 'X-Login-App': '1', Accept: 'application/json' };

export function connect(base: string, transport: Transport) {
  const origin = new URL(base).origin;
  const absolute = (target: string) => new URL(target, `${origin}/`).toString();

  async function page(request: Request): Promise<Page> {
    let response: Response;
    try {
      response = await transport(request);
    } catch (error) {
      throw error instanceof ServerError ? error : new ServerError('network', 'No connection. Try again.');
    }
    if (new URL(response.url).origin !== origin) throw new ServerError('left_server', 'The website sent this somewhere else, so the app stopped.');
    if (response.status === 429) throw new ServerError('rate_limited', 'Too many tries. Wait a few minutes.');
    if (response.status === 403) throw new ServerError('refused', 'The website refused this.');
    if (response.status >= 500) throw new ServerError('server_error', 'The website had a problem. Try again.');
    return read(response.url, response.type, response.body);
  }

  return {
    origin,
    absolute,
    inside: (target: string) => {
      try {
        return new URL(target, `${origin}/`).origin === origin;
      } catch {
        return false;
      }
    },
    open: (path: string) => page({ url: absolute(path), method: 'GET', headers: APP }),
    send: (form: Form, typed: Typed, submit?: Submit) =>
      form.method === 'get'
        ? page({ url: `${absolute(form.action || '/')}?${filled(form, typed, submit).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&')}`, method: 'GET', headers: APP })
        : page({ url: absolute(form.action || '/'), method: 'POST', form: filled(form, typed, submit), headers: APP }),
    async sheet(path: string, csrf: string | null): Promise<string | null> {
      try {
        const answer = await transport({ url: absolute('/api/internal/app_session/browser_link'), method: 'POST', json: { path }, headers: { ...APP, ...(csrf ? { 'X-CSRF-Token': csrf } : {}) } });
        const link = answer.status === 200 ? (JSON.parse(answer.body) as { url?: string }).url : null;
        return typeof link === 'string' && new URL(link).origin === origin ? link : null;
      } catch {
        return null;
      }
    },
  };
}

export type Pages = ReturnType<typeof connect>;
