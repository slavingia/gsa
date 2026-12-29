import { router } from 'expo-router';

import type { AppLink, From } from '../src/apps/phone';
import { endedByAmerica, loginWithAmerica, refundIs, signedIn, signedInNow } from './store';

/** What other apps can open the IRS stand-in for, and what they can tell it. */
export function openLink({ path, params }: AppLink, from: From) {
  if (path === 'signed-in' && from === 'america') signedIn(params);
  else if (path === 'signed-out' && from === 'america') endedByAmerica(params.session, params.reason);
  else if (path === 'refund' && from === 'america') refundIs(params.status);
  else if (path === 'sign-in') {
    if (!signedInNow()) loginWithAmerica();
  } else if ((path === 'share' || path === 'income' || path === 'refund-status') && from === 'america') {
    if (router.canDismiss()) router.dismissAll();
    router.push({ pathname: `/${path}`, params });
  }
}
