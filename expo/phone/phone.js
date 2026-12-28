// A page that stands in for the phone. Each app is a separate build in its own frame, and all of them keep running.
// What a phone does between apps happens here: opening a link, the App Clip card, a banner, the way back.
// The apps' side of it is src/apps/phone.ts.
const NAMES = { login: 'Login', america: 'America', irs: 'IRS' };
const FLOWS = [
  { title: 'Sign in to the IRS with Login', about: 'The first time. Login checks an ID.', apps: ['irs', 'login'], query: 'start=first' },
  { title: 'Sign in to the IRS again', about: 'Just a look at the phone.', apps: ['irs', 'login'], query: 'start=verified', front: 'irs' },
  { title: 'Sign in to America with Login', about: 'Then messages, benefits and forms.', apps: ['america', 'login'], query: 'start=america' },
  { title: 'America asks the IRS', about: 'One yes or no about income.', apps: ['america', 'irs'], query: 'start=home', front: 'america', link: { path: 'income-request', params: {} } },
  { title: 'The IRS reaches you in America', about: 'Sign in, then turn on IRS letters.', apps: ['irs', 'america'], query: 'start=home', front: 'irs' },
];

const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const icon = (app) => make('img', { src: `${app}.png`, alt: '' });

const { starts, aliases } = await (await fetch('starts.json')).json();
const named = (id) => starts.find((s) => s.id === (aliases[id] ?? id));

let running = {};
let query = '';
let hash = '';
let front = null;
let from = null;
let installed = false;

/** Whether Login has been on this phone before. If not, the first sign-in offers its App Clip. */
function knows(search) {
  const asked = new URLSearchParams(search);
  return asked.has('start') ? !!named(asked.get('start'))?.verified : asked.has('person') ? asked.has('proof') : asked.has('need') || asked.has('authorization');
}

function load(app, linked) {
  if (running[app]) return running[app];
  const frame = make('iframe', { title: NAMES[app], src: `${app}/?phone=1${linked ? '&link=1' : ''}${query ? '&' + query : ''}${app === front ? hash : ''}`, allow: 'camera; clipboard-read; clipboard-write; web-share; publickey-credentials-get; publickey-credentials-create' });
  const box = make('div', { className: 'app' }, frame, make('div', { className: 'launch' }, icon(app)));
  box.dataset.app = app;
  box.inert = true;
  $('apps').append(box);
  running[app] = { box, frame, ready: false, waiting: [] };
  return running[app];
}

const send = (app, message) => running[app].frame.contentWindow.postMessage({ phone: 1, ...message }, location.origin);

function deliver(app, link, sender) {
  const target = running[app];
  const message = { kind: 'link', link, from: sender };
  if (target.ready) send(app, message);
  else target.waiting.push(message);
}

function show(app, sender = null, focus = true) {
  const every = document.documentElement.classList.contains('every');
  for (const [name, { box }] of Object.entries(running)) {
    box.classList.toggle('under', name === front && name !== app);
    box.classList.toggle('front', name === app);
    box.inert = !every && name !== app;
  }
  $('home').inert = !!app;
  front = app;
  from = sender;
  $('phone').classList.toggle('returning', !!sender);
  $('back').hidden = !sender;
  $('back').textContent = sender ? `◂ ${NAMES[sender]}` : '';
  document.documentElement.dataset.front = app ?? '';
  for (const button of $('icons').children) button.classList.toggle('on', !!running[button.dataset.app]);
  // The keyboard goes to the app that is open, except when the page first loads.
  if (app && focus) running[app].frame.focus({ preventScroll: true });
  if (app) document.title = `${NAMES[app]} · Login and America on one phone`;
}

/** Opens an app, with a link if there is one. The way back is offered to whoever opened it, until they are returned to. */
function open(app, link, sender) {
  if (app === 'login' && link?.path === 'sign-in' && !installed) return offerClip(sender, link.params.from === 'accounts' ? 'Trump Accounts' : null, () => { installed = true; open(app, link, sender); });
  load(app, !!link);
  // The new app is placed off screen first, so it has somewhere to slide in from.
  void running[app].box.offsetWidth;
  if (link) deliver(app, link, sender);
  show(app, sender && sender !== app && from !== app ? sender : null);
}

function offerClip(sender, name, go) {
  const clip = $('clip');
  const shut = () => { clip.hidden = true; clip.replaceChildren(); };
  const yes = make('button', { className: 'go', type: 'button', textContent: 'Open', onclick() { shut(); go(); } });
  clip.replaceChildren(make('div', { role: 'dialog', tabIndex: -1, ariaModal: 'true', ariaLabel: 'Login App Clip' },
    make('header', {}, icon('login'), make('div', {}, make('h2', { textContent: 'Login' }), make('p', { textContent: `Check your ID once for ${name ?? (sender === 'irs' ? 'the IRS' : NAMES[sender] ?? 'this app')}` }))),
    yes,
    make('button', { className: 'no', type: 'button', textContent: 'Not now', onclick() { shut(); running[sender]?.frame.focus(); } }),
    make('footer', { textContent: 'App Clip · Part of the Login app, nothing to install' })));
  clip.hidden = false;
  clip.firstElementChild.focus({ preventScroll: true });
}

