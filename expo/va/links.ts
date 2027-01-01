import { router } from 'expo-router';

import type { AppLink, From } from '../src/apps/phone';
import { take } from '../src/hosted/office';
import { unb64u } from '../src/notify/envelope';
import { ANSWERS_KEY } from './desk-keys';
import { endedByAmerica, signedIn } from './store';

/** What other apps can open the VA stand-in for, and what they can tell it. Only America is listened to. */
export function openLink({ path, params }: AppLink, from: From) {
  if (from !== 'america') return;
  if (path === 'signed-in') signedIn(params);
  else if (path === 'signed-out') endedByAmerica(params.session, params.reason);
  else if (path === 'form-sent') void take('va', params.parcel ?? '', unb64u(ANSWERS_KEY));
  else if (path === 'share') {
    if (router.canDismiss()) router.dismissAll();
    router.push({ pathname: '/share', params });
  }
}
