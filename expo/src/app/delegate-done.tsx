import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';

import { FullCard } from '../components/cards';
import { Button } from '../components/glass';
import { Screen } from '../components/screen';
import { Heading, Row, Sheet } from '../components/ui';
import { feel, timeline } from '../feel';
import { usePersona } from '../store';
import { C } from '../theme';

export default function DelegateDone() {
  const person = usePersona();
  const { name = person.delegation.people[0].name, until = 'until Dec 11, 2027' } = useLocalSearchParams<{ name?: string; until?: string }>();
  const first = name.split(' ')[0];
  const ends = until.replace('until ', '').replace('you end it', 'You end it').replace(/, 2027$/, ' 2027');
  // The card arrives, the seal lands on it, then a chime says it is done.
  useEffect(() => timeline([[900, () => feel('success', 'success')]]), []);
  return (
    <Screen title={`Sent to ${first}`} card={<FullCard stamp delay={120} bg={C.cardPlum} title="Delegate" label="Acts for" value={person.name} labelColor="#DCD3EC" fields={[['Held by', name], ['At', person.delegation.agency], ['Ends', ends]]} />} nav="close" lead="This is logged in Activity. You can end it any time." actions={<Button primary label="Done" onPress={() => (router.canGoBack() ? router.back() : router.replace('/delegates'))} />}>
      <Heading mt={20}>What happens next</Heading>
      <Sheet>
        <Row first minHeight={60} title={`${first} accepts`} sub="The card appears in their own wallet." />
        <Row minHeight={60} title={`${first} signs in as ${first}`} sub={`${person.delegation.agency} sees who acted, and that it was for you.`} />
        <Row minHeight={60} title="You stay in control" sub="Every action is logged. End access with one tap." />
      </Sheet>
    </Screen>
  );
}
