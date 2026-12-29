// What the IRS stand-in remembers while it is open: who America said this is, and what other apps have told it.
import { useSyncExternalStore } from 'react';

import { openApp, tellApp } from '../src/apps/phone';
import { newAsking } from '../src/store';

export type Session = { id: string; name: string; ended?: 'signout' | 'reported' | 'activity' };

type State = {
  asking: string | null;
  session: Session | null;
  refund: 'approved' | 'sending' | 'sent';
  letters: boolean;
};

let state: State = { asking: null, session: null, refund: 'approved', letters: false };
const listeners = new Set<() => void>();
const set = (next: Partial<State>) => {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
};
const get = () => state;

export const useIrs = () => useSyncExternalStore((l) => {
  listeners.add(l);
  return () => listeners.delete(l);
}, get, get);

export const signedInNow = () => !!state.session && !state.session.ended;

/** Login with America: asks America who this is. The answer counts only if it carries the same state back. */
export function loginWithAmerica() {
  const asking = newAsking();
  set({ asking });
  openApp('america', 'sign-in', { from: 'irs', state: asking });
}

export function signedIn(params: Record<string, string>) {
  if (!state.asking || params.state !== state.asking) return;
  set({ asking: null, ...(params.cancelled || !params.name ? {} : { session: { id: params.session, name: params.name } }) });
}

export function signOut() {
  if (!state.session || state.session.ended) return;
  set({ session: { ...state.session, ended: 'signout' } });
  tellApp('america', 'signed-out', { session: state.session.id });
}

/** America ended this session: the person said it was not them, or ended it in Activity. */
export function endedByAmerica(id: string, reason: string) {
  if (state.session?.id === id && !state.session.ended) set({ session: { ...state.session, ended: reason === 'reported' ? 'reported' : 'activity' } });
}

export function refundIs(status: string) {
  if (status === 'sending' || status === 'sent') set({ refund: status });
}

/** The person chose to hear from the IRS in America too. The first letter is about the refund that is waiting. */
export function sendLetters() {
  set({ letters: true });
  tellApp('america', 'notice', { id: 'refund' });
}
