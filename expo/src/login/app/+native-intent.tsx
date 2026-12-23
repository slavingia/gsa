import { PARAM, referenceIn } from '../handoff';

export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  const uuid = /\/verify\/(?:passport_chip|digital_id)(?:[?#]|$)/.test(path) ? referenceIn(path) : null;
  if (uuid) return `/?${PARAM}=${uuid}`;
  const confirm = /\/sign_up\/email\/confirm\?confirmation_token=([\w-]{6,200})(?:[&#]|$)/.exec(path)?.[1];
  return confirm ? `/?confirm=${confirm}` : '/';
}
