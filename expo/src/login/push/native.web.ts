import type { Device, Permission } from './registry';

export const acted = true;

const KEY = 'login-push-harness';

const told = (): Permission => {
  try {
    const value = localStorage.getItem(KEY);
    return value === 'granted' || value === 'denied' ? value : 'unasked';
  } catch {
    return 'unasked';
  }
};

export const prepare = async () => {};

export const permission = async (): Promise<Permission> => told();

export const ask = async (): Promise<Permission> => told();

export const answer = (value: 'granted' | 'denied') => {
  try {
    localStorage.setItem(KEY, value);
  } catch {
    return;
  }
};

export async function device(): Promise<Device | null> {
  try {
    let token = localStorage.getItem(`${KEY}-token`);
    if (!token) {
      token = `harness-${[...crypto.getRandomValues(new Uint8Array(28))].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
      localStorage.setItem(`${KEY}-token`, token);
    }
    return { platform: 'ios', token, environment: 'development' };
  } catch {
    return null;
  }
}

const heard = <T>(name: string, pass: (detail: unknown) => T | null, then: (value: T) => void) => {
  const listener = (event: Event) => {
    const value = pass((event as CustomEvent).detail);
    if (value !== null) then(value);
  };
  window.addEventListener(name, listener);
  return () => window.removeEventListener(name, listener);
};

export const watchTokens = (rotated: (device: Device) => void) =>
  heard(
    'login-push-token',
    (detail) => (typeof detail === 'string' && detail.length >= 16 ? detail : null),
    (token) => {
      try {
        localStorage.setItem(`${KEY}-token`, token);
      } finally {
        rotated({ platform: 'ios', token, environment: 'development' });
      }
    },
  );

export const watchTaps = (tapped: (payload: unknown) => void) => heard('login-push-tap', (detail) => detail ?? null, tapped);

export const watchArrivals = (arrived: (payload: unknown) => void) => heard('login-push', (detail) => detail ?? null, arrived);

export const clear = async () => {};

export const openSettings = () => answer('granted');
