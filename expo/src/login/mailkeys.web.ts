import type { Keep, Saved } from './messages';

const NAME = 'login-mail';

export const mailKeys: Keep = {
  async load() {
    try {
      return JSON.parse(sessionStorage.getItem(NAME) ?? 'null') as Saved | null;
    } catch {
      return null;
    }
  },
  save(saved) {
    try {
      if (saved) sessionStorage.setItem(NAME, JSON.stringify(saved));
      else sessionStorage.removeItem(NAME);
    } catch {
      return;
    }
  },
};
