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
  mask?: 'ssn' | 'phone' | 'code' | 'date' | 'month' | 'day' | 'year' | 'zip';
  group?: string;
  input_mode?: string;
  pattern?: string;
  autocomplete?: string;
  max_length?: number;
  required?: boolean;
  options?: Option[];
  lookup?: { path: string; param: string };
};
export type Submit = { label: string; name?: string; value?: string; primary?: boolean; destructive?: boolean };
export type Form = { id: string; action: string; method: string; legend?: string; fields: Field[]; submits: Submit[] };
export type Block = { type: 'text' | 'heading' | 'list' | 'code' | 'facts' | 'barcode'; text?: string; items?: string[]; facts?: { label: string; value: string }[]; value?: string; format?: string };
export type Link = { text: string; label?: string; href: string; external?: boolean };
export type Step = { current: number; total: number; label?: string };
export type Capture = { session: string; next: string };
export type Webauthn = {
  kind: 'create' | 'get';
  rp_id: string;
  challenge: string;
  user?: { id: string; name: string };
  allow?: string[];
  exclude?: string[];
  platform?: boolean;
  algorithms?: number[];
  user_verification?: string;
  timeout?: number;
  encoding?: string;
  fields: Record<string, string>;
  form?: number;
};
export type Found = { results: Option[]; message: string | null };

export const SIGN_OUT = 'sign_out';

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
  drawable: boolean;
  capture: Capture | null;
  webauthn: Webauthn | null;
  pending: string | null;
  inPerson: string | null;
  signedIn: boolean;
  verified: boolean;
  email: string | null;
  csrf: string | null;
  chat: string | null;
  turns: Turn[] | null;
  messages: { service: string; account: string } | null;
};

export type Turn = { id: string; from: 'assistant' | 'person' | 'notice'; text: string; actions: Link[] };

const FROM = ['assistant', 'person', 'notice'];

function turnsOf(listed: unknown): Turn[] {
  if (!Array.isArray(listed)) return [];
  return listed
    .filter((turn): turn is Turn => !!turn && typeof turn.text === 'string' && FROM.includes(turn.from))
    .map((turn, index) => ({ id: typeof turn.id === 'string' ? turn.id : `turn-${index}`, from: turn.from, text: turn.text, actions: (Array.isArray(turn.actions) ? turn.actions : []).filter((link) => typeof link?.text === 'string' && typeof link?.href === 'string') }));
}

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
  webauthn?: Webauthn | null;
  data?: { email?: string; identity_verified?: boolean; pending?: string; in_person?: { path?: string }; chat?: { path?: string }; turns?: unknown; messages?: { service?: unknown; account?: unknown } };
};

export const VERSIONS = [1, 2];

const FALLBACK: Submit[] = [{ label: 'Continue', primary: true }];

