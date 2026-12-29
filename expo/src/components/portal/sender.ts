import { useSender } from '../../store';

/** What America’s sign-in pages call the app that sent the person, and where they go back to. */
const SENDERS = {
  irs: {
    name: 'IRS', the: 'the IRS', back: 'Return to the IRS',
    before: 'Before you can open your IRS account, America checks it’s you. Once.',
    purpose: 'To sign in to your IRS account',
    leaving: 'Returning you to the IRS…',
    then: 'Once verified, you’ll share your name and account identifier to sign in to the IRS.',
  },
  va: {
    name: 'VA', the: 'the VA', back: 'Return to the VA',
    before: 'Before you can open your VA account, America checks it’s you. Once.',
    purpose: 'To sign in to your VA account',
    leaving: 'Returning you to the VA…',
    then: 'Once verified, you’ll share your name and account identifier to sign in to the VA.',
  },
  utah: {
    name: 'Workforce Services', the: 'Workforce Services', back: 'Return to your claim',
    before: 'Before Utah can pay your claim, it needs to know it’s you.',
    purpose: 'For your Utah unemployment claim',
    leaving: 'Returning you to your claim…',
    then: 'Once verified, you’ll share your name and Utah’s signed ID with your claim.',
  },
  medicaid: {
    name: 'Utah Medicaid', the: 'Utah Medicaid', back: 'Return to your application',
    before: 'Before Utah can work on your application, it needs to know it’s you.',
    purpose: 'For your Utah Medicaid application',
    leaving: 'Next, choose what to share…',
    then: 'Once verified, you’ll see what goes to Utah and agree to it.',
  },
  accounts: {
    name: 'Trump Accounts', the: 'Trump Accounts', back: 'Open America',
    before: 'Before we can add your account, we need to make sure it’s you.',
    purpose: 'To add your account to America',
    leaving: 'Opening America…',
    then: 'Once verified, the account you claimed is added to America.',
  },
};

/** America opened by itself, with no app waiting for an answer. */
const ALONE = {
  name: 'America', the: 'America', back: 'Open America',
  before: 'Check your ID once. After that you’re in, here and in every government app that offers Login with America.',
  purpose: 'To set up America on this phone',
  leaving: 'Opening America…',
  then: 'Once verified, you can sign in to any government app that offers Login with America.',
};

export function useSenderWords() {
  const sender = useSender();
  return sender ? SENDERS[sender] : ALONE;
}
