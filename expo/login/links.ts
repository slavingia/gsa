import { router } from 'expo-router';

import type { AppLink, From } from '../src/apps/phone';
import { askedElsewhere, askedToSignIn, endElsewhere, endSession, reviewSession, settleElsewhere, signedInElsewhere, waitingElsewhere, type Sender, type Site } from '../src/store';

const top = () => {
  if (router.canDismiss()) router.dismissAll();
  router.navigate('/');
};

/** What other apps can open Login for. */
export function openLink({ path, params }: AppLink, from: From) {
  if (from === 'login.gov') return fromService({ path, params });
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
  } else if (path === 'approve' && from === null) {
    // The alert about a sign-in on a computer was tapped. It opens only the request Login.gov told this app about.
    if (waitingElsewhere() !== params.request) return;
    top();
    router.push('/approve');
  } else if (path === 'person' || path === 'activity' || path === 'passport') {
    if (router.canDismiss()) router.dismissAll();
    router.navigate(`/${path}`);
  }
}

const NAME = /^[\w-]{6,40}$/;
const SITES: readonly Site[] = ['irs'];
const BROWSERS = ['Safari on a Mac', 'Chrome on a Mac', 'Chrome on Windows', 'Edge on Windows', 'Firefox on Windows', 'Chrome on a Chromebook'];
const NEAR = /^[A-Z][A-Za-z .’'-]{1,29}, [A-Z]{2}$/;
const LASTS = 600000;

/**
 * What Login.gov’s own service tells the app about a sign-in on a computer. Each value is checked: the screen names a
 * site, a browser and a place only from what the app already knows how to say.
 */
function fromService({ path, params }: AppLink) {
  const { request = '', session = '' } = params;
  if (path === 'asked') {
    const until = Number(params.until);
    const site = SITES.find((known) => known === params.site);
    if (!NAME.test(request) || !site || !BROWSERS.includes(params.browser) || !NEAR.test(params.near ?? '') || !(until > Date.now() && until <= Date.now() + LASTS)) return;
    askedElsewhere({ id: request, site, browser: params.browser, near: params.near, until });
  } else if (path === 'approved') {
    if (NAME.test(session)) settleElsewhere(request, 'approved', session);
  } else if (path === 'stopped') settleElsewhere(request, 'stopped');
  else if (path === 'ran-out') settleElsewhere(request, 'expired');
  else if (path === 'withdrawn') settleElsewhere(request, 'gone');
  else if (path === 'refused') settleElsewhere(request, params.why === 'code' ? 'code' : 'gone');
  else if (path === 'signed-in-there') {
    const site = SITES.find((known) => known === params.site);
    if (NAME.test(session) && site && BROWSERS.includes(params.browser) && NEAR.test(params.near ?? '')) signedInElsewhere({ id: session, site, browser: params.browser, near: params.near });
  } else if (path === 'signed-out-there') endElsewhere(session, 'signout');
}
