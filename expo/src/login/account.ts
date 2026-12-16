import { useSyncExternalStore } from 'react';

import type { Form, Page, Pages, Submit, Typed } from './pages';
import { pages } from './session';
import { ServerError } from './wire';

type State = { page: Page | null; turn: number; busy: boolean; error: string | null; resume: string | null; inPerson: string | null; advance: boolean; chat: string | null; kept: boolean; arriving: boolean; home: boolean };

let state: State = { page: null, turn: 0, busy: false, error: null, resume: null, inPerson: null, advance: false, chat: null, kept: false, arriving: false, home: false };
const listeners = new Set<() => void>();

function set(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

async function run(step: (to: Pages) => Promise<Page>) {
  if (!pages || state.busy) return null;
  set({ busy: true, error: null });
  try {
    const page = await step(pages);
    set({ page, turn: state.turn + 1, busy: false, chat: page.signedIn ? (page.chat ?? state.chat) : null, arriving: page.turns ? state.arriving || !state.home : false, home: page.signedIn && (state.home || !!page.turns) });
    return page;
  } catch (error) {
    set({ busy: false, error: error instanceof ServerError ? error.message : 'No connection. Try again.' });
    return null;
  }
}

export const open = (path: string) => run((to) => to.open(path));

export const send = (form: Form, typed: Typed, submit?: Submit, over?: Record<string, string>) => {
  set({ kept: false });
  return run((to) => to.send(form, typed, submit, over));
};

export const visit = (path: string) => {
  set({ kept: true });
  return run((to) => to.open(path));
};

export const arrived = () => set({ arriving: false });

export const fail = (error: string) => set({ error });

export const leaveFor = (resume: string | null) => set({ resume, inPerson: null, advance: false });

export const park = (resume: string, inPerson: string | null) => set({ resume, inPerson, advance: true, page: null, error: null });

export const forget = () => set({ page: null, error: null, resume: null, inPerson: null, advance: false, chat: null, kept: false, arriving: false, home: false });

export const account = () => state;

export const useAccount = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => state,
  );
