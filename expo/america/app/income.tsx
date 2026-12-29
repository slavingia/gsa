import { Redirect, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { CredentialCard } from '../../src/components/credential';
import { Button } from '../../src/components/glass';
import { Screen } from '../../src/components/screen';
import { SealedIncome } from '../../src/components/sealed-income';
import { Heading, Note, Row, Sheet, Status } from '../../src/components/ui';
import { closeFlow } from '../../src/navigation';
import { incomeAnswer, incomeDate, limitText, program, returnStatus } from '../../src/proof/income';
import { recheck } from '../../src/proof/income-keys';
import { paired } from '../../src/proof/simulator';
import { show, useWallet } from '../../src/store';
import { C } from '../../src/theme';

function SignedIncome({ added }: { added: boolean }) {
  const { income } = useWallet();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(Date.now);
  const active = useRef(false);
  useFocusEffect(useCallback(() => {
    active.current = true;
    setNow(Date.now());
    return () => { active.current = false; };
  }, []));
  const expires = (income?.attribute.exp ?? 0) * 1000;
  useEffect(() => {
    if (expires <= now) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.min(expires - now, 86400000));
    return () => clearTimeout(timer);
  }, [expires, now]);
  if (!income) return <Redirect href="/income-request" />;
  const { attribute: a } = income;
  const expired = expires <= now;
  const usable = !failed && !expired;
  const dates = incomeDate(a.iat) + ' – ' + incomeDate(a.exp);
  const present = async () => {
    setBusy(true);
    // An answer the IRS app gave on this phone is checked with the key it came with, as it was when it arrived.
    const checked = await recheck(income, paired);
    if (!active.current) return;
    setBusy(false);
    if (typeof checked === 'string' || JSON.stringify(checked.attribute) !== JSON.stringify(a)) {
      setFailed(true);
      return;
    }
    const answer = checked.attribute;
    show({
      what: 'Income proof', shown: '2025 limit, answer, status and dates', by: 'IRS demo key', photo: false,
      recipient: program.purpose, validUntil: answer.exp * 1000,
      facts: [
        ['For', program.purpose],
        [`2025 AGI ${limitText}?`, incomeAnswer(answer)],
        ['Return status', returnStatus(answer)],
        ['Issued', incomeDate(answer.iat)],
        ['Expires', incomeDate(answer.exp)],
      ],
      kept: 'income amount, name and tax records',
    });
    router.push('/present');
  };
  return (
    <Screen
      title={added ? 'Saved to wallet' : 'Income proof'}
      nav="back"
      backSound="cardIn"
      card={<CredentialCard id="income" />}
      lead="Only on this device. No server gets your proof."
      actions={
        <>
          {usable
            ? <Button primary label="Show to the center" onPress={present} busy={busy} />
            : <Button primary label="Request a new proof" onPress={() => router.replace('/income-request')} />}
          <Button label="Done" sound="cardIn" onPress={closeFlow} />
        </>
      }>
      <Heading>{program.purpose}</Heading>
      <Sheet>
        <Row first title="IRS signature" sub={dates} right={<Status color={usable ? C.green : C.ink2}>{expired ? 'Expired' : failed ? 'Check failed' : 'Verified'}</Status>} />
        <Row title="What the center will see" sub={`2025 adjusted gross income ${limitText}? ` + incomeAnswer(a) + '. Your status and dates go with it. The amount stays private.'} />
      </Sheet>
      <Note>{a.filing_status === 'joint' ? 'This covers both spouses. ' : ''}The center decides. It also checks that you live in Ogden and who is in your family.</Note>
    </Screen>
  );
}

/** The income card is backed by one of two things: an answer the IRS signed, or an amount the IRS app sealed. */
export default function Income() {
  const { sealed } = useWallet();
  const { added } = useLocalSearchParams<{ added?: string }>();
  return sealed ? <SealedIncome sealed={sealed} added={!!added} /> : <SignedIncome added={!!added} />;
}
