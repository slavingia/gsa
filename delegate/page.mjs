// What the example pages share: where the service is, a few DOM helpers, the demo sign-in, and the one drawing of a form's choices.
// Every word a person reads on these pages comes from the agency's template or from this file. None comes from the other person.
// Every address here is relative to this file, so the pages work the same under any folder of a static host.

export const $ = (id) => document.getElementById(id);

const kept = (children) => children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false);

export function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kept(children));
  return node;
}

/** Replaces what a node holds. Lists are flattened and anything empty is left out, which the DOM's own call would print as a word. */
export const put = (node, ...children) => node.replaceChildren(...kept(children));

export const fill = (select, items) => select.replaceChildren(...items.map(([value, label]) => el('option', { value, textContent: label })));

/** An agency's name at the start of a sentence: "The IRS", "VA". */
export const cap = (s) => s[0].toUpperCase() + s.slice(1);

/** "an enrolled agent", "a certified public accountant": a designation inside a sentence. */
export const an = (label) => `${/^[aeiou]/i.test(label) ? 'an' : 'a'} ${label.toLowerCase()}`;

/**
 * Small conveniences the pages keep in this browser, all under one prefix: `tab` for this tab, `shared` for every tab.
 * A browser that will not keep them only loses the convenience.
 */
const keeping = (name) => ({
  get: (key) => { try { return globalThis[name].getItem(`delegate:${key}`); } catch { return null; } },
  set: (key, value) => { try { globalThis[name].setItem(`delegate:${key}`, value); } catch { /* nothing to keep it in */ } },
  drop: (key) => { try { globalThis[name].removeItem(`delegate:${key}`); } catch { /* nothing to drop it from */ } },
  clear: () => { try { for (const key of Object.keys(globalThis[name])) if (key.startsWith('delegate:')) globalThis[name].removeItem(key); } catch { /* nothing kept */ } },
});
export const tab = keeping('sessionStorage');
export const shared = keeping('localStorage');

