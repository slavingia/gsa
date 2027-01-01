import type { Store } from './mine';

/** The browser harness keeps both in the browser. A phone keeps the keys in its keychain (store.ts). */
const at = (name: string) => `login-forms.${name}`;

const browser: Store = {
  get: async (name) => localStorage.getItem(at(name)),
  set: async (name, value) => localStorage.setItem(at(name), value),
  drop: async (name) => localStorage.removeItem(at(name)),
};

export const secrets = browser;
export const papers = browser;
