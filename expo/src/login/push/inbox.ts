import { useSyncExternalStore } from 'react';

import type { Item, Notice } from './contract';

type State = { notice: Notice | null; locked: boolean; list: Item[] | null; problem: 'network' | 'signed_out' | null; busy: boolean; returning: boolean };

const START: State = { notice: null, locked: false, list: null, problem: null, busy: false, returning: false };

let state: State = START;
const listeners = new Set<() => void>();

export function set(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

export const inbox = () => state;

export const expect = (notice: Notice) => set({ notice, locked: true, list: null, problem: null });

export const browse = () => set({ notice: null, locked: false, list: null, problem: null });

export const unlocked = () => set({ locked: false });

export const comeBack = (returning: boolean) => set({ returning });

export const over = () => set({ problem: 'signed_out', list: null });

export const useInbox = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => state,
  );
