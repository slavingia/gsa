import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { useShort } from '../frame';
import { closeFlow } from '../navigation';
import { SOURCES } from '../sealing';
import { C } from '../theme';
import type { Sealed } from '../zk/sealed';
import { CredentialCard } from './credential';
import { Button } from './glass';
import { Mark } from './marks';
import { Screen } from './screen';
import { sealDate } from './told';
import { Heading, IconTile, Intro, Note, Row, Sheet, Status } from './ui';

/**
 * A fact an agency's app sealed rather than signing one answer. The wallet holds the number and the seals Login.gov
 * signed. It can answer a listed question with a proof, and each answer uses one seal. A sealed income backs the
 * income card. The others have no card and are reached from Share.
 */
export function SealedIncome({ sealed, added }: { sealed: Sealed; added: boolean }) {
  const short = useShort();
  const [now, setNow] = useState(Date.now);
  useFocusEffect(useCallback(() => setNow(Date.now()), []));
  const left = sealed.seals.length;
  const expired = sealed.exp * 1000 <= now;
  const usable = left > 0 && !expired;
  const income = sealed.fact === 'agi';
  const source = SOURCES[sealed.fact];
  return (
    <Screen
      title={added ? 'Saved to wallet' : source.title}
      nav="back"
      backSound="cardIn"
      card={income ? <CredentialCard id="income" compact={short} /> : undefined}
      lead={source.stays}
      actions={
        <>
          {usable
            ? <Button primary label="Answer a question" onPress={() => router.push({ pathname: '/sealed-ask', params: { fact: sealed.fact } })} />
            : <Button primary label="Seal it again" onPress={() => router.replace({ pathname: '/seal', params: { fact: sealed.fact } })} />}
          <Button label="Done" sound="cardIn" onPress={closeFlow} />
        </>
      }>
      {income ? null : <Intro>{`Sealed by ${source.short}’s app on this phone. Kept here, and listed under Share.`}</Intro>}
      <Heading>{source.heading(sealed.year)}</Heading>
      <Sheet>
        {income ? null : <Row first left={source.mark ? <Mark name={source.mark} /> : <IconTile name="health" />} title={source.agency} sub="The figure is sealed. Nobody is shown it." />}
        <Row first={income} title="Login.gov signature" sub={sealDate(sealed.iat) + ' – ' + sealDate(sealed.exp)} right={<Status color={usable ? C.green : C.ink2}>{expired ? 'Expired' : left ? 'Verified' : 'Used up'}</Status>} />
        <Row title="Answers left" sub="Each one uses a new seal, so two can’t be matched." right={<Status color={C.ink}>{String(left)}</Status>} />
      </Sheet>
      <Note>{sealed.status === 'joint' ? 'This covers both spouses. ' : ''}{income ? 'A checker learns yes or no, never the amount. ' : 'A checker learns yes or no. '}Login.gov signed the seal without seeing it.</Note>
    </Screen>
  );
}
