import { ChipError } from '../chip/session';
import { W } from './words';
import { ServerError } from './wire';

export type Fault = 'wrong_key' | 'moved' | 'not_found' | 'unreadable' | 'busy' | 'cancelled';

export type Kind = Exclude<Fault, 'cancelled'> | 'no_reader' | 'off' | 'stuck' | 'network' | 'unavailable' | 'update';

export type Next = 'retry' | 'check' | 'website' | 'settings';

export type Shown = { kind: Kind | 'ended'; title: string; line: string; next: Next; link?: string };

export const NEXT: Record<Kind, Next> = {
  wrong_key: 'check',
  moved: 'retry',
  not_found: 'retry',
  busy: 'retry',
  network: 'retry',
  unreadable: 'website',
  no_reader: 'website',
  stuck: 'website',
  unavailable: 'website',
  update: 'website',
  off: 'settings',
};

export const LIMIT = 3;

export const shownFor = (kind: Kind): Shown => ({ kind, title: W.failure[kind][0], line: W.failure[kind][1], next: NEXT[kind] });

export function chipFault(error: unknown): Fault {
  if (error instanceof ChipError) return /refused the key/.test(error.message) ? 'wrong_key' : 'unreadable';
  return 'unreadable';
}

const SERVED: Record<string, Kind> = { network: 'network', unavailable: 'unavailable', update: 'update' };

export function shown(error: unknown, classify: (error: unknown) => Fault, tries = 1): Shown | null {
  if (error instanceof ServerError) {
    const kind = SERVED[error.code];
    return kind ? { ...shownFor(kind), ...(error.link ? { link: error.link } : {}) } : { kind: 'ended', title: W.passport.refused, line: error.message, next: 'website' };
  }
  const fault = classify(error);
  if (fault === 'cancelled') return null;
  if (tries >= LIMIT && NEXT[fault] !== 'website') return shownFor('stuck');
  return shownFor(fault);
}

export const covers = (state: string, holding: boolean) => state !== 'active' && !holding;
