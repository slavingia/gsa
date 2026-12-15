import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Segmented } from '../components/controls';
import { FaceCheck } from '../components/face-check';
import { Button } from '../components/glass';
import { AGENCIES } from '../components/portal/america';
import { Screen } from '../components/screen';
import { Heading, IconTile, Intro, Note, Row, Sheet } from '../components/ui';
import { AMERICA_READS, answerAmerica, useAmerica } from '../store';

const GETS = {
  refund: ['Whether it’s approved, and the amount', 'Not your tax return'],
  passport: ['Whether it’s valid, and when it expires', 'Not your passport record'],
};

/** The assistant needs to ask an agency. Login.gov asks the person at that moment, once or for good. */
export default function AmericaAllow() {
  const america = useAmerica();
  const [task] = useState(() => america?.pending);
  const [always, setAlways] = useState(0);
  const [checking, setChecking] = useState(false);
  if (!america || (task !== 'refund' && task !== 'passport')) {
    return (
      <Screen title="America.gov request" nav="close" lead="Nothing is waiting." actions={<Button primary label="Done" onPress={() => router.back()} />}>
        <Intro>There’s no request waiting from America.gov.</Intro>
      </Screen>
    );
  }
  const { agency, what } = AMERICA_READS[task];
  const name = AGENCIES[agency].name;
  const answer = (outcome: 'allowed' | 'declined') => {
    answerAmerica(task, outcome, always === 1);
    router.back();
  };
  return (
    <Screen
      title="America.gov request"
      nav="close"
      lead={always ? `End it any time in Activity.` : 'It asks you again next time.'}
      actions={
        <>
          <Button primary label="Allow with Face ID" onPress={() => setChecking(true)} sound="send" />
          <Button label="Don’t allow" onPress={() => answer('declined')} />
        </>
      }
      after={checking ? <FaceCheck onPassed={() => answer('allowed')} /> : null}>
      <Intro>{`America.gov’s assistant wants to ask the ${name} for you.`}</Intro>
      <Heading>It asks</Heading>
      <Sheet>
        <Row first left={<IconTile name={AGENCIES[agency].icon} />} title={AGENCIES[agency].long} sub={what} />
      </Sheet>
      <Heading>It gets</Heading>
      <Sheet>
        <Row first left={<IconTile name="check" />} title={GETS[task][0]} sub={GETS[task][1]} />
      </Sheet>
      <View style={{ marginHorizontal: 20, marginTop: 18 }}>
        <Segmented label="How long" options={['Just this once', `Always for ${name}`]} index={always} onChange={setAlways} />
      </View>
      <Note>{`The ${name} sees that America.gov asked for you, through Login.gov.`}</Note>
    </Screen>
  );
}
