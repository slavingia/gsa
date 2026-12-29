import { incomingLink } from '../../src/proof/simulator';
import { arriveAtChecklist, beginAppSignIn } from '../../src/store';

export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  // An agency app's answer, or a code it passed on, comes back to America's own address.
  const errand = arriveAtChecklist(path, initial);
  if (errand !== undefined) return errand;
  return incomingLink(path, initial, beginAppSignIn);
}
