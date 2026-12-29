import { useSender } from '../../store';
import type { End } from '../connect';

type Words = {
  name: string;
  the: string;
  back: string;
  purpose: string;
  leaving: string;
  then: string;
  /** Whose icon stands beside America’s on a page where that app is asking. */
  end: End;
  /** What the two icons say, in words, for a screen reader. */
  asks: string;
};

/** What America’s sign-in pages call the app that sent the person, and where they go back to. */
const SENDERS: Record<'irs' | 'va' | 'utah' | 'medicaid' | 'accounts', Words> = {
  irs: {
    name: 'IRS', the: 'the IRS', back: 'Return to the IRS',
    purpose: 'To sign in to your IRS account',
    leaving: 'Returning you to the IRS…',
    then: 'Once verified, you’ll share your name and account identifier to sign in to the IRS.',
    end: 'irs', asks: 'The IRS app is asking America who you are',
  },
  va: {
    name: 'VA', the: 'the VA', back: 'Return to the VA',
    purpose: 'To sign in to your VA account',
    leaving: 'Returning you to the VA…',
    then: 'Once verified, you’ll share your name and account identifier to sign in to the VA.',
    end: 'va', asks: 'The VA app is asking America who you are',
  },
  utah: {
    name: 'Workforce Services', the: 'Workforce Services', back: 'Return to your claim',
    purpose: 'For your Utah unemployment claim',
    leaving: 'Returning you to your claim…',
    then: 'Once verified, you’ll share your name and Utah’s signed ID with your claim.',
    end: 'utah', asks: 'Utah Workforce Services is asking America who you are',
  },
  medicaid: {
    name: 'Utah Medicaid', the: 'Utah Medicaid', back: 'Return to your application',
    purpose: 'For your Utah Medicaid application',
    leaving: 'Next, choose what to share…',
    then: 'Once verified, you’ll see what goes to Utah and agree to it.',
    end: 'medicaid', asks: 'Utah Medicaid is asking America who you are',
  },
  accounts: {
    name: 'Trump Accounts', the: 'Trump Accounts', back: 'Open America',
    purpose: 'To add your account to America',
    leaving: 'Opening America…',
    then: 'Once verified, the account you claimed is added to America.',
    end: 'accounts', asks: 'Trump Accounts is offering America its ID check',
  },
};

/** America opened by itself, with no app waiting for an answer. */
const ALONE: Words = {
  name: 'America', the: 'America', back: 'Open America',
  purpose: 'To set up America on this phone',
  leaving: 'Opening America…',
  then: 'Once verified, you can sign in to any government app that offers Login with America.',
  end: 'america', asks: 'America',
};

export function useSenderWords() {
  const sender = useSender();
  return sender ? SENDERS[sender] : ALONE;
}
