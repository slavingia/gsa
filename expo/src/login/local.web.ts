import { TRIAL, TRIAL_SESSION } from './trial';

export const localSession = (): string | null => (TRIAL ? TRIAL_SESSION : null);
export const localRoute = (): string | null => null;
export const localReader = (): 'ready' | null => null;