/** The United States flag as the site draws it (the `flag` symbol in the page at the top of the repository). */
const FLAG = '<svg class="flag" viewBox="0 0 30 20" aria-hidden="true"><clipPath id="delegate-flag-edge"><rect width="30" height="20" rx="1.8"/></clipPath><g clip-path="url(#delegate-flag-edge)"><rect width="30" height="20" fill="#fff"/><path d="M0 0.000H30v1.538H0ZM0 3.077H30v1.538H0ZM0 6.154H30v1.538H0ZM0 9.231H30v1.538H0ZM0 12.308H30v1.538H0ZM0 15.385H30v1.538H0ZM0 18.462H30v1.538H0Z" fill="#B31942"/><rect width="12.000" height="10.769" fill="#0A3161"/><path d="M1.00 0.41L1.15 0.87L1.63 0.87L1.24 1.16L1.39 1.61L1.00 1.33L0.61 1.61L0.76 1.16L0.37 0.87L0.85 0.87ZM3.00 0.41L3.15 0.87L3.63 0.87L3.24 1.16L3.39 1.61L3.00 1.33L2.61 1.61L2.76 1.16L2.37 0.87L2.85 0.87ZM5.00 0.41L5.15 0.87L5.63 0.87L5.24 1.16L5.39 1.61L5.00 1.33L4.61 1.61L4.76 1.16L4.37 0.87L4.85 0.87ZM7.00 0.41L7.15 0.87L7.63 0.87L7.24 1.16L7.39 1.61L7.00 1.33L6.61 1.61L6.76 1.16L6.37 0.87L6.85 0.87ZM9.00 0.41L9.15 0.87L9.63 0.87L9.24 1.16L9.39 1.61L9.00 1.33L8.61 1.61L8.76 1.16L8.37 0.87L8.85 0.87ZM11.00 0.41L11.15 0.87L11.63 0.87L11.24 1.16L11.39 1.61L11.00 1.33L10.61 1.61L10.76 1.16L10.37 0.87L10.85 0.87ZM2.00 1.49L2.15 1.95L2.63 1.95L2.24 2.23L2.39 2.69L2.00 2.41L1.61 2.69L1.76 2.23L1.37 1.95L1.85 1.95ZM4.00 1.49L4.15 1.95L4.63 1.95L4.24 2.23L4.39 2.69L4.00 2.41L3.61 2.69L3.76 2.23L3.37 1.95L3.85 1.95ZM6.00 1.49L6.15 1.95L6.63 1.95L6.24 2.23L6.39 2.69L6.00 2.41L5.61 2.69L5.76 2.23L5.37 1.95L5.85 1.95ZM8.00 1.49L8.15 1.95L8.63 1.95L8.24 2.23L8.39 2.69L8.00 2.41L7.61 2.69L7.76 2.23L7.37 1.95L7.85 1.95ZM10.00 1.49L10.15 1.95L10.63 1.95L10.24 2.23L10.39 2.69L10.00 2.41L9.61 2.69L9.76 2.23L9.37 1.95L9.85 1.95ZM1.00 2.57L1.15 3.03L1.63 3.03L1.24 3.31L1.39 3.77L1.00 3.48L0.61 3.77L0.76 3.31L0.37 3.03L0.85 3.03ZM3.00 2.57L3.15 3.03L3.63 3.03L3.24 3.31L3.39 3.77L3.00 3.48L2.61 3.77L2.76 3.31L2.37 3.03L2.85 3.03ZM5.00 2.57L5.15 3.03L5.63 3.03L5.24 3.31L5.39 3.77L5.00 3.48L4.61 3.77L4.76 3.31L4.37 3.03L4.85 3.03ZM7.00 2.57L7.15 3.03L7.63 3.03L7.24 3.31L7.39 3.77L7.00 3.48L6.61 3.77L6.76 3.31L6.37 3.03L6.85 3.03ZM9.00 2.57L9.15 3.03L9.63 3.03L9.24 3.31L9.39 3.77L9.00 3.48L8.61 3.77L8.76 3.31L8.37 3.03L8.85 3.03ZM11.00 2.57L11.15 3.03L11.63 3.03L11.24 3.31L11.39 3.77L11.00 3.48L10.61 3.77L10.76 3.31L10.37 3.03L10.85 3.03ZM2.00 3.64L2.15 4.10L2.63 4.10L2.24 4.39L2.39 4.84L2.00 4.56L1.61 4.84L1.76 4.39L1.37 4.10L1.85 4.10ZM4.00 3.64L4.15 4.10L4.63 4.10L4.24 4.39L4.39 4.84L4.00 4.56L3.61 4.84L3.76 4.39L3.37 4.10L3.85 4.10ZM6.00 3.64L6.15 4.10L6.63 4.10L6.24 4.39L6.39 4.84L6.00 4.56L5.61 4.84L5.76 4.39L5.37 4.10L5.85 4.10ZM8.00 3.64L8.15 4.10L8.63 4.10L8.24 4.39L8.39 4.84L8.00 4.56L7.61 4.84L7.76 4.39L7.37 4.10L7.85 4.10ZM10.00 3.64L10.15 4.10L10.63 4.10L10.24 4.39L10.39 4.84L10.00 4.56L9.61 4.84L9.76 4.39L9.37 4.10L9.85 4.10ZM1.00 4.72L1.15 5.18L1.63 5.18L1.24 5.46L1.39 5.92L1.00 5.64L0.61 5.92L0.76 5.46L0.37 5.18L0.85 5.18ZM3.00 4.72L3.15 5.18L3.63 5.18L3.24 5.46L3.39 5.92L3.00 5.64L2.61 5.92L2.76 5.46L2.37 5.18L2.85 5.18ZM5.00 4.72L5.15 5.18L5.63 5.18L5.24 5.46L5.39 5.92L5.00 5.64L4.61 5.92L4.76 5.46L4.37 5.18L4.85 5.18ZM7.00 4.72L7.15 5.18L7.63 5.18L7.24 5.46L7.39 5.92L7.00 5.64L6.61 5.92L6.76 5.46L6.37 5.18L6.85 5.18ZM9.00 4.72L9.15 5.18L9.63 5.18L9.24 5.46L9.39 5.92L9.00 5.64L8.61 5.92L8.76 5.46L8.37 5.18L8.85 5.18ZM11.00 4.72L11.15 5.18L11.63 5.18L11.24 5.46L11.39 5.92L11.00 5.64L10.61 5.92L10.76 5.46L10.37 5.18L10.85 5.18ZM2.00 5.80L2.15 6.26L2.63 6.26L2.24 6.54L2.39 7.00L2.00 6.71L1.61 7.00L1.76 6.54L1.37 6.26L1.85 6.26ZM4.00 5.80L4.15 6.26L4.63 6.26L4.24 6.54L4.39 7.00L4.00 6.71L3.61 7.00L3.76 6.54L3.37 6.26L3.85 6.26ZM6.00 5.80L6.15 6.26L6.63 6.26L6.24 6.54L6.39 7.00L6.00 6.71L5.61 7.00L5.76 6.54L5.37 6.26L5.85 6.26ZM8.00 5.80L8.15 6.26L8.63 6.26L8.24 6.54L8.39 7.00L8.00 6.71L7.61 7.00L7.76 6.54L7.37 6.26L7.85 6.26ZM10.00 5.80L10.15 6.26L10.63 6.26L10.24 6.54L10.39 7.00L10.00 6.71L9.61 7.00L9.76 6.54L9.37 6.26L9.85 6.26ZM1.00 6.88L1.15 7.33L1.63 7.33L1.24 7.62L1.39 8.08L1.00 7.79L0.61 8.08L0.76 7.62L0.37 7.33L0.85 7.33ZM3.00 6.88L3.15 7.33L3.63 7.33L3.24 7.62L3.39 8.08L3.00 7.79L2.61 8.08L2.76 7.62L2.37 7.33L2.85 7.33ZM5.00 6.88L5.15 7.33L5.63 7.33L5.24 7.62L5.39 8.08L5.00 7.79L4.61 8.08L4.76 7.62L4.37 7.33L4.85 7.33ZM7.00 6.88L7.15 7.33L7.63 7.33L7.24 7.62L7.39 8.08L7.00 7.79L6.61 8.08L6.76 7.62L6.37 7.33L6.85 7.33ZM9.00 6.88L9.15 7.33L9.63 7.33L9.24 7.62L9.39 8.08L9.00 7.79L8.61 8.08L8.76 7.62L8.37 7.33L8.85 7.33ZM11.00 6.88L11.15 7.33L11.63 7.33L11.24 7.62L11.39 8.08L11.00 7.79L10.61 8.08L10.76 7.62L10.37 7.33L10.85 7.33ZM2.00 7.95L2.15 8.41L2.63 8.41L2.24 8.69L2.39 9.15L2.00 8.87L1.61 9.15L1.76 8.69L1.37 8.41L1.85 8.41ZM4.00 7.95L4.15 8.41L4.63 8.41L4.24 8.69L4.39 9.15L4.00 8.87L3.61 9.15L3.76 8.69L3.37 8.41L3.85 8.41ZM6.00 7.95L6.15 8.41L6.63 8.41L6.24 8.69L6.39 9.15L6.00 8.87L5.61 9.15L5.76 8.69L5.37 8.41L5.85 8.41ZM8.00 7.95L8.15 8.41L8.63 8.41L8.24 8.69L8.39 9.15L8.00 8.87L7.61 9.15L7.76 8.69L7.37 8.41L7.85 8.41ZM10.00 7.95L10.15 8.41L10.63 8.41L10.24 8.69L10.39 9.15L10.00 8.87L9.61 9.15L9.76 8.69L9.37 8.41L9.85 8.41ZM1.00 9.03L1.15 9.49L1.63 9.49L1.24 9.77L1.39 10.23L1.00 9.95L0.61 10.23L0.76 9.77L0.37 9.49L0.85 9.49ZM3.00 9.03L3.15 9.49L3.63 9.49L3.24 9.77L3.39 10.23L3.00 9.95L2.61 10.23L2.76 9.77L2.37 9.49L2.85 9.49ZM5.00 9.03L5.15 9.49L5.63 9.49L5.24 9.77L5.39 10.23L5.00 9.95L4.61 10.23L4.76 9.77L4.37 9.49L4.85 9.49ZM7.00 9.03L7.15 9.49L7.63 9.49L7.24 9.77L7.39 10.23L7.00 9.95L6.61 10.23L6.76 9.77L6.37 9.49L6.85 9.49ZM9.00 9.03L9.15 9.49L9.63 9.49L9.24 9.77L9.39 10.23L9.00 9.95L8.61 10.23L8.76 9.77L8.37 9.49L8.85 9.49ZM11.00 9.03L11.15 9.49L11.63 9.49L11.24 9.77L11.39 10.23L11.00 9.95L10.61 10.23L10.76 9.77L10.37 9.49L10.85 9.49Z" fill="#fff"/></g></svg>';

