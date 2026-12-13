import { Redirect, router } from 'expo-router';

import { FullCard } from '../components/cards';
import { FamilyRow } from '../components/family-row';
import { Button } from '../components/glass';
import { Screen } from '../components/screen';
import { Heading, Row, Sheet, Status } from '../components/ui';
import { useCard, usePersona, useWallet } from '../store';

/** The child is on the Family card. Their own cards sit inside it until they turn 18. */
export default function ChildDone() {
  const person = usePersona();
  const card = useCard('family');
  const { children, childAdded } = useWallet();
  if (!childAdded) return <Redirect href="/child" />;
  const { first } = person.nextChild;
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  return (
    <Screen
      title={`${first} is in your wallet`}
      nav="close"
      lead={`At 18, ${first}’s cards move to ${first}’s own wallet.`}
      card={<FullCard stamp delay={120} bg={card.bg} title={card.title} label={card.face.label} value={person.name} labelColor={card.face.labelColor} fields={card.face.fields} />}
      actions={
        <>
          <Button primary label="See your family" onPress={() => router.dismissTo('/family')} />
          <Button label="Done" onPress={close} sound="back" />
        </>
      }>
      <Heading mt={20}>{`Inside it for ${first}`}</Heading>
      <Sheet>
        <FamilyRow child={person.nextChild} index={children.length - 1} />
        <Row minHeight={60} title={`You can act for ${first}`} sub="Agencies see that you are the parent." right={<Status>Yes</Status>} />
      </Sheet>
    </Screen>
  );
}
