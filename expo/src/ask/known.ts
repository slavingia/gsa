import { useMemo } from 'react';

import { inPhone } from '../apps/phone';
import { accountLabel } from '../data';
import { formsFor } from '../forms/forms';
import { useMessages } from '../notify/inbox';
import { difference } from '../records/compare';
import { useAsks, useDelegates, useFamily, useFeature, usePersona, useRecordRequests, useReview, useWallet } from '../store';
import { available } from '../verifier/channel';
import type { Known } from './answers';

/** What the wallet holds that an answer can speak from. */
export function useKnown(): Known {
  const { order, deposit, files, sent, sessions, approval, refundAsk } = useWallet();
  const person = usePersona();
  const found = useReview();
  const messages = useMessages();
  const requests = useAsks().length + useRecordRequests().length;
  const { children, childAdded } = useFamily();
  const acting = useDelegates().length;
  const elsewhere = useFeature('computerSignIn');
  const betweenJobs = useFeature('betweenJobs');
  const asks = useFeature('verifySomeone') && available;
  return useMemo(() => {
    const fresh = messages.filter((m) => !m.read);
    const apart = difference(files);
    return {
      refund: order.includes('refund') ? {
        amount: person.refund.amount,
        state: !deposit ? 'ready' : deposit.step === 'deposited' ? 'deposited' : 'sending',
        to: deposit ? `${deposit.account.bank.name} ${accountLabel(deposit.account)}` : null,
      } : null,
      review: found ? { status: found.renewal.status, due: found.review.due, through: found.review.through, follow: found.review.followUp.due } : null,
      unread: fresh.length,
      newest: fresh[0] ? { from: fresh[0].from, title: fresh[0].title } : null,
      forms: formsFor(files).filter((form) => !sent[form.id]).length,
      requests,
      mismatch: apart?.from === 'usps' ? apart.label : null,
      children: children.map((child) => child.first),
      toAdd: order.includes('family') && !childAdded ? person.nextChild.first : null,
      acting,
      income: order.includes('income'),
      irs: sessions.some((session) => session.app === 'irs' && !session.ended),
      asked: elsewhere && approval?.state === 'open',
      asks,
      betweenJobs,
      // Only the page that plays the phone has the IRS app beside this one. A native build has never run.
      irsApp: inPhone,
      irsSaid: refundAsk.said,
    };
  }, [order, deposit, files, sent, sessions, approval, person, found, messages, requests, children, childAdded, acting, elsewhere, asks, betweenJobs, refundAsk]);
}
