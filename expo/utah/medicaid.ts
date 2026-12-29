// What the stand-in for Utah's Medicaid application remembers while it is open: what America shared about the person
// applying, and how far Utah's own steps have got. Those steps are acted. The status check is Utah's, with USCIS, and
// neither America nor this page says what came back.
import { useSyncExternalStore } from 'react';

import { openApp } from '../src/apps/phone';
import { newAsking, type Applied } from '../src/store';

const KNOWN: readonly Applied[] = ['name', 'born', 'passport', 'i94'];

export type Shared = { name: string; got: Applied[] };
type State = { asking: string | null; shared: Shared | null; answered: boolean };

let state: State = { asking: null, shared: null, answered: false };
const listeners = new Set<() => void>();
const set = (next: Partial<State>) => {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
};
const get = () => state;

export const useApplication = () => useSyncExternalStore((l) => {
  listeners.add(l);
  return () => listeners.delete(l);
}, get, get);

export function applyWithAmerica() {
  const asking = newAsking();
  set({ asking });
  openApp('america', 'apply', { state: asking });
}

/** America's answer. It counts once, for the question that is out. */
export function applied(params: Record<string, string>) {
  if (!state.asking || params.state !== state.asking) return;
  if (params.cancelled || !params.name) return set({ asking: null });
  const got = KNOWN.filter((id) => (params.got ?? '').split(',').includes(id));
  set({ asking: null, shared: { name: params.name, got } });
  // SAVE needs a name, a birth date and a number to look for. Without a number there is nothing to ask yet.
  if (got.includes('passport')) setTimeout(() => set({ answered: true }), 3200);
}
