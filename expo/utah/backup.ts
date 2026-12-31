// What Utah's stand-in remembers about the day its main claim system is down: which page is up, what the person put on
// the backup form, and the receipt they got. The form is the state's own. America only says who is filing, and only if
// the person asks it to. The form never asks for a Social Security number or a bank account, because it does not need
// them to hold a date.
import { useSyncExternalStore } from 'react';

import { newAsking } from '../src/store';
import { forget } from './store';

/** `form`: the main system is down and the backup form is up. `filed`: it took a claim. `gate`: the main system is back, behind a sign-in. */
export type Stage = 'open' | 'form' | 'filed' | 'gate';
export type Answers = { employer: string; last: string; why: string };
export type Receipt = Answers & { at: Date; code: string; name: string | null };
type State = { stage: Stage; unchecked: boolean; receipt: Receipt | null; account: 'ask' | 'kept' | 'removed' };

const fresh: State = { stage: 'open', unchecked: false, receipt: null, account: 'ask' };
let state = fresh;
const listeners = new Set<() => void>();
const set = (next: Partial<State>) => {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
};
const get = () => state;

export const useBackup = () => useSyncExternalStore((l) => {
  listeners.add(l);
  return () => listeners.delete(l);
}, get, get);

/** The main system goes down. The backup form knows nothing the main one did, so nobody is signed in to it. */
export function goDown() {
  forget();
  set({ ...fresh, stage: 'form' });
}

/** Files without proving who you are. The claim is marked, and the state checks it before anything else happens. */
export const skipCheck = () => set({ unchecked: true });

export function file(answers: Answers, name: string | null) {
  const code = newAsking().replace(/[^a-z0-9]/gi, '').slice(0, 8).toUpperCase();
  set({ stage: 'filed', receipt: { ...answers, at: new Date(), code: `${code.slice(0, 4)}-${code.slice(4)}`, name } });
}

/** The main system is back. Everybody proves who they are again before it opens, however they filed. */
export function comeBack() {
  forget();
  set({ stage: 'gate' });
}

export const keepAccount = () => set({ account: 'kept' });
export const removeAccount = () => set({ account: 'removed' });
export const toClaim = () => set({ stage: 'open' });
