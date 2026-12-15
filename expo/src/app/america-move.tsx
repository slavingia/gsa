import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Answers, useAnswers, type Source } from '../components/checks';
import { FaceCheck } from '../components/face-check';
import { Button } from '../components/glass';
import { Screen } from '../components/screen';
import { Heading, IconTile, Intro, Note, Row, Sheet } from '../components/ui';
import { AGENCIES, useAddresses } from '../components/portal/america';
import { feel } from '../feel';
import { americaUpdated, useAmerica } from '../store';

/** America.gov's assistant asked for an address change. Login.gov shows exactly what goes where, and the phone sends it. */
export default function AmericaMove() {
  const america = useAmerica();
  const { current, holds, stale } = useAddresses();
  const [agencies] = useState(() => stale.filter((a) => america?.allowed.includes(a)));
  const [phase, setPhase] = useState<'review' | 'face' | 'sending' | 'done'>('review');
  const street = current.split(',').slice(0, 2).join(',');
  const sources: Source[] = agencies.map((a) => ({ title: AGENCIES[a].long, sub: 'Mailing address', icon: AGENCIES[a].icon, result: 'Updated', tone: 'good' }));
  const step = useAnswers(phase === 'sending' || phase === 'done' ? sources.length : 0, {
    onLast() { americaUpdated(agencies, street); },
    onDone() { setPhase('done'); feel('success', 'success'); },
  });
  if (!america || (!agencies.length && phase === 'review')) {
    return (
      <Screen title="Address change" nav="close" lead="Nothing is waiting." actions={<Button primary label="Done" onPress={() => router.back()} />}>
        <Intro>There’s no address change waiting from America.gov.</Intro>
      </Screen>
    );
  }
  const names = agencies.map((a) => AGENCIES[a].name).join(' and ');
  return (
    <Screen
      title="Address change"
      nav="close"
      lead={phase === 'done' ? 'America.gov is told only that it’s done.' : 'Asked by America.gov’s assistant.'}
      actions={phase === 'done'
        ? <Button primary label="Back to America.gov" onPress={() => router.back()} />
        : <Button primary label={phase === 'review' ? 'Send with Face ID' : 'Sending'} busy={phase !== 'review'} onPress={() => setPhase('face')} sound="send" />}
      after={phase === 'face' ? <FaceCheck onPassed={() => setPhase('sending')} /> : null}>
      <Intro>{phase === 'done' ? `${names} have your new address.` : `Send your new mailing address to ${names}?`}</Intro>
      <Heading>New address</Heading>
      <Sheet>
        <Row first left={<IconTile name="building" />} title={street} sub="Confirmed by the letter USPS delivered there" />
      </Sheet>
      {phase === 'sending' || phase === 'done' ? (
        <View style={{ marginTop: 16 }}><Answers sources={sources} step={step} /></View>
      ) : (
        <>
          <Heading>Replaces</Heading>
          <Sheet>
            {agencies.map((a, i) => <Row key={a} first={i === 0} left={<IconTile name={AGENCIES[a].icon} />} title={AGENCIES[a].name} sub={holds(a).split(',').slice(0, 2).join(',')} />)}
          </Sheet>
          <Note>This phone signs the change and sends it to each agency. America.gov never sees your records or your Social Security number.</Note>
        </>
      )}
    </Screen>
  );
}
