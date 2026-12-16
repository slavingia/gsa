import { useSyncExternalStore } from 'react';

import type { Form, Page, Pages, Submit, Typed } from './pages';
import { pages } from './session';
import { ServerError } from './wire';

type State = { page: Page | null; turn: number; busy: boolean; error: string | null; resume: string | null };

let state: State = { page: null, turn: 0, busy: false, error: null, resume: null };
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
    set({ page, turn: state.turn + 1, busy: false });
    return page;
  } catch (error) {
    set({ busy: false, error: error instanceof ServerError ? error.message : 'No connection. Try again.' });
    return null;
  }
}

export const open = (path: string) => run((to) => to.open(path));

export const send = (form: Form, typed: Typed, submit?: Submit, over?: Record<string, string>) => run((to) => to.send(form, typed, submit, over));

export const fail = (error: string) => set({ error });

export const leaveFor = (resume: string | null) => set({ resume });

export const park = (resume: string) => set({ resume, page: null, error: null });

export const forget = () => set({ page: null, error: null, resume: null });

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
