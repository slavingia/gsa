// A page that stands in for the phone. Each app is a separate build in its own frame, and all of them keep running.
// What a phone does between apps happens here: opening a link, the App Clip card, a banner, the way back.
// The apps' side of it is src/apps/phone.ts. One start puts a computer on the desk beside the phone: computer.js.
import { Computer } from './computer.js';

const NAMES = { america: 'America', irs: 'IRS' };
const FLOWS = [
  { title: 'Open America for the first time', about: 'A wallet ID or a passport, and you’re in.', apps: ['america'], query: 'start=america' },
  { title: 'Login with America at the IRS', about: 'The first time. America checks an ID.', apps: ['irs', 'america'], query: 'start=first' },
  { title: 'Sign in to the IRS again', about: 'Just a look at the phone.', apps: ['irs', 'america'], query: 'start=verified', front: 'irs' },
  { title: 'America asks the IRS', about: 'One yes or no about income.', apps: ['america', 'irs'], query: 'start=home', front: 'america', link: { path: 'income-request', params: {} } },
  { title: 'The IRS reaches you in America', about: 'Sign in, then turn on IRS letters.', apps: ['irs', 'america'], query: 'start=home', front: 'irs' },
  { title: 'Sign in on a computer', about: 'Your phone asks. Point it at a code.', apps: ['irs', 'america'], query: 'start=computer', home: true },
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
let lowering;
const root = document.documentElement;
const small = matchMedia('(max-width: 979px)');
/** While the phone lies under the computer, nothing on it can be reached but its alerts and the way to pick it up. */
function rest() {
  const lying = root.classList.contains('down');
  for (const id of ['apps', 'bar', 'back']) $(id).inert = lying;
  $('home').inert = lying || !!front;
}
/** Puts the phone down so the computer shows, or picks it up. Where there is room for both, it stays up. */
function lower(down) {
  clearTimeout(lowering);
  root.classList.toggle('down', down && small.matches && root.classList.contains('desk'));
  rest();
}
small.addEventListener('change', () => lower(!front));

// The computer talks to the America app the way America's own sign-in service would: quietly, starting the app if it
// has to, as a push does. Its alert is a notification from America.
const computer = Computer($('computer'), {
  tell(link) {
    load('america', true);
    deliver('america', link, 'service');
  },
  alert: (text, link) => banner('america', text, link),
  // When the computer shows something new and the phone is covering it, the phone is put down after a moment.
  changed() {
    clearTimeout(lowering);
    if (front) lowering = setTimeout(() => lower(true), 1600);
  },
});

/** Puts the computer on the desk for a start that has one, and takes it away for one that has not. */
function desk(search) {
  const start = named(new URLSearchParams(search).get('start') ?? '');
  root.classList.toggle('desk', !!start?.computer);
  if (!start?.computer) {
    lower(false);
    return computer.end();
  }
  root.classList.remove('every');
  $('all').ariaPressed = 'false';
  $('all').textContent = 'See both apps at once';
  computer.begin(start.computer);
}

/** Whether America has been on this phone before. If not, the first sign-in from another app offers its App Clip. */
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
  // An app hears when it goes behind another and when it comes to the front again, as a phone tells it.
  for (const [name, target] of Object.entries(running)) {
    const now = name === app;
    if (target.front === now) continue;
    target.front = now;
    if (target.ready) send(name, { kind: 'front', front: now });
  }
  front = app;
  from = sender;
  $('phone').classList.toggle('returning', !!sender);
  $('back').hidden = !sender;
  $('back').textContent = sender ? `◂ ${NAMES[sender]}` : '';
  document.documentElement.dataset.front = app ?? '';
  for (const button of $('icons').children) button.classList.toggle('on', !!running[button.dataset.app]);
  // The keyboard goes to the app that is open, except when the page first loads.
  if (app && focus) running[app].frame.focus({ preventScroll: true });
  // An app that opens is looked at, so the phone is picked up.
  if (app) lower(false);
  else rest();
  if (app) document.title = `${NAMES[app]} · America on one phone`;
}

/** Opens an app, with a link if there is one. The way back is offered to whoever opened it, until they are returned to. */
function open(app, link, sender) {
  if (app === 'america' && link?.path === 'sign-in' && !installed) return offerClip(sender, () => { installed = true; open(app, link, sender); });
  // America opened for any other reason is the app itself, so it is on this phone and nothing offers its clip after that.
  if (app === 'america') installed = true;
  load(app, !!link);
  // The new app is placed off screen first, so it has somewhere to slide in from.
  void running[app].box.offsetWidth;
  if (link) deliver(app, link, sender);
  show(app, sender && sender !== app && from !== app ? sender : null);
}