/**
 * The button that sends a person to America. It is America's own and looks the same on every agency's page:
 * the words, then America's mark, the flag before the name in the serif. Its accessible name is in words.
 */
export function toAmerica(words, onclick) {
  const button = el('button', { className: 'am-go', onclick });
  button.setAttribute('aria-label', `${words} America`);
  const mark = el('span', { className: 'am-mark' });
  mark.innerHTML = FLAG;
  mark.append(el('span', { className: 'america', textContent: 'America' }));
  button.append(el('span', { textContent: words }), mark);
  for (const part of button.children) part.setAttribute('aria-hidden', 'true');
  return button;
}

export const when = (iso) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export const STATES = { waiting: 'Waiting for the code to be entered', opened: 'Opened, waiting for an answer', signed: 'Signed by both', declined: 'Declined', cancelled: 'Cancelled', expired: 'Expired', pending: 'Signed, waiting for the agency to record it', active: 'Active', refused: 'Not recorded', ended: 'Ended' };

export const ENDED = { revoked: 'by the person', withdrawn: 'the representative withdrew', replaced: 'replaced by a newer appointment', expired: 'it ran out' };

const PAGES = [
  ['representative', '../examples/representative/', '1. A representative asks'],
  ['person', './person/', '2. The person answers'],
  ['agency', '../examples/agency-record/', '3. The agency records it'],
  ['site', '../examples/agency-site/', '4. The agency’s own app'],
];

