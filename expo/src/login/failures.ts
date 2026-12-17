import { ChipError } from '../chip/session';
import { W } from './words';
import { ServerError } from './wire';

export type Fault = 'wrong_key' | 'moved' | 'not_found' | 'unreadable' | 'busy' | 'cancelled';

export type Kind = Exclude<Fault, 'cancelled'> | 'no_reader' | 'off' | 'stuck' | 'network' | 'unavailable' | 'update';

export type Next = 'retry' | 'check' | 'website' | 'settings' | 'back' | 'update';

export type Shown = { kind: Kind | 'ended'; title: string; line: string; next: Next; link?: string };

export const NEXT: Record<Kind, Next> = {
  wrong_key: 'check',
  moved: 'retry',
  not_found: 'retry',
  busy: 'retry',
  network: 'back',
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

export function refused(code: string): Shown {
  const title = Object.hasOwn(W.chipRefusal, code) ? W.chipRefusal[code as keyof typeof W.chipRefusal] : W.chipRefusal.unknown;
  const line = code === 'copy_check_unavailable' ? W.passport.noCopyCheck : W.passport.verify;
  return { kind: 'ended', title, line, next: 'website' };
}

export function serverFailure(error: ServerError): Shown {
  const { code, link } = error;
  if (code === 'update' && link) return { ...shownFor(code), line: W.passport.update, next: 'update', link };
  if (code === 'network' || code === 'unavailable' || code === 'update') return shownFor(code);
  const [title, line] = Object.hasOwn(W.linkFailure, code) ? W.linkFailure[code as keyof typeof W.linkFailure] : W.linkFailure.server;
  return { kind: 'ended', title, line, next: 'website' };
}

export function shown(error: unknown, classify: (error: unknown) => Fault, tries = 1): Shown | null {
  if (error instanceof ServerError) return serverFailure(error);
  const fault = classify(error);
  if (fault === 'cancelled') return null;
  if (tries >= LIMIT && NEXT[fault] !== 'website') return shownFor('stuck');
  return shownFor(fault);
}

export const covers = (state: string, holding: boolean) => state !== 'active' && !holding;
