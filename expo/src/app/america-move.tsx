import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Answers, useAnswers, type Source } from '../components/checks';
import { FaceCheck } from '../components/face-check';
import { Button } from '../components/glass';
import { AGENCIES, useAddresses, useAgencies } from '../components/portal/america';
import { Screen } from '../components/screen';
import { Heading, IconTile, Intro, Note, Row, Sheet } from '../components/ui';
import { feel } from '../feel';
import { americaUpdated, answerAmerica, useAmerica } from '../store';

/** The assistant needs to check and update an address. Login.gov says what is asked of whom, and the phone sends any change. */
export default function AmericaMove() {
  const america = useAmerica();
  const { current, stale } = useAddresses();
  const asked = useAgencies().filter((a) => a !== 'state');
  const [changes] = useState(stale);
  const [phase, setPhase] = useState<'review' | 'face' | 'sending' | 'done'>('review');
  const street = current.split(',').slice(0, 2).join(',');
  const sources: Source[] = asked.map((a) => changes.includes(a)
    ? { title: AGENCIES[a].long, sub: 'Mailing address', icon: AGENCIES[a].icon, result: 'Updated', tone: 'new' }
    : { title: AGENCIES[a].long, sub: 'Mailing address', icon: AGENCIES[a].icon, result: 'Already up to date', tone: 'good' });
  const step = useAnswers(phase === 'sending' || phase === 'done' ? sources.length : 0, {
    onLast() { americaUpdated(changes, street); },
    onDone() { setPhase('done'); feel('success', 'success'); },
  });
  if (!america || (america.pending !== 'address' && phase === 'review')) {
    return (
      <Screen title="Address check" nav="close" lead="Nothing is waiting." actions={<Button primary label="Done" onPress={() => router.back()} />}>
        <Intro>There’s no address request waiting from America.gov.</Intro>
      </Screen>
    );
  }
  const names = asked.map((a) => AGENCIES[a].name);
  const list = names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
  return (
    <Screen
      title="Address check"
      nav="close"
      lead={phase === 'done' ? 'America.gov is told only what changed.' : 'Asked by America.gov’s assistant.'}
      actions={phase === 'done'
        ? <Button primary label="Back to America.gov" onPress={() => router.back()} />
        : phase === 'review'
          ? <>
              <Button primary label="Allow with Face ID" onPress={() => setPhase('face')} sound="send" />
              <Button label="Don’t allow" onPress={() => { answerAmerica('address', 'declined'); router.back(); }} />
            </>
          : <Button primary label="Sending" busy onPress={() => {}} />}
      after={phase === 'face' ? <FaceCheck onPassed={() => setPhase('sending')} /> : null}>
      <Intro>{phase === 'review' ? `Check your mailing address at ${list}, and update any that differ?` : 'Each agency answered this phone.'}</Intro>
      <Heading>Your address</Heading>
      <Sheet>
        <Row first left={<IconTile name="building" />} title={street} sub="Confirmed by the letter USPS delivered there" />
      </Sheet>
      {phase === 'review' ? (
        <>
          <Heading>Asks</Heading>
          <Sheet>
            {asked.map((a, i) => <Row key={a} first={i === 0} left={<IconTile name={AGENCIES[a].icon} />} title={AGENCIES[a].name} sub="Which address it has, and changes it if it differs" />)}
          </Sheet>
          <Note>This phone signs any change and sends it to the agency. America.gov never sees your records or your Social Security number.</Note>
        </>
      ) : (
        <View style={{ marginTop: 16 }}><Answers sources={sources} step={step} /></View>
      )}
    </Screen>
  );
}