export const pageURL = (id) => new URL(PAGES.find(([key]) => key === id)[1], import.meta.url).href;

/**
 * Where the service is. When `server.mjs` serves this page it is at that address, over the network.
 * On a static host nothing is running, so the page starts the same service inside itself and keeps its state in this browser.
 */
export async function connect() {
  const { service } = await import('./where.mjs');
  if (service !== null) return { served: true, base: new URL(service || '/', location.href).origin, fetcher: (url, init) => fetch(url, init) };
  const { localService } = await import('./local.mjs');
  return { served: false, base: 'https://login.invalid', ...(await localService()) };
}

/** One question to the service: the answer, or nothing if it refused or could not be reached. */
export const ask = (api, path, body) => api.fetcher(new URL(path, api.base), body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => (r.ok ? r.json() : null), () => null);

/** The top of every page: the four sides, and on a static host a line that says the page is running the service itself. */
export function top(current, api) {
  const links = el('nav', { ariaLabel: 'The four sides' }, PAGES.map(([key, , label]) => Object.assign(el('a', { href: pageURL(key), textContent: label }), key === current ? { ariaCurrent: 'page' } : {})));
  if (api.served) return [links];
  const over = el('button', { className: 'plain', textContent: 'Start over', onclick: async () => {
    await api.reset();
    shared.clear();
    tab.clear();
    location.href = pageURL('representative');
  } });
  const words = api.forgets
    ? 'No service is running here, so this page is the service. This browser will not let it keep anything, so the four pages cannot share what you do.'
    : 'No service is running here, so this page is the service. What you do is kept in this browser and goes nowhere else.';
  return [links, el('p', { className: 'where' }, words, ' ', api.forgets ? null : over)];
}

