import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { useShort } from '../frame';
import { closeFlow } from '../navigation';
import { C } from '../theme';
import type { Sealed } from '../zk/sealed';
import { CredentialCard } from './credential';
import { Button } from './glass';
import { Screen } from './screen';
import { sealDate } from './told';
import { Heading, Note, Row, Sheet, Status } from './ui';

/**
 * The income card when the IRS app sealed the amount rather than signing one answer. The wallet holds the amount and
 * the seals Login.gov signed. It can answer a listed question with a proof, and each answer uses one seal.
 */
export function SealedIncome({ sealed, added }: { sealed: Sealed; added: boolean }) {
  const short = useShort();
  const [now, setNow] = useState(Date.now);
  useFocusEffect(useCallback(() => setNow(Date.now()), []));
  const left = sealed.seals.length;
  const expired = sealed.exp * 1000 <= now;
  const usable = left > 0 && !expired;
  return (
    <Screen
      title={added ? 'Saved to wallet' : 'Income proof'}
      nav="back"
      backSound="cardIn"
      card={<CredentialCard id="income" compact={short} />}
      lead="The amount never leaves this device."
      actions={
        <>
          {usable
            ? <Button primary label="Answer a question" onPress={() => router.push('/sealed-ask')} />
            : <Button primary label="Seal it again" onPress={() => router.replace('/seal')} />}
          <Button label="Done" sound="cardIn" onPress={closeFlow} />
        </>
      }>
      <Heading>{`${sealed.year} adjusted gross income`}</Heading>
      <Sheet>
        <Row first title="Login.gov signature" sub={sealDate(sealed.iat) + ' – ' + sealDate(sealed.exp)} right={<Status color={usable ? C.green : C.ink2}>{expired ? 'Expired' : left ? 'Verified' : 'Used up'}</Status>} />
        <Row title="Answers left" sub="Each one uses a new seal, so two can’t be matched." right={<Status color={C.ink}>{String(left)}</Status>} />
      </Sheet>
      <Note>{sealed.status === 'joint' ? 'This covers both spouses. ' : ''}A checker learns yes or no, never the amount. Login.gov signed the seal without seeing it.</Note>
    </Screen>
  );
}
