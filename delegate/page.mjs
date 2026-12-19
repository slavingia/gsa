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

/** The demo's stand-in for being signed in to Login.gov: pick one of the invented people. */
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
