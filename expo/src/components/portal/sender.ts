import { useSender } from '../../store';

/** What Login.gov's pages call the app that sent the person, and where they go back to. */
const SENDERS = {
  irs: {
    name: 'IRS', the: 'the IRS', back: 'Return to the IRS',
    before: 'Before you can access your IRS account, we need to make sure it’s you.',
    purpose: 'To sign in to your IRS account',
    leaving: 'Returning you to the IRS…',
    then: 'Once verified, you’ll share your name and account identifier to sign in to the IRS.',
  },
  accounts: {
    name: 'Trump Accounts', the: 'Trump Accounts', back: 'Open America',
    before: 'Before we can add your account, we need to make sure it’s you.',
    purpose: 'To add your account to America',
    leaving: 'Opening America…',
    then: 'Once verified, the account you claimed is added to America.',
  },
  america: {
    name: 'America', the: 'America', back: 'Return to America',
    before: 'Before America can show your messages and benefits, we need to make sure it’s you.',
    purpose: 'To sign in to America',
    leaving: 'Returning you to America…',
    then: 'Once verified, you’ll share your name and account identifier to sign in to America.',
  },
};

/** Login opened by itself, with no app waiting for an answer. */
const ALONE = {
  name: 'Login', the: 'the apps you sign in to', back: 'See your IDs',
  before: 'Check your ID once. After that you can sign in anywhere that uses Login.gov.',
  purpose: 'To set up Login on this phone',
  leaving: 'Opening your IDs…',
  then: 'Once verified, you can sign in to any agency that uses Login.gov.',
};

export function useSenderWords() {
  const sender = useSender();
  return sender ? SENDERS[sender] : ALONE;
}
