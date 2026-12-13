import { Redirect, router } from 'expo-router';
import { useEffect } from 'react';

import { FullCard } from '../components/cards';
import { Button } from '../components/glass';
import { Screen } from '../components/screen';
import { Heading, Row, Sheet } from '../components/ui';
import { feel, timeline } from '../feel';
import { useDelegates, usePersona } from '../store';
import { C } from '../theme';

export default function DelegateDone() {
  const person = usePersona();
  const delegate = useDelegates()[0];
  const id = delegate?.id;
  useEffect(() => {
    if (id) return timeline([[900, () => feel('success', 'success')]]);
  }, [id]);
  if (!delegate) return <Redirect href="/delegates" />;
  const { name, until } = delegate;
  const first = name.split(' ')[0];
  const ends = until.replace('until ', '').replace('you end it', 'You decide').replace(/, 2027$/, ' 2027');
  return (
    <Screen title={`${first} accepted`} card={<FullCard stamp delay={120} bg={C.cardPlum} title="Delegate" label="Acts for" value={person.name} labelColor="#EEE5FF" fields={[['Held by', name], ['At', person.delegation.agency], ['Ends', ends]]} />} nav="close" lead="You can end access any time in Activity." actions={<Button primary label="Done" sound="back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/delegates'))} />}>
      <Heading mt={20}>What happens next</Heading>
      <Sheet>
        <Row first minHeight={60} title={`${first} accepted your invitation`} sub="In this sample, the card is now in their wallet." />
        <Row minHeight={60} title={`${first} signs in as ${first}`} sub={`${person.delegation.agency} sees who acted, and that it was for you.`} />
        <Row minHeight={60} title="You stay in control" sub="End access in Delegates or Activity." />
      </Sheet>
    </Screen>
  );
}
