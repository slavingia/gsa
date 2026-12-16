import { sha256 } from '@noble/hashes/sha2.js';
import { useSyncExternalStore } from 'react';

import { attested } from '../attested';
import { base64, utf8 } from '../credential';
import { attestor } from '../device';
import { fetchTransport } from '../http';
import { EMPTY, load, save, type Kept } from '../kept';
import { connect, ServerError, type Page, type Server } from '../server';

export const SERVER = process.env.EXPO_PUBLIC_LOGIN_SERVER ?? '';

type State = { ready: boolean; page: Page | null; busy: boolean; error: ServerError | null; kept: Kept };

let state: State = { ready: false, page: null, busy: false, error: null, kept: EMPTY };
const listeners = new Set<() => void>();

function set(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

export function keep(next: Partial<Kept>) {
  const kept = { ...state.kept, ...next };
  save(kept);
  set({ kept });
}

function build(): Server | null {
  if (!SERVER) return null;
  const transport = attestor ? attested(fetchTransport, attestor, SERVER, { get: () => state.kept.attestation, set: (attestation) => keep({ attestation }) }) : fetchTransport;
  try {
    return connect(SERVER, transport);
  } catch {
    return null;
  }
}

export const server = build();

load().then((kept) => set({ kept, ready: true }));

const unreachable = (error: unknown) =>
  error instanceof ServerError ? error : new ServerError('unreachable', 'The app could not reach the sign-in server. Check your connection and try again.');

export async function run(step: (server: Server, page: Page | null) => Promise<Page>): Promise<Page | null> {
  if (!server || state.busy) return null;
  set({ busy: true, error: null });
  try {
    const page = await step(server, state.page);
    set({ page, busy: false });
    return page;
  } catch (error) {
    set({ busy: false, error: unreachable(error) });
    return null;
  }
}

export const open = (path: string) => run((to) => to.open(path));

export const clearError = () => set({ error: null });

export function newKeyId() {
  const platform = (globalThis as { crypto?: Crypto }).crypto;
  return platform?.getRandomValues ? platform.getRandomValues(new Uint8Array(32)) : sha256(utf8(`${state.kept.email}:${Date.now()}:${Math.random()}:${state.kept.keys.length}`));
}

export const rememberKey = (id: Uint8Array) => keep({ keys: [...state.kept.keys, base64(id)] });

export const useSession = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => state,
  );
