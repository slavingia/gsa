import { router } from 'expo-router';

import { notifyPhone, type AppLink } from '../src/apps/phone';
import type { App } from '../src/apps/which';
import { proofFrom } from '../src/proof/income-app';
import { unb64u } from '../src/online/b64';
import { ARRIVING, interrupts } from '../src/notify/model';
import { PERSONAS } from '../src/data';
import { addressConfirmed, alertsNow, isSignedIn, personaNow, receiveNotice, returnFromAgency, signedIn } from '../src/store';

/** Where a link was going when nobody was signed in yet. */
let waiting: AppLink | null = null;

const SCREENS = ['refund', 'income-request', 'delegates', 'record-request', 'notifications', 'notification'] as const;

/** What other apps can open America for, and what they can tell it. */
export function openLink(link: AppLink, from: App | null) {
  const { path, params } = link;
  if (path === 'signed-in' && from === 'login') {
    signedIn(params);
    if (router.canDismiss()) router.dismissAll();
    const next = waiting;
    waiting = null;
    if (!isSignedIn() || !next) return;
    openLink({ ...next, params: { ...next.params, read: '1' } }, 'irs');
    // They came to read the message, so it opens now that they are in.
    if (next.path === 'notice') router.push({ pathname: '/notification', params: { id: `irs-${next.params.id}` } });
  } else if (path === 'address' && from === 'login') {
    addressConfirmed(params.current);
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
  } else if (path === 'back' && from === 'irs') {
    returnFromAgency(params.reply ? unb64u(params.reply) : null);
  } else if (path === 'income' && from === 'irs') {
    proofFrom(params);
  } else if ((SCREENS as readonly string[]).includes(path)) {
    if (!isSignedIn()) {
      waiting = link;
      return;
    }
    if (router.canDismiss()) router.dismissAll();
    router.push({ pathname: `/${path as (typeof SCREENS)[number]}`, params });
  }
}
