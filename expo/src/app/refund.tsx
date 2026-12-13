import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { FullCard } from '../components/cards';
import { Answers } from '../components/checks';
import { Radio } from '../components/controls';
import { Button } from '../components/glass';
import { BankMark, refundSources } from '../components/refund-transfer';
import { Screen } from '../components/screen';
import { Heading, Intro, Note, Row, Sheet } from '../components/ui';
import { accountLabel, CARDS, type BankAccount } from '../data';
import { useShort } from '../frame';
import { approveRefund, usePersona, useWallet } from '../store';

function Payee() {
  const { carried } = useLocalSearchParams<{ carried?: string }>();
  const { name } = usePersona();
  const { bg, face } = CARDS.refund;
  return <FullCard compact arrive={carried ? 'drop' : 'rise'} bg={bg} title={face.label} label="Verified by Login.gov · IAL2" value={name} labelColor={face.labelColor} fields={[]} />;
}

function Accounts({ selected, choose }: { selected: BankAccount | null; choose: (account: BankAccount) => void }) {
  const { refund } = usePersona();
  return (
    <Sheet>
      <View accessibilityRole="radiogroup" accessibilityLabel="Deposit account">
        {refund.accounts.map((account, i) => {
          const { bank } = account;
          const { instant } = bank;
          return (
            <Row
              key={account.mask}
              first={i === 0}
              minHeight={60}
              left={<BankMark bank={bank} />}
              title={bank.name}
              sub={`${accountLabel(account)} · ${instant ? 'Instant' : 'No instant deposits'}`}
              checked={instant ? selected === account : undefined}
              tabStop={selected ? selected === account : i === 0}
              right={instant ? <Radio on={selected === account} /> : null}
              onPress={instant ? () => choose(account) : undefined}
              sound="select"
              hap="select"
            />
          );
        })}
      </View>
    </Sheet>
  );
}

export default function Refund() {
  const { refund } = usePersona();
  const { deposit } = useWallet();
  const short = useShort();
  const [selected, choose] = useState<BankAccount | null>(null);
  const [nudge, setNudge] = useState(0);
  const done = deposit?.step === 'deposited';
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const title = `IRS refund · ${refund.amount}`;

  if (deposit) {
    const { account, step } = deposit;
    const sources = refundSources(account);
    return (
      <Screen
        title={title}
        nav="back"
        backSound="cardIn"
        card={<Payee />}
        lead={short ? undefined : done ? 'Your receipt is here and in Activity.' : 'You can go back while the banks finish.'}
        actions={done ? <Button primary label="Done" onPress={close} sound="cardIn" /> : <Button primary label="Sending your refund" busy />}>
        <Heading mt={short ? 10 : 18}>{done ? 'Deposited' : 'On its way'}</Heading>
        <Answers sources={sources} step={step === 'deposited' ? sources.length : step} />
        {done ? <Intro>{`${refund.amount} is available now in ${accountLabel(account)}.`}</Intro> : null}
        <Note>{short ? 'Login.gov never holds or moves the money.' : 'The banks move the money. Login.gov verifies your identity and never holds or moves your refund.'}</Note>
      </Screen>
    );
  }

  return (
    <Screen
      title={title}
      nav="back"
      backSound="cardIn"
      card={<Payee />}
      nudge={nudge}
      lead={selected ? 'Check the account. Instant deposits are final.' : 'Choose an account in your name.'}
      actions={
        <Button
          primary
          label={selected ? `Approve ${refund.amount} to ${selected.mask}` : 'Approve deposit'}
          disabled={!selected}
          onDisabledPress={() => setNudge((n) => n + 1)}
          onPress={() => selected && approveRefund(selected)}
          sound="send"
        />
      }>
      {short ? <Note>Login.gov verifies your name. Banks move the money and keep your account number private.</Note> : <Intro>Your 2025 refund is in your name. Your bank keeps your account number private.</Intro>}
      <Heading mt={short ? 10 : 18}>Where should it go?</Heading>
      <Accounts selected={selected} choose={choose} />
      {short ? null : <Note>Treasury’s Fiscal Service sends the refund over the Federal Reserve’s FedNow Service. Banks move the money. Login.gov never holds or moves it.</Note>}
    </Screen>
  );
}