/** A notification over whichever app is open. A second one sits under the first, so neither is lost to the other. Opening one clears them all. */
function banner(app, text, link) {
  const label = `${NAMES[app]} now ${text}`;
  for (const old of [...$('banners').children]) if (old.firstElementChild.ariaLabel === label) old.remove();
  const box = make('div', { className: 'banner' });
  const shut = () => box.remove();
  const go = make('button', { className: 'open', type: 'button', ariaLabel: label, onclick() { $('banners').replaceChildren(); open(app, link, null); } },
    icon(app), make('span', { className: 'text' }, make('em', { textContent: 'now' }), make('b', { textContent: NAMES[app] }), make('p', { textContent: text })));
  box.append(go, make('button', { className: 'shut', type: 'button', ariaLabel: 'Dismiss notification', textContent: '×', onclick: shut }));
  $('banners').prepend(box);
  while ($('banners').children.length > 3) $('banners').lastElementChild.remove();
  let timer = setTimeout(shut, 10000);
  const hold = () => clearTimeout(timer);
  const release = () => { hold(); timer = setTimeout(shut, 10000); };
  for (const kind of ['focusin', 'pointerenter']) box.addEventListener(kind, hold);
  for (const kind of ['focusout', 'pointerleave']) box.addEventListener(kind, release);
}

function drop(keep) {
  for (const app of Object.keys(running)) {
    if (app === keep) continue;
    running[app].box.remove();
    delete running[app];
  }
  $('banners').replaceChildren();
}

function begin(search, app, link, focus = true) {
  drop(null);
  query = search;
  installed = knows(search);
  front = null;
  from = null;
  if (!app) return show(null);
  if (document.documentElement.classList.contains('every')) loadEvery();
  front = app;
  load(app, !!link);
  if (link) deliver(app, link, null);
  show(app, null, focus);
}

addEventListener('message', ({ source, origin, data }) => {
  const app = Object.keys(running).find((name) => running[name].frame.contentWindow === source);
  if (!app || origin !== location.origin || data?.phone !== 1) return;
  const target = running[app];
  if (data.kind === 'ready') {
    target.ready = true;
    target.box.classList.add('ready');
    for (const message of target.waiting.splice(0)) send(app, message);
  } else if (data.kind === 'open' && NAMES[data.to]) open(data.to, data.link, app);
  else if (data.kind === 'tell' && NAMES[data.to]) {
    // A message is worth starting America for, as a push would. The rest can wait until the app is next opened.
    if (!running[data.to] && data.link.path !== 'notice') return;
    load(data.to, false);
    deliver(data.to, data.link, app);
  } else if (data.kind === 'notify') banner(app, String(data.text), data.link);
  else if (data.kind === 'reset') {
    if (!data.stay) return begin(data.query, named(new URLSearchParams(data.query).get('start')).app);
    drop(app);
    query = data.query;
    hash = '';
    installed = knows(query);
    if (document.documentElement.classList.contains('every')) loadEvery();
    show(app);
  }
});

function loadEvery() {
  for (const app of ['irs', 'login', 'america']) load(app, false);
}

const flows = () => FLOWS.map(({ title, about, apps, query, front, link }) => make('button', { className: 'flow', type: 'button', onclick: () => begin(query, front ?? named(new URLSearchParams(query).get('start')).app, link) },
  make('i', {}, ...apps.map(icon)), make('span', {}, make('b', { textContent: title }), make('small', { textContent: about }))));
$('flows').append(...flows());
$('widget').lastElementChild.append(...flows());
for (const app of ['irs', 'login', 'america']) {
  const button = make('button', { type: 'button', onclick: () => open(app, null, null) }, icon(app), NAMES[app]);
  button.dataset.app = app;
  $('icons').append(button);
}
$('bar').onclick = () => show(null);
$('back').onclick = () => open(from, null, null);
$('all').onclick = () => {
  const every = document.documentElement.classList.toggle('every');
  $('all').ariaPressed = String(every);
  $('all').textContent = every ? 'Back to one phone' : 'See every app at once';
  if (every) loadEvery();
  show(front ?? (every ? 'irs' : null));
};
const tick = () => { $('clock').textContent = new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/ [AP]M/, ''); };
tick();
setInterval(tick, 10000);

/** Dark or light marks on the status bar and the home bar, whichever reads on what the open app shows there. */
function lightAt(y) {
  const doc = front && running[front]?.ready ? running[front].frame.contentDocument : null;
  for (let node = doc?.elementFromPoint(40, y < 0 ? doc.documentElement.clientHeight + y : y); node; node = node.parentElement) {
    const [r, g, b, a = 1] = (getComputedStyle(node).backgroundColor.match(/[\d.]+/g) ?? [0, 0, 0, 0]).map(Number);
    if (a > 0.5) return r * 0.3 + g * 0.59 + b * 0.11 > 150;
  }
  return front === 'irs';
}
setInterval(() => {
  $('phone').classList.toggle('light', lightAt(4));
  $('phone').classList.toggle('lightfoot', lightAt(-3));
}, 250);

{
  const asked = new URLSearchParams(location.search);
  hash = location.hash;
  const start = named(asked.get('start') ?? '');
  const app = NAMES[asked.get('front')] ? asked.get('front')
    : NAMES[asked.get('open')] ? asked.get('open')
    : asked.has('authorization') ? 'login'
    : start?.app ?? (asked.has('need') || hash.length > 1 ? 'america' : asked.has('start') ? 'irs' : null);
  begin(location.search.slice(1), app, undefined, false);
}

// For the browser checks: open an app the way its icon does.
window.openApp = (app) => open(app, null, null);