/** The demo's stand-in for being signed in with America: pick one of the invented people. */
export async function signedIn(api, select, people, onChange) {
  const setup = await ask(api, '/demo/setup');
  if (!setup) return null;
  fill(select, setup.people.filter((p) => people.includes(p.id)).map((p) => [p.id, p.verified ? p.name : `${p.name} (not verified)`]));
  const remembered = tab.get(`as:${location.pathname}`);
  if (remembered && people.includes(remembered)) select.value = remembered;
  const go = async () => {
    tab.set(`as:${location.pathname}`, select.value);
    onChange(await ask(api, '/demo/sessions', { account: select.value }), setup);
  };
  select.addEventListener('change', go);
  await go();
  return setup;
}

const check = (name, value, text, checked, disabled = false) => el('label', { className: 'check' }, el('input', { type: 'checkbox', name, value, checked, disabled }), el('span', { textContent: text }));

/**
 * Draws what a form lets someone choose, and reads the choices back.
 * `form` is the template as the service describes it, `offered` is everything the template offers, and `asked` is what a representative asked for.
 * With `asked`, only that is shown, already ticked: the person can take things out and cannot add any.
 */
export function choices(form, offered, asked = null, { terms = form.terms, year = new Date().getFullYear() } = {}) {
  const acts = asked ? asked.acts : offered.acts;
  const matters = asked ? asked.matters : offered.matters;
  const years = asked ? asked.periods : form.future === null ? null : Array.from({ length: 4 + form.future }, (_, i) => year - 3 + i);
  const always = acts.filter((a) => !a.optional);
  const optional = acts.filter((a) => a.optional);
  const box = el('div', {},
    always.length ? el('ul', { className: 'plain' }, always.map((a) => el('li', { textContent: a.text }))) : null,
    optional.map((a) => check('act', a.id, a.text, !!asked)),
    form.never.length ? el('fieldset', {}, el('legend', { textContent: 'Never, whatever is ticked' }), el('ul', { className: 'plain never' }, form.never.map((n) => el('li', { textContent: n })))) : null,
    matters ? el('fieldset', {}, el('legend', { textContent: 'For these matters' }), matters.map((m) => check('matter', m.id, m.form ? `${m.text} · Form ${m.form}` : m.text, !!asked))) : null,
    years ? el('fieldset', {}, el('legend', { textContent: 'For these years' }), el('div', { className: 'years' }, years.map((y) => check('year', String(y), String(y), !!asked)))) : null,
    terms ? el('fieldset', {}, el('legend', { textContent: 'For how long' }), terms.map((t, i) => el('label', { className: 'check' }, el('input', { type: 'radio', name: 'term', value: String(t), checked: i === 0 }), el('span', { textContent: t === null ? 'Until one of you ends it' : t === 365 ? '1 year' : `${t} days` })))) : null,
  );
  const ticked = (name) => [...box.querySelectorAll(`input[name=${name}]:checked`)].map((i) => i.value);
  box.read = () => {
    const chosen = { acts: ticked('act') };
    if (matters) chosen.matters = ticked('matter');
    if (years) chosen.periods = ticked('year').map(Number);
    if (terms) chosen.term = ticked('term')[0] === 'null' ? null : Number(ticked('term')[0]);
    return chosen;
  };
  return box;
}

/** A form from the public directory, in the shape `choices` draws. */
export const drawable = (f) => ({ never: f.never, terms: f.terms ?? null, future: f.periods?.future ?? null });

/** One appointment as a row: who, where, under which form, what, and how it stands. */
export function row(a, title, ...more) {
  const state = a.state === 'ended' ? `Ended: ${ENDED[a.reason] ?? a.reason}` : a.state === 'refused' ? `Not recorded: ${a.reason}` : STATES[a.state];
  const detail = [a.matters?.map((m) => m.text).join(', '), a.periods?.join(', ')].filter(Boolean).join(' · ');
  return el('div', { className: 'row' },
    el('b', { textContent: title }),
    el('div', { className: 'sub', textContent: `${a.agency.name} · ${a.form.number}` }),
    el('div', { className: 'sub', textContent: a.acts.map((x) => x.text).join('. ') }),
    detail ? el('div', { className: 'sub', textContent: detail }) : null,
    el('span', { className: `state ${a.state}`, textContent: state }),
    a.recorded && a.record ? el('div', { className: 'hint', textContent: `In ${a.agency.record} as ${a.record}` }) : null,
    more,
  );
}
