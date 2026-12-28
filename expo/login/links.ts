import { router } from 'expo-router';

import type { AppLink } from '../src/apps/phone';
import type { App } from '../src/apps/which';
import { askedToSignIn, endSession, reviewSession, type Sender } from '../src/store';

/** What other apps can open Login for. */
export function openLink({ path, params }: AppLink, from: App | null) {
  const top = () => {
    if (router.canDismiss()) router.dismissAll();
    router.navigate('/');
  };
  if (path === 'sign-in') {
    const asked = params.from as Sender;
    // The Trump Accounts stand-in sits in America, so America may ask for it. No other app may ask in another’s name.
    if (!params.state || !(asked === from || (asked === 'accounts' && from === 'america'))) return;
    top();
    askedToSignIn(asked, params.state);
  } else if (path === 'review') {
    top();
    reviewSession(Number(params.session));
  } else if (path === 'signed-out' && from === 'irs') {
    endSession(Number(params.session), 'signout');
  } else if (path === 'person' || path === 'activity' || path === 'passport') {
    if (router.canDismiss()) router.dismissAll();
    router.navigate(`/${path}`);
  }
}
