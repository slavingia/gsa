import { on } from '../../flags';
import { PARAM, referenceIn } from '../handoff';
import { noticeIn } from '../push/contract';
import { expect } from '../push/inbox';

export function redirectSystemPath({ path }: { path: string; initial: boolean }, alerts: boolean = on('accountAlerts'), emailSignUp: boolean = on('emailSignUp')) {
  const uuid = /\/verify\/(?:passport_chip|digital_id)(?:[?#]|$)/.test(path) ? referenceIn(path) : null;
  if (uuid) return `/?${PARAM}=${uuid}`;
  const notice = alerts ? noticeIn(path) : null;
  if (notice) {
    expect(notice);
    return '/notices';
  }
  // An email confirmation link is only for a build that makes accounts with an email (`emailSignUp`).
  const confirm = emailSignUp ? /\/sign_up\/email\/confirm\?confirmation_token=([\w-]{6,200})(?:[&#]|$)/.exec(path)?.[1] : null;
  return confirm ? `/?confirm=${confirm}` : '/';
}
