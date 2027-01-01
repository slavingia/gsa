// The agency's side of a form that is only a type, acted inside each stand-in: what it published and what came back.
import { useSyncExternalStore } from 'react';

import { tellApp } from '../apps/phone';
import type { Parcel } from './form';
import { openForm, type AgencyId, type Sent } from './typed';
import { readForm } from './schema';
import type { Answers, Form } from './types';

type Got = Sent & { id: string; at: number; form: Form; answers: Answers };
type State = { source: string | null; got: Got | null; failed: boolean };

let state: State = { source: null, got: null, failed: false };
const listeners = new Set<() => void>();
const set = (next: Partial<State>) => {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
};
const get = () => state;
export const useOffice = () => useSyncExternalStore((l) => {
  listeners.add(l);
  return () => listeners.delete(l);
}, get, get);

/** The type this agency stands behind now. What comes back is checked against this and nothing else. */
export const publish = (source: string) => set({ source, got: null, failed: false });
export const putAway = () => set({ got: null, failed: false });

/** Opens what America carried, with the agency's own key. America is told to let go only once it opened and fits. */
export async function take(agency: AgencyId, text: string, privateKey: Uint8Array) {
  const { source, got } = state;
  if (!source) return;
  let parcel: Parcel | null = null;
  try {
    parcel = JSON.parse(text);
  } catch {}
  // Already here, and America has let go of its copy.
  if (!parcel && got) return;
  try {
    const form = readForm(source);
    const sent = await openForm(agency, source, form, parcel!, privateKey);
    set({ got: { ...sent, id: parcel!.id, at: parcel!.at, form }, failed: false });
    tellApp('america', 'form-taken', { id: parcel!.id });
  } catch {
    set({ failed: true });
  }
}
