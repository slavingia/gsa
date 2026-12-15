import { incomingLink } from '../proof/simulator';

export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  return incomingLink(path, initial);
}
