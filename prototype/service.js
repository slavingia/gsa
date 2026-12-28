// The sign-in service's side of approving a sign-in from a phone, for one browser. The page that plays the computer
// (computer.js) keeps one of these. It has no screen and no network, so its rules can be tested by themselves.
//
// The rules are NIST's for a phone that approves a sign-in somewhere else (SP 800-63B-4, section 3.1.3): the secret
// is shown where the person is signing in and comes back from the phone, an approval alone is never enough, a secret
// works once and for ten minutes, wrong ones are counted, and alerts are limited.

/** A request is good for ten minutes. */
export const LASTS = 600000;
/** Alerts for one request. */
export const SENDS = 3;
/** Alerts since the person last signed in. After that the request still waits in the app, with no alert. */
export const UNANSWERED = 5;
/** Wrong secrets before a request is thrown away. */
export const TRIES = 3;
/** How the code on the computer's screen starts: a link only the America app opens. */
export const CODE = 'america-concept://approve?';

const token = (bytes) => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(bytes)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export function Service({ now = () => Date.now(), random = token } = {}) {
  let request = null;
  let alerts = 0;
  const live = () => !!request && now() < request.made + LASTS;

  return {
    /** The request that is waiting, for the page to draw: when it was made and how many alerts it has had. */
    get waiting() { return live() ? { id: request.id, made: request.made, sends: request.sends } : null; },
    /** Whether one more alert may go to the phone for the waiting request. */
    get mayAlert() { return live() && request.sends < SENDS && alerts < UNANSWERED; },
    /** A new request for this browser. The one before it stops counting. */
    ask() {
      request = { id: random(9), secret: random(16), made: now(), sends: 0, tries: 0 };
      return request.id;
    },
    /** Counts one alert, if one may go. What an alert carries is the request's name and when it ends, never the secret. */
    alert() {
      if (!this.mayAlert) return null;
      request.sends += 1;
      alerts += 1;
      return { request: request.id, until: String(request.made + LASTS) };
    },
    /** What the code on the screen says. The secret is 128 bits, and it is shown nowhere else. */
    code() { return live() ? `${CODE}${new URLSearchParams({ r: request.id, s: request.secret })}` : null; },
    /** The person gave up on the computer. Returns the request the phone should stop showing. */
    cancel() {
      const id = request?.id ?? null;
      request = null;
      return id;
    },
    /**
     * The phone's answer. `says` goes back to the phone, and `then` is what the browser does: `in`, `stopped`,
     * `expired`, `cancelled`, or nothing.
     */
    answer(path, params) {
      const id = String(params?.request ?? '');
      if (!request || id !== request.id) return { says: ['refused', { request: id, why: 'gone' }], then: null };
      if (!live()) {
        request = null;
        return { says: ['ran-out', { request: id }], then: 'expired' };
      }
      if (path === 'deny') {
        request = null;
        return { says: ['stopped', { request: id }], then: 'stopped' };
      }
      if (path !== 'approve') return { says: null, then: null };
      if (typeof params.secret !== 'string' || params.secret !== request.secret) {
        request.tries += 1;
        const over = request.tries >= TRIES;
        if (over) request = null;
        return { says: ['refused', { request: id, why: over ? 'gone' : 'code' }], then: over ? 'cancelled' : null };
      }
      request = null;
      alerts = 0;
      return { says: ['approved', { request: id, session: random(6) }], then: 'in' };
    },
    /** The clock ran out with nobody answering. Returns the request the phone should stop showing. */
    expire() {
      if (!request || live()) return null;
      const id = request.id;
      request = null;
      return id;
    },
    /** A sign-in with the passkey on the computer. It ends any request and starts the count of alerts again. */
    passed() {
      request = null;
      alerts = 0;
      return random(6);
    },
  };
}
