import { incomingLink } from '../../src/proof/simulator';
import { beginAppSignIn } from '../../src/store';

export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  return incomingLink(path, initial, beginAppSignIn);
}
