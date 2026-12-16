import { attested } from './attested';
import { attestor } from './device';
import { handoff, type Asked, type Handoff, type Presentation } from './handoff';
import { fetchTransport } from './http';
import { EMPTY, load, save, type Kept } from './kept';

export const SERVER = process.env.EXPO_PUBLIC_LOGIN_SERVER ?? '';

let kept: Kept = EMPTY;
const loaded = load().then((found) => {
  kept = found;
});

function build(): Handoff | null {
  if (!SERVER) return null;
  try {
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

export type Arrival = Asked & { uuid: string };

let current: Arrival | null = null;

export const arrival = () => current;

export const arrive = (next: Arrival | null) => {
  current = next;
  carried = null;
};

export type Carried = { presentation: Presentation; added: string; acted: boolean } | { unavailable: string };

let carried: Carried | null = null;

export const carrying = () => carried;

export const carry = (next: Carried | null) => {
  carried = next;
};