function offerClip(sender, go) {
  const clip = $('clip');
  const shut = () => { clip.hidden = true; clip.replaceChildren(); };
  const yes = make('button', { className: 'go', type: 'button', textContent: 'Open', onclick() { shut(); go(); } });
  clip.replaceChildren(make('div', { role: 'dialog', tabIndex: -1, ariaModal: 'true', ariaLabel: 'America App Clip' },
    make('header', {}, icon('america'), make('div', {}, make('h2', { textContent: 'America' }), make('p', { textContent: `Check your ID once for ${sender === 'irs' ? 'the IRS' : NAMES[sender] ?? 'this app'}` }))),
    yes,
    make('button', { className: 'no', type: 'button', textContent: 'Not now', onclick() { shut(); running[sender]?.frame.focus(); } }),
    make('footer', { textContent: 'App Clip · Part of the America app, nothing to install' })));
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
  desk(search);
  lower(!app);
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
  // Only America speaks to its sign-in service, and only America's camera is shown the computer's screen.
  else if (data.kind === 'service' && app === 'america') computer.heard(data.link);
  else if (data.kind === 'camera' && app === 'america') send('america', { kind: 'seen', image: computer.shown() });
  else if (data.kind === 'reset') {
    const start = named(new URLSearchParams(data.query).get('start'));
    // A start with a computer begins on the computer, with the phone put down and nothing open on it.
    if (start?.computer) return begin(data.query, null);
    if (!data.stay) return begin(data.query, start.app);
    drop(app);
    query = data.query;
    hash = '';
    installed = knows(query);
    desk(query);
    if (document.documentElement.classList.contains('every')) loadEvery();
    show(app);
  }
});

function loadEvery() {
  for (const app of ['america', 'irs']) load(app, false);
}

const flows = () => FLOWS.map(({ title, about, apps, query, front, link, home }) => make('button', { className: 'flow', type: 'button', onclick: () => begin(query, home ? null : front ?? named(new URLSearchParams(query).get('start')).app, link) },
  make('i', {}, ...apps.map(icon)), make('span', {}, make('b', { textContent: title }), make('small', { textContent: about }))));
$('flows').append(...flows());
$('widget').lastElementChild.append(...flows());
for (const app of ['america', 'irs']) {
  const button = make('button', { type: 'button', onclick: () => open(app, null, null) }, icon(app), NAMES[app]);
  button.dataset.app = app;
  $('icons').append(button);
}
$('bar').onclick = () => show(null);
$('lift').onclick = () => lower(false);
$('desk').onclick = () => lower(true);
$('leave').onclick = () => begin('', null);
$('back').onclick = () => open(from, null, null);
$('all').onclick = () => {
  const every = document.documentElement.classList.toggle('every');
  $('all').ariaPressed = String(every);
  $('all').textContent = every ? 'Back to one phone' : 'See both apps at once';
  if (every) loadEvery();
  show(front ?? (every ? 'america' : null));
};
const tick = () => { $('clock').textContent = new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/ [AP]M/, ''); };
tick();
setInterval(tick, 1000);

/** Dark or light marks on the status bar and the home bar, whichever reads on what the open app shows there. */
function lightAt(y) {
  const doc = front && running[front]?.ready ? running[front].frame.contentDocument : null;
  for (let node = doc?.elementFromPoint(40, y < 0 ? doc.documentElement.clientHeight + y : y); node; node = node.parentElement) {
    const [r, g, b, a = 1] = (getComputedStyle(node).backgroundColor.match(/[\d.]+/g) ?? [0, 0, 0, 0]).map(Number);
    if (a > 0.5) return r * 0.3 + g * 0.59 + b * 0.11 > 150;
  }
  // Until an app has drawn, both are taken for what they open on: a pale page.
  return !!front;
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
    : asked.has('authorization') ? 'america'
    // A start with a computer begins there, with the phone on its home screen.
    : start?.computer ? null
    : start?.app ?? (asked.has('need') || hash.length > 1 ? 'america' : asked.has('start') ? 'irs' : null);
  begin(location.search.slice(1), app, undefined, false);
}

// For the browser checks: open an app the way its icon does.
window.openApp = (app) => open(app, null, null);
