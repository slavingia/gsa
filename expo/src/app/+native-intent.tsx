import { incomingLink } from '../proof/simulator';
import { beginAppSignIn } from '../store';

export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  return incomingLink(path, initial, beginAppSignIn);
}
