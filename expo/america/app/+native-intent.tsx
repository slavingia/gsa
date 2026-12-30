import { routeOfLink } from '../../src/apps/phone';
import { incomingLink } from '../../src/proof/simulator';
import { arriveAtChecklist, beginAppSignIn } from '../../src/store';

export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  // An agency app's answer, or a code it passed on, comes back to America's own address.
  const errand = arriveAtChecklist(path, initial);
  if (errand !== undefined) return errand;
  // Another app's link, which the layout hears and acts on.
  const between = routeOfLink(path, initial);
  if (between !== undefined) return between;
  return incomingLink(path, initial, beginAppSignIn);
}
