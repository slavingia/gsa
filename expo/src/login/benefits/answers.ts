import { useSyncExternalStore } from 'react';

import type { Answer, Answers, EventId } from './finder';

type State = { event: EventId | null; section: number; benefit: string | null; answers: Answers; passport: string[]; acted: boolean; origin: string; resets: number };

const EMPTY: State = { event: null, section: 0, benefit: null, answers: {}, passport: [], acted: false, origin: '/', resets: 0 };

let state: State = EMPTY;
const listeners = new Set<() => void>();

function set(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

export const finder = () => state;

export const enter = (origin: string) => set({ origin, event: null, section: 0, benefit: null });

export const choose = (event: EventId) => set({ event, section: 0, benefit: null });

export const turn = (section: number) => set({ section });

export const look = (benefit: string | null) => set({ benefit });

export function answer(key: string, value: Answer | undefined) {
  const answers = { ...state.answers };
  if (value === undefined) delete answers[key];
  else answers[key] = value;
  set({ answers, passport: state.passport.filter((held) => held !== key) });
}

export function remember(facts: Answers, acted: boolean) {
  const answers = { ...state.answers };
  const passport = new Set(state.passport);
  for (const [key, value] of Object.entries(facts)) {
    if (value === undefined) continue;
    answers[key] = value;
    passport.add(key);
  }
  set({ answers, passport: [...passport], acted });
}

export const clear = () => set({ answers: {}, passport: [], acted: false, section: 0, benefit: null, resets: state.resets + 1 });

export const useFinder = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => state,
  );
