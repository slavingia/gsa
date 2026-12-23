import { on } from '../../flags';
import { PARAM, referenceIn } from '../handoff';
import { noticeIn } from '../push/contract';
import { expect } from '../push/inbox';

export function redirectSystemPath({ path }: { path: string; initial: boolean }, alerts: boolean = on('accountAlerts')) {
  const uuid = /\/verify\/(?:passport_chip|digital_id)(?:[?#]|$)/.test(path) ? referenceIn(path) : null;
  if (uuid) return `/?${PARAM}=${uuid}`;
  const notice = alerts ? noticeIn(path) : null;
  if (notice) {
    expect(notice);
    return '/notices';
  }
  const confirm = /\/sign_up\/email\/confirm\?confirmation_token=([\w-]{6,200})(?:[&#]|$)/.exec(path)?.[1];
  return confirm ? `/?confirm=${confirm}` : '/';
}
