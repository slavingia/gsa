import { usePathname } from 'expo-router';
import { useEffect } from 'react';

import { clearAnswered, clearShowing } from '../store';

/** Forgets what a code was showing once its screens are left. */
export function useClearShowing() {
  const pathname = usePathname();
  useEffect(() => {
    if (pathname !== '/present' && pathname !== '/check') clearShowing();
    if (pathname !== '/sealed-ask' && pathname !== '/sealed-code' && pathname !== '/sealed-check') clearAnswered();
  }, [pathname]);
}
