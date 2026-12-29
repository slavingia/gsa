import { createContext, use } from 'react';
import type { SharedValue } from 'react-native-reanimated';

/** How far the screen around this has been scrolled. `Screen` keeps it, and the wallet's cards read it. */
export const Scrolled = createContext<SharedValue<number> | null>(null);

export function useScrolled() {
  const y = use(Scrolled);
  if (!y) throw new Error('This belongs inside a Screen');
  return y;
}
