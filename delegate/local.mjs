// The whole service inside a page, for a static host where nothing runs.
// Its state and its keys are kept in this browser's storage, so the pages share them and a reload keeps them.
// Nothing leaves the page: no request is made to anyone.

import { webCrypto } from './crypto.web.mjs';
import { AGENCIES } from './forms.mjs';
import { b64u, checkText, makeSigningKey, signText } from './keys.mjs';
import { answer, routesOf, seed } from './routes.mjs';
import { Service } from './service.mjs';

const KEYS = 'delegate:keys';
const STATE = 'delegate:state';

/** Storage that forgets, for a browser that will not let a page keep anything. The pages then share nothing between them. */
function forgetful() {
  const kept = new Map();
  return { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => void kept.set(key, value), removeItem: (key) => void kept.delete(key) };
}

/** A browser can refuse a page its storage by throwing the moment the page reaches for it. */
function own() {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

function usable(storage) {
  try {
    storage.setItem('delegate:probe', '1');
    storage.removeItem('delegate:probe');
    return true;
  } catch {
    return false;
  }
}

/**
 * Returns `fetcher`, which answers what `fetch` would have asked a running service, and `reset`, which forgets everything.
 * `storage` and `locks` are the browser's own unless a test hands in others.
 */
export async function localService({ storage = own(), locks = globalThis.navigator?.locks, now = Date.now } = {}) {
  const forgets = !storage || !usable(storage);
  const kept = forgets ? forgetful() : storage;
  // One request at a time, across every tab that shares the storage, so two pages cannot write over each other.
  let line = Promise.resolve();
  const exclusive = locks?.request ? (run) => locks.request('delegate', run) : (run) => (line = line.then(run, run));
  let built = null;
  let seen = null;
  let keys, service, routes;

  async function ready() {
    let stored = kept.getItem(KEYS);
    if (!stored) {
      const made = { secret: b64u(globalThis.crypto.getRandomValues(new Uint8Array(32))), login: await makeSigningKey(), agencies: {} };
      for (const a of AGENCIES) made.agencies[a.id] = await makeSigningKey();
      stored = JSON.stringify(made);
      kept.setItem(KEYS, stored);
      kept.removeItem(STATE);
    }
    if (stored !== built) {
      // The first request, or another tab started over since the last one.
      keys = JSON.parse(stored);
      service = new Service({ keys: Object.fromEntries(Object.entries(keys.agencies).map(([id, k]) => [id, k.jwk])), signing: keys.login, secret: keys.secret, crypto: webCrypto(), now });
      routes = routesOf({ service, keys, demo: true });
      built = stored;
      seen = null;
    }
    const state = kept.getItem(STATE);
    if (state === null) seed(service);
    else if (state !== seen) service.restore(JSON.parse(state));
    seen = state;
  }

  function keep() {
    const state = JSON.stringify(service.snapshot());
    if (state !== seen) kept.setItem(STATE, state);
    seen = state;
  }

  /** Signs what the service could only hand out unsigned. */
  async function signed(value) {
    if (Array.isArray(value)) return Promise.all(value.map(signed));
    if (!value || typeof value !== 'object') return value;
    if (typeof value.unsigned === 'string' && Object.keys(value).length === 1) return `${value.unsigned}.${await signText(value.unsigned, keys.login.privateJwk)}`;
    return Object.fromEntries(await Promise.all(Object.entries(value).map(async ([key, inner]) => [key, await signed(inner)])));
  }

  const fetcher = (url, { method = 'GET', headers = {}, body } = {}) => exclusive(async () => {
    await ready();
    const at = new URL(url, 'https://login.invalid');
    const said = await answer(routes, service, {
      method,
      path: at.pathname,
      query: at.searchParams,
      authorization: headers.authorization,
      body: body === undefined ? undefined : JSON.parse(body),
      // The service reads the assertion, Web Crypto checks its signature, and the service decides the rest.
      agency: async (header) => {
        const presented = service.presented(header);
        return service.admit(presented, await checkText(presented.data, presented.signature, presented.agency.key));
      },
    });
    // As it would arrive over the network: signed, and with nothing in it that JSON cannot carry.
    const sent = JSON.parse(JSON.stringify(await signed(said.body)));
    keep();
    return { ok: said.status < 400, status: said.status, json: async () => sent, headers: { get: (name) => (name.toLowerCase() === 'retry-after' && said.retry ? String(said.retry) : null) } };
  });

  const reset = () => exclusive(async () => {
    kept.removeItem(KEYS);
    kept.removeItem(STATE);
  });

  return { fetcher, reset, forgets };
}
