import { PARAM, referenceIn } from '../handoff';

export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  const uuid = /\/verify\/(?:passport_chip|digital_id)(?:[?#]|$)/.test(path) ? referenceIn(path) : null;
  return uuid ? `/?${PARAM}=${uuid}` : '/';
}
