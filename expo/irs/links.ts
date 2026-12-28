import { router } from 'expo-router';

import type { AppLink } from '../src/apps/phone';
import type { App } from '../src/apps/which';
import { continueWithLogin, endedByLogin, refundIs, signedIn, signedInNow } from './store';

/** What other apps can open the IRS stand-in for, and what they can tell it. */
export function openLink({ path, params }: AppLink, from: App | null) {
  if (path === 'signed-in' && from === 'login') signedIn(params);
  else if (path === 'signed-out' && from === 'login') endedByLogin(params.session, params.reason);
  else if (path === 'refund' && from === 'america') refundIs(params.status);
  else if (path === 'sign-in') {
    if (!signedInNow()) continueWithLogin();
  } else if ((path === 'share' || path === 'income') && from === 'america') {
    if (router.canDismiss()) router.dismissAll();
    router.push({ pathname: `/${path}`, params });
  }
}
