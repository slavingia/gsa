import { router } from 'expo-router';

import { notifyPhone, type AppLink, type From } from '../src/apps/phone';
import { proofFrom } from '../src/proof/income-app';
import { BETWEEN_JOBS } from '../src/ask/answers';
import { unb64u } from '../src/online/b64';
import { readDesk } from '../src/verifier/bundle';
import { pickedUp, wordArrived } from '../src/hosted/mine';
import { loadGraph } from '../src/hosted/graph-load';
import { formArrived, formTaken } from '../src/hosted/posted';
import { ARRIVING, interrupts } from '../src/notify/model';
import { PERSONAS } from '../src/data';
import {
  alertsNow, askedElsewhere, askedToSignIn, endElsewhere, endSession, featureNow, irsReplied, isSignedIn, personaNow, receiveNotice, returnFromAgency, reviewSession, sharesWithMedicaid,
  settleElsewhere, signedInElsewhere, waitingElsewhere, type Site,
} from '../src/store';

/** Where a link was going when nobody was signed in yet. */
let waiting: AppLink | null = null;

const SCREENS = ['income-request', 'delegates', 'record-request', 'notifications', 'notification', 'person', 'passport'] as const;

const top = () => {
  if (router.canDismiss()) router.dismissAll();
  router.navigate('/');
};

/** What other apps can open America for, and what they can tell it. */
export function openLink(link: AppLink, from: From) {
  const { path, params } = link;
  if (from === 'service') return fromService(link);
  if (path === 'sign-in') {
    // Login with America: another app asks who this is. An app may ask only in its own name.
    if ((from !== 'irs' && from !== 'va') || params.from !== from || !params.state) return;
    top();
    askedToSignIn(from, params.state);
  } else if (path === 'verify' && from === 'utah') {
    // Utah's claim page asks who is filing, with a challenge for Utah's credential to be shown to.
    if (!params.state) return;
    top();
    askedToSignIn('utah', params.state, params.desk ? readDesk(unb64u(params.desk)) : null);
  } else if (path === 'apply' && from === 'utah') {
    // Utah's Medicaid application asks who is applying. What it gets is on a page of its own, for the person to agree to.
    if (!params.state) return;
    top();
    askedToSignIn('medicaid', params.state);
    if (sharesWithMedicaid()) router.push('/medicaid-share');
    // They are at an office, where an employee can check the passport and look at them in place of a selfie.
    else if (params.way === 'in-person') router.push('/in-person');
  } else if (path === 'help' && from === 'utah') {
    if (!isSignedIn()) return;
    top();
    router.push({ pathname: '/ask', params: { q: BETWEEN_JOBS } });
  } else if (path === 'weekly' && (from === 'utah' || from === null)) {
    // Utah's weekly claim, which America hosts. Opened from Utah's page, or from the banner when Utah has written back.
    if (!isSignedIn() || !featureNow('betweenJobs')) return;
    top();
    router.push('/weekly');
  } else if (path === 'form' && (from === 'va' || from === 'utah' || from === 'irs')) {
    // A form an agency published as a type. Whose key it is sealed to comes from which app asked, never from the link.
    if (!isSignedIn() || !featureNow('typedForms')) return;
    const types = params.types ?? '';
    const open = () => {
      if (!formArrived(from, types)) return;
      top();
      router.push('/typed');
    };
    // A form that asks the IRS's Fact Graph waits for the engine. Without it the form can't be read, and is dropped.
    if (featureNow('factGraph') && types.includes('@facts')) void loadGraph().then(open);
    else open();
  } else if (path === 'form-taken' && (from === 'va' || from === 'utah' || from === 'irs')) {
    formTaken(from, params.id ?? '');
  } else if (path === 'hosted-taken' && from === 'utah') {
    pickedUp((params.ids ?? '').split(','));
  } else if (path === 'hosted-word' && from === 'utah') {
    let envelope;
    try {
      envelope = JSON.parse(params.envelope ?? '');
    } catch {
      return;
    }
    // The banner says who wrote and nothing about it.
    if (wordArrived(params.about ?? '', envelope)) notifyPhone('Utah DWS: You have a new message', 'weekly');
  } else if (path === 'review') {
    top();
    reviewSession(Number(params.session));
  } else if (path === 'signed-out' && (from === 'irs' || from === 'va')) {
    endSession(Number(params.session), 'signout', from);
  } else if (path === 'approve' && from === null) {
    // The alert about a sign-in on a computer was tapped. It opens only the request the service told this app about.
    if (waitingElsewhere() !== params.request) return;
    top();
    router.push('/approve');
  } else if (path === 'activity') {
    if (!isSignedIn()) return;
    if (router.canDismiss()) router.dismissAll();
    router.navigate('/activity');
  } else if (path === 'notice' && from === 'irs') {
    if (!isSignedIn()) {
      waiting = link;
      notifyPhone('The IRS sent you a message. Sign in to read it.', 'open');
      return;
    }
    const id = `irs-${params.id}`;
    const { amount } = PERSONAS[personaNow()].refund;
    const acted = ARRIVING.acted && { ...ARRIVING.acted, text: ARRIVING.acted.text.replace('$1,284', amount) };
    if (receiveNotice({ ...ARRIVING, id, acted, at: Date.now() }) && !link.params.read && interrupts(alertsNow(), ARRIVING, Date.now())) {
      notifyPhone(alertsNow().names ? `IRS: ${ARRIVING.title}` : 'You have a new message.', 'notification', { id });
    }
  } else if (path === 'back' && (from === 'irs' || from === 'va')) {
    returnFromAgency(params.reply ? unb64u(params.reply) : null);
  } else if (path === 'income' && from === 'irs') {
    proofFrom(params);
  } else if (path === 'refund-status' && from === 'irs') {
    // The IRS app's answer to where the refund is. The chat that asked is still open under it, and shows it.
    irsReplied(params);
  } else if ((SCREENS as readonly string[]).includes(path)) {
    if (!isSignedIn()) {
      waiting = link;
      return;
    }
    if (router.canDismiss()) router.dismissAll();
    router.push({ pathname: `/${path as (typeof SCREENS)[number]}`, params });
  }
}

/** The person has just been verified, so a link that was waiting for that opens now. */
export function resume() {
  const next = waiting;
  waiting = null;
  if (!isSignedIn() || !next) return;
  openLink({ ...next, params: { ...next.params, read: '1' } }, 'irs');
  // They came to read the message, so it opens now that they are in.
  if (next.path === 'notice') router.push({ pathname: '/notification', params: { id: `irs-${next.params.id}` } });
}

const NAME = /^[\w-]{6,40}$/;
const SITES: readonly Site[] = ['irs'];
const BROWSERS = ['Safari on a Mac', 'Chrome on a Mac', 'Chrome on Windows', 'Edge on Windows', 'Firefox on Windows', 'Chrome on a Chromebook'];
const NEAR = /^[A-Z][A-Za-z .’'-]{1,29}, [A-Z]{2}$/;
const LASTS = 600000;

/**
 * What America’s own sign-in service tells the app about a sign-in on a computer. Each value is checked: the screen
 * names a site, a browser and a place only from what the app already knows how to say.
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
