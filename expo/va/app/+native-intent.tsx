import { routeOfLink } from '../../src/apps/phone';

// America's answer comes back to this app's address. The layout hears it, so the router opens no screen for it.
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  const between = routeOfLink(path, initial);
  return between === undefined ? path : between;
}