export function read(url: string, type: string | null | undefined, body: string): Page {
  const path = new URL(url).pathname;
  const outside: Page = { url, path, screen: 'outside', heading: '', alert: null, errors: [], step: null, body: [], forms: [], links: [], drawable: false, capture: null, webauthn: null, pending: null, inPerson: null, chat: null, turns: null, messages: null, signedIn: false, verified: false, email: null, csrf: null };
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
    drawable: !answer.script,
    capture,
    webauthn: answer.webauthn && (answer.webauthn.kind === 'create' || answer.webauthn.kind === 'get') && typeof answer.webauthn.challenge === 'string' && typeof answer.webauthn.rp_id === 'string' && answer.webauthn.fields ? answer.webauthn : null,
    pending: answer.data?.pending ?? null,
    inPerson: typeof answer.data?.in_person?.path === 'string' ? answer.data.in_person.path : null,
    signedIn: typeof answer.data?.email === 'string' || answer.screen === 'account' || answer.screen === 'methods' || answer.screen.startsWith('idv_'),
    verified: !!answer.data?.identity_verified,
    email: answer.data?.email ?? null,
    csrf: answer.csrf_token ?? null,
    chat: typeof answer.data?.chat?.path === 'string' ? answer.data.chat.path : null,
    turns: answer.screen === 'chat' ? turnsOf(answer.data?.turns) : null,
    messages: answer.screen === 'chat' && typeof answer.data?.messages?.service === 'string' && typeof answer.data.messages.account === 'string' ? { service: answer.data.messages.service, account: answer.data.messages.account } : null,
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

export function filled(form: Form, typed: Typed, submit?: Submit, over: Record<string, string> = {}): [string, string][] {
  const pairs: [string, string][] = [];
  for (const field of form.fields) {
    if (field.type === 'submit' || field.type === 'button') continue;
    if (field.name in over) {
      if (!pairs.some(([name]) => name === field.name)) pairs.push([field.name, over[field.name]]);
    } else if (field.type === 'hidden') pairs.push([field.name, field.value]);
    else if (field.type === 'checkbox') {
      if (typed.checks[tick(field)]) pairs.push([field.name, field.value]);
    } else if (field.type === 'radio') {
      if (typed.values[field.name] === field.value) pairs.push([field.name, field.value]);
    } else pairs.push([field.name, typed.values[field.name] ?? field.value]);
  }
  if (submit?.name) pairs.push([submit.name, submit.value ?? '']);
  if (form.method !== 'get' && form.method !== 'post' && !pairs.some(([name]) => name === '_method')) pairs.unshift(['_method', form.method]);
  return pairs;
}

export type Fact = NonNullable<Block['facts']>[number];

export function fold(body: Block[], links: Link[]) {
  const rows = new Map<Fact, Link>();
  for (const block of body)
    for (const fact of block.type === 'facts' ? (block.facts ?? []) : []) {
      const link = links.find((candidate) => !candidate.external && !!candidate.label && candidate.label !== candidate.text && ![...rows.values()].includes(candidate) && names(candidate.label, fact.value));
      if (link) rows.set(fact, link);
    }
  const folded = new Set(rows.values());
  return { rows, rest: links.filter((link) => !folded.has(link)) };
}

const names = (label: string, value: string) => {
  const [whole, name] = [label.trim().toLowerCase(), value.trim().toLowerCase()];
  return !!name && whole.endsWith(name) && (whole.length === name.length || /[\s:,]$/.test(whole.slice(0, -name.length)));
};

export const destructive = (form: Form, submit: Submit) => !!submit.destructive || form.method === 'delete';

export function foldForms(body: Block[], forms: Form[]) {
  const rows = new Map<Fact, { form: Form; submit: Submit; verb: string }>();
  const taken = new Set<Form>();
  for (const block of body)
    for (const fact of block.type === 'facts' ? (block.facts ?? []) : []) {
      const form = forms.find((candidate) => candidate.id !== SIGN_OUT && !taken.has(candidate) && !candidate.fields.some(shown) && candidate.submits.length === 1 && candidate.submits[0].label.trim().toLowerCase() !== fact.value.trim().toLowerCase() && names(candidate.submits[0].label, fact.value));
      if (!form) continue;
      taken.add(form);
      const label = form.submits[0].label.trim();
      rows.set(fact, { form, submit: form.submits[0], verb: label.slice(0, label.length - fact.value.trim().length).replace(/[\s:,]+$/, '') });
    }
  return { rows, rest: forms.filter((form) => !taken.has(form)) };
}

export function masked(mask: Field['mask'], text: string) {
  const digits = text.replace(/\D/g, '');
  if (mask === 'month' || mask === 'day') return digits.slice(0, 2);
  if (mask === 'year') return digits.slice(0, 4);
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
    send: (form: Form, typed: Typed, submit?: Submit, over?: Record<string, string>) =>
      form.method === 'get'
        ? page({ url: `${absolute(form.action || '/')}?${filled(form, typed, submit, over).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&')}`, method: 'GET', headers: APP })
        : page({ url: absolute(form.action || '/'), method: 'POST', form: filled(form, typed, submit, over), headers: APP }),
    async lookup(field: Field, query: string, csrf: string | null): Promise<Found> {
      const none: Found = { results: [], message: null };
      if (!field.lookup || new URL(absolute(field.lookup.path)).origin !== origin) return none;
      try {
        const answer = await transport({ url: absolute(field.lookup.path), method: 'POST', json: { [field.lookup.param]: query }, headers: { ...APP, ...(csrf ? { 'X-CSRF-Token': csrf } : {}) } });
        if (answer.status !== 200) return { results: [], message: 'The search did not work. Try again.' };
        const said = JSON.parse(answer.body) as { results?: Option[]; message?: string };
        if (!Array.isArray(said.results)) return { results: [], message: 'The search did not work. Try again.' };
        const results = said.results.filter((o) => typeof o.value === 'string' && typeof o.label === 'string').slice(0, 20);
        return { results, message: typeof said.message === 'string' ? said.message : null };
      } catch {
        return { results: [], message: 'No connection. Try again.' };
      }
    },
  };
}

export type Pages = ReturnType<typeof connect>;
