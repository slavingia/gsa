import { attested } from './attested';
import { attestor } from './device';
import { handoff, type Asked, type Handoff, type Outcome } from './handoff';
import { fetchTransport } from './http';
import { EMPTY, load, save, type Kept } from './kept';

export const SERVER = process.env.EXPO_PUBLIC_LOGIN_SERVER ?? '';

let kept: Kept = EMPTY;
const loaded = load().then((found) => {
  kept = found;
});

const LOCAL = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/;

function build(): Handoff | null {
  if (!SERVER) return null;
  try {
    const { origin, protocol } = new URL(SERVER);
    if (protocol !== 'https:' && !(process.env.EXPO_PUBLIC_LOGIN_ALLOW_LOCAL === '1' && LOCAL.test(origin))) return null;
    const held = {
      get: () => kept.attestation,
      set: (attestation: string | null) => {
        kept = { ...kept, attestation };
        save(kept);
      },
    };
    const plain = handoff(SERVER, fetchTransport);
    if (!attestor) return plain;
    const signing = handoff(SERVER, attested(fetchTransport, attestor, SERVER, held));
    return { ...plain, submit: async (uuid, evidence) => (await loaded, signing.submit(uuid, evidence)) };
  } catch {
    return null;
  }
}

export const server = build();

export type Arrival = Asked & { uuid: string; spent?: boolean };

let current: Arrival | null = null;

export const arrival = () => current;

export const arrive = (next: Arrival | null) => {
  current = next;
};

export const spend = () => {
  if (current) current = { ...current, spent: true };
};

export async function renewed(): Promise<Arrival | null> {
  if (!current || !server) return null;
  if (!current.spent) return current;
  current = { uuid: current.uuid, ...(await server.begin(current.uuid)) };
  return current;
}

export type Finished = { outcome: Outcome; acted: boolean };

let finished: Finished | null = null;

export const finishing = () => finished;

export const finish = (next: Finished | null) => {
  finished = next;
};
