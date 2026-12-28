// A computer on the desk beside the phone, in plain HTML: a browser window at the IRS's website, with America's
// sign-in pages in it. It draws what that browser shows and keeps the sign-in service's side of the request
// (service.js). The phone page lends it a line to the America app and the phone's alerts. Nothing here reaches a
// server, and none of it is IRS.gov or any real government site.
import encodeQR from './qr.js';
import { LASTS, Service } from './service.js';

const make = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((child) => child !== null));
  return node;
};
// A time stays in one piece when a line breaks: "6:18 PM", never "PM" by itself.
const clock = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/\s/g, '\u00a0');
const mark = (name, alt, height) => make('img', { src: `${name}.png`, alt, height });
// America's mark, as in the app: the flag first, then the name in the serif. The name is real text, so it is read.
const america = () => [make('img', { className: 'flag', src: 'flag.svg', alt: '' }), make('b', { className: 'america', textContent: 'America' })];
const SITES = { irs: { host: 'irs.gov', name: 'the IRS' } };

/**
 * @param root the section the window is drawn in
 * @param phone what the phone page lends: `tell` reaches the America app quietly, as its own service would, `alert`
 * puts a notification on the phone, and `changed` says this screen shows something new
 */
export function Computer(root, phone) {
  const site = root.querySelector('.site');
  const address = root.querySelector('.address span');
  let service = Service();
  let who = null;
  let view = 'irs';
  let session = null;
  let ended = null;
  let alerted = true;
  let timer;

  function go(next) {
    const here = root.contains(document.activeElement);
    view = next;
    draw();
    // A page that changed under the person's hands starts again at its heading. One the phone changed leaves the keyboard where it is.
    if (here) site.querySelector('h1')?.focus({ preventScroll: true });
    site.scrollTop = 0;
    phone.changed(view);
  }
  const button = (className, label, onclick) => make('button', { className, type: 'button', textContent: label, onclick });

  /** One alert to the phone, if one may go. It names the request and never carries the secret. */
  function alert() {
    const sent = service.alert();
    alerted = !!sent;
    if (sent) phone.alert(`Is this you signing in to ${SITES[who.site].name}?`, { path: 'approve', params: { request: sent.request } });
  }

  function ask() {
    clearTimeout(timer);
    const request = service.ask();
    timer = setTimeout(ranOut, LASTS);
    // The app learns of the request whether or not an alert goes with it, so it is there when the app is opened by hand.
    phone.tell({ path: 'asked', params: { request, site: who.site, browser: who.browser, near: who.near, until: String(service.waiting.made + LASTS) } });
    alert();
    go('wait');
  }

  function ranOut() {
    const request = service.expire();
    if (!request) return;
    phone.tell({ path: 'ran-out', params: { request } });
    if (view === 'wait') go('expired');
  }

  function cancel() {
    clearTimeout(timer);
    const request = service.cancel();
    if (request) phone.tell({ path: 'withdrawn', params: { request } });
    go('irs');
  }

  function signOut(by) {
    if (!session) return;
    if (by === 'here') phone.tell({ path: 'signed-out-there', params: { session: session.id } });
    session = null;
    ended = by;
    go('irs');
  }

  function passkey() {
    clearTimeout(timer);
    session = { id: service.passed(), how: 'passkey', at: Date.now() };
    ended = null;
    phone.tell({ path: 'signed-in-there', params: { session: session.id, site: who.site, browser: who.browser, near: who.near } });
    go('in');
  }

  /** What the America app says to its sign-in service. Only an answer to the request on this screen counts, and only once. */
  function heard({ path, params }) {
    if (!who) return phone.tell({ path: 'refused', params: { request: String(params?.request ?? ''), why: 'gone' } });
    if (path === 'end') {
      if (session && params?.session === session.id) signOut('phone');
      return;
    }
    const { says, then } = service.answer(path, params);
    if (then === 'in') {
      session = { id: says[1].session, how: 'phone', at: Date.now() };
      ended = null;
    }
    if (says) phone.tell({ path: says[0], params: says[1] });
    if (!then) return;
    clearTimeout(timer);
    go(then);
  }

  /** Browser harness: what a camera pointed at this screen would see. It is the picture of the code and nothing else. */
  function shown() {
    const canvas = who && view === 'wait' ? site.querySelector('canvas') : null;
    return canvas ? canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height) : null;
  }

  function code() {
    const rows = encodeQR(service.code(), 'raw', { ecc: 'medium', border: 4 });
    const scale = 4;
    const canvas = make('canvas', { width: rows.length * scale, height: rows.length * scale, role: 'img', ariaLabel: 'A code for the America app to read' });
    const paint = canvas.getContext('2d', { willReadFrequently: true });
    paint.fillStyle = '#fff';
    paint.fillRect(0, 0, canvas.width, canvas.height);
    paint.fillStyle = '#000';
    rows.forEach((row, y) => row.forEach((dark, x) => dark && paint.fillRect(x * scale, y * scale, scale, scale)));
    return canvas;
  }

  const irsBar = (signedIn) => make('header', { className: 'irs-bar' }, mark('irs-mark', 'IRS', 30),
    signedIn ? button('plain', 'Sign out', () => signOut('here')) : make('span', { textContent: 'Individual Online Account' }));
  const loginBar = () => make('header', { className: 'lg-bar' }, ...america(), make('i'), mark('irs-blue', 'IRS', 24));
  const page = (...children) => make('div', { className: 'page' }, ...children);
  const title = (text) => make('h1', { tabIndex: -1, textContent: text });
  const text = (className, words) => make('p', { className, textContent: words });

  const VIEWS = {
    irs: () => [irsBar(false), page(
      ended ? make('div', { className: `said ${ended}`, role: 'status' },
        make('b', { textContent: ended === 'phone' ? 'Signed out from your phone' : 'You’re signed out' }),
        ended === 'phone' ? make('span', { textContent: 'This session was ended in the America app.' }) : null) : null,
      title('Sign in to your account'),
      text('lead', 'View your balance, check your refund status and get your tax records.'),
      // America's own button, the same on every agency's page: the words, then the flag and the name.
      make('button', { className: 'am-go', type: 'button', ariaLabel: 'Login with America', onclick: () => { ended = null; go('choose'); } }, make('span', { textContent: 'Login with' }), ...america()),
    ), make('footer', { className: 'irs-foot', textContent: 'Internal Revenue Service' })],

    choose: () => [loginBar(), page(
      title('Sign in to the IRS'),
      make('div', { className: 'who' }, make('span', { ariaHidden: 'true', textContent: who.initials }), make('div', {}, make('b', { textContent: who.name }), make('small', { textContent: 'This browser remembers your account.' }))),
      button('lg-go', 'Approve on my phone', ask),
      button('lg-alt', 'Use a passkey on this computer', () => go('passkey')),
      text('fine', 'No password and no texted code. Your phone asks, you look at it, and you point it at a code on this screen.'),
      button('link', 'Cancel', () => go('irs')),
    )],

    wait: () => [loginBar(), page(
      title('Check your phone'),
      text('lead', alerted ? 'We sent a request to the America app on your phone.' : 'Open the America app on your phone. The request is waiting in it.'),
      make('div', { className: 'pair' },
        make('ol', {}, make('li', { textContent: alerted ? 'Open the alert from America.' : 'Open America and answer the request.' }), make('li', { textContent: 'Look at your phone.' }), make('li', { textContent: 'Point it at this code.' })),
        make('figure', {}, code(), make('figcaption', { textContent: `Works once, until ${clock(service.waiting.made + LASTS)}.` }))),
      service.mayAlert ? make('p', { className: 'fine' }, 'No alert on your phone? ', button('link', 'Send it again', () => { alert(); draw(); (site.querySelector('.fine .link') ?? site.querySelector('h1')).focus({ preventScroll: true }); }))
        : text('fine', alerted ? 'No alert on your phone? Open America there. The request is waiting in it.' : 'We have stopped sending alerts for now, because several went by with no sign-in.'),
      button('link', 'Cancel', cancel),
    )],

    passkey: () => [loginBar(), page(
      title('Use your passkey'),
      text('lead', `This computer has a passkey for ${who.name}. A passkey answers only the real site, so a copy of this page can’t use it.`),
      make('div', { className: 'touch', ariaHidden: 'true' }),
      button('lg-go', 'Continue with a fingerprint', passkey),
      text('harness', 'Browser harness: the computer’s fingerprint check is acted.'),
      button('link', 'Back', () => go('choose')),
    )],

    stopped: () => [loginBar(), page(
      title('Sign-in stopped'),
      text('lead', 'You answered No on your phone, so this browser was not signed in.'),
      button('lg-go', 'Back to the IRS', () => go('irs')),
    )],

    expired: () => [loginBar(), page(
      title('That code ran out'),
      text('lead', 'A code lasts 10 minutes and works once.'),
      button('lg-go', 'Get a new code', ask),
      button('link', 'Cancel', () => go('irs')),
    )],

    cancelled: () => [loginBar(), page(
      title('That request is over'),
      text('lead', 'The wrong code was sent for it too many times.'),
      button('lg-go', 'Get a new code', ask),
      button('link', 'Cancel', () => go('irs')),
    )],

    in: () => [irsBar(true), make('nav', { className: 'irs-nav', ariaLabel: 'Account' }, make('b', { textContent: 'Account Home' })), page(
      title(`Welcome, ${who.name}`),
      text('under', 'Individual Online Account'),
      make('div', { className: 'said ok', role: 'status' }, make('b', { textContent: 'Signed in with America' }),
        make('span', { textContent: session.how === 'phone' ? `Approved on your phone at ${clock(session.at)}.` : `With the passkey on this computer at ${clock(session.at)}.` })),
      make('div', { className: 'box' }, make('h2', { textContent: 'Account balance' }), make('p', {}, make('span', { textContent: 'Total amount owed' }), make('b', { textContent: '$0.00' }))),
    )],
  };

  function draw() {
    const login = view !== 'irs' && view !== 'in';
    site.className = `site ${login ? 'lg' : view === 'in' ? 'irs gray' : 'irs'}`;
    site.dataset.view = view;
    address.textContent = login ? 'america.gov' : SITES[who.site].host;
    // The pages are drawn to be recognized, so each one says what it is not.
    site.replaceChildren(...VIEWS[view](), text('not', 'Design concept. Not IRS.gov, America.gov, Login.gov or any government site. Sample data.'));
  }

  return {
    heard,
    shown,
    /** Puts a computer on the desk, at the sign-in page of the site the start names. */
    begin(start) {
      clearTimeout(timer);
      service = Service();
      who = start;
      view = 'irs';
      session = null;
      ended = null;
      alerted = true;
      draw();
    },
    end() {
      clearTimeout(timer);
      who = null;
      site.replaceChildren();
    },
  };
}
