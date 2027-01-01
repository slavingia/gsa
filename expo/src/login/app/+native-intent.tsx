import { on } from '../../flags';
import { PARAM, referenceIn } from '../handoff';
import { noticeIn } from '../push/contract';
import { expect } from '../push/inbox';
import { codeIn, holdCode } from '../verifier/client';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const hosted = process.env.EXPO_PUBLIC_LOGIN_HOSTED_FORMS === '1' ? (require('../forms/held') as typeof import('../forms/held')) : null;

export function redirectSystemPath({ path }: { path: string; initial: boolean }, alerts: boolean = on('accountAlerts'), emailSignUp: boolean = on('emailSignUp'), inPerson: boolean = on('verifierAgent'), addEmail: boolean = on('digitalIdSignIn')) {
  const uuid = /\/verify\/(?:passport_chip|digital_id)(?:[?#]|$)/.test(path) ? referenceIn(path) : null;
  if (uuid) return `/?${PARAM}=${uuid}`;
  // The code an agency employee's phone shows, scanned with the person's own camera. Only the code is carried in.
  const agentCode = inPerson && /^https:\/\/[^/]+\/verify\/agent\//.test(path) ? codeIn(path) : null;
  if (agentCode) {
    holdCode(agentCode);
    return '/in-person';
  }
  // A link an agency gave out to its form. Only the form's ID is carried in.
  const form = hosted?.formIn(path);
  if (form) {
    hosted!.holdForm(form);
    return '/form';
  }
  const notice = alerts ? noticeIn(path) : null;
  if (notice) {
    expect(notice);
    return '/notices';
  }
  // The link that confirms an email address added to an account made with a digital ID.
  const added = addEmail ? /^https:\/\/[^/]+\/add\/email\/confirm\?(?:[^#]*&)?confirmation_token=([\w-]{6,200})(?:[&#]|$)/.exec(path)?.[1] : null;
  if (added) return `/?added=${added}`;
  // An email confirmation link is only for a build that makes accounts with an email (`emailSignUp`).
  const confirm = emailSignUp ? /\/sign_up\/email\/confirm\?confirmation_token=([\w-]{6,200})(?:[&#]|$)/.exec(path)?.[1] : null;
  return confirm ? `/?confirm=${confirm}` : '/';
}
