import { Settings } from 'react-native';

import { TRIAL, TRIAL_SESSION } from './trial';

const LOCAL = process.env.EXPO_PUBLIC_LOGIN_ALLOW_LOCAL === '1';

const told = (key: string): string | null => {
  if (!LOCAL) return null;
  const value: unknown = Settings.get(key);
  return typeof value === 'string' && value ? value : null;
};

export const localSession = () => (TRIAL ? TRIAL_SESSION : told('loginLocalSession'));
export const localRoute = () => told('loginLocalRoute');
export const localReader = () => (told('loginLocalReader') === 'ready' ? ('ready' as const) : null);
