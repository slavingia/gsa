import { Settings } from 'react-native';

const LOCAL = process.env.EXPO_PUBLIC_LOGIN_ALLOW_LOCAL === '1';

const told = (key: string): string | null => {
  if (!LOCAL) return null;
  const value: unknown = Settings.get(key);
  return typeof value === 'string' && value ? value : null;
};

export const localSession = () => told('loginLocalSession');
export const localRoute = () => told('loginLocalRoute');
export const localReader = () => (told('loginLocalReader') === 'ready' ? ('ready' as const) : null);
export const localSelfTest = () => told('mailSelfTest') === '1';
export const localThread = () => told('loginLocalThread');
export const localMenu = () => told('loginLocalMenu');
export const localGroup = () => told('loginLocalGroup');
export const localTapped = () => told('loginLocalTapped');
export const localQuiet = () => told('loginLocalQuiet') === '1';
