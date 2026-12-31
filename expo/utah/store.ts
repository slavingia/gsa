// What the stand-in for Utah's unemployment page remembers while it is open: whether the person filing has proved who
// they are, and with what. Utah is the issuer of the credential and here it is the verifier too, so the page checks
// Utah's own signature on what America shows it. It asks nobody else.
import { useSyncExternalStore } from 'react';

import { openApp } from '../src/apps/phone';
import { b64u, unb64u } from '../src/online/b64';
import { newAsking } from '../src/store';
import { checkProof, deskBytes, deskCode, type Desk } from '../src/verifier/bundle';
import { CLAIMS } from '../src/verifier/programs';

/** `state` is Utah's own credential, checked. `name` is a name America verified with no Utah credential behind it. */
export type Checked = { name: string; by: 'state' | 'name' };
type State = { asking: { state: string; desk: Desk } | null; checked: Checked | null; failed: boolean };

let state: State = { asking: null, checked: null, failed: false };
const seen = new Set<string>();
const listeners = new Set<() => void>();
const set = (next: Partial<State>) => {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
};
const get = () => state;

export const useClaim = () => useSyncExternalStore((l) => {
  listeners.add(l);
  return () => listeners.delete(l);
}, get, get);

/** Asks America who is filing. Each time has a state of its own and a new challenge for the credential to answer. */
export function verifyWithAmerica() {
  const asking = { state: newAsking(), desk: deskCode(CLAIMS) };
  set({ asking, failed: false });
  openApp('america', 'verify', { state: asking.state, desk: b64u(deskBytes(asking.desk)) });
}

/** America's answer. It counts once, for the question that is out, and Utah's credential only if its signature checks. */
export function verified(params: Record<string, string>) {
  const { asking } = state;
  if (!asking || params.state !== asking.state) return;
  if (params.cancelled || !params.name) return set({ asking: null });
  if (!params.proof) return set({ asking: null, checked: { name: params.name, by: 'name' } });
  let ok = false;
  try {
    const result = checkProof(unb64u(params.proof), { desk: asking.desk, seen, office: CLAIMS });
    ok = result.ok && result.fresh && result.program.id === 'unemployment';
  } catch {}
  set(ok ? { asking: null, checked: { name: params.name, by: 'state' } } : { asking: null, failed: true });
}

/** Starts the question over, for a page that must not lean on an earlier answer. */
export const forget = () => set({ asking: null, checked: null, failed: false });
