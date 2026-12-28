import { Redirect } from 'expo-router';
import { useEffect } from 'react';

import { FullCard } from '../../src/components/cards';
import { Button } from '../../src/components/glass';
import { Screen } from '../../src/components/screen';
import { Heading, Row, Sheet } from '../../src/components/ui';
import { feel, timeline } from '../../src/feel';
import { closeFlow } from '../../src/navigation';
import { useDelegates, usePersona } from '../../src/store';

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
    <Screen title={`${first} accepted`} card={<FullCard stamp delay={120} design="delegate" delegate={{ holder: name, ends }} />} nav="close" lead="You can end access any time in Activity." actions={<Button primary label="Done" sound="back" onPress={() => closeFlow('/delegates')} />}>
      <Heading mt={20}>What happens next</Heading>
      <Sheet>
        <Row first minHeight={60} title={`${first} accepted your invitation`} sub="The card is now in their wallet." />
        <Row minHeight={60} title={`${first} signs in as ${first}`} sub={`${person.delegation.agency} sees who acted, and that it was for you.`} />
        <Row minHeight={60} title="You stay in control" sub="End access in Delegates or Activity." />
      </Sheet>
    </Screen>
  );
}
