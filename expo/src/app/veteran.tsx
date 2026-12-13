import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { FullCard } from '../components/cards';
import { Toggle } from '../components/controls';
import { Button } from '../components/glass';
import { ToPhone } from '../components/phone';
import { Screen } from '../components/screen';
import { Heading, Row, Sheet, Status } from '../components/ui';
import { CARDS } from '../data';
import { show, usePersona } from '../store';

export default function Veteran() {
  const person = usePersona();
  // Carried here out of the pocket, the card is set down from the hand. Tapped, it rises out of the pocket.
  const { carried } = useLocalSearchParams<{ carried?: string }>();
  const [photo, setPhoto] = useState(true);
  const [name, setName] = useState(false);
  const shown = ['Status', photo ? 'photo' : null, name ? 'name' : null].filter(Boolean).join(', ');
  const code = () => {
    show({ what: 'Veteran status', shown, by: 'VA', photo, facts: [['Veteran status', 'Yes'], ...(name ? [['Name', person.name] as [string, string]] : [])], kept: [name ? null : 'name', photo ? null : 'photo', 'service record'].filter(Boolean).join(', ') });
    router.push('/present');
  };
  return (
    <Screen
      title="Veteran status"
      card={<FullCard arrive={carried ? 'drop' : 'rise'} bg={CARDS.veteran.bg} title={CARDS.veteran.title} label={CARDS.veteran.face.label} value={person.name} labelColor={CARDS.veteran.face.labelColor} fields={CARDS.veteran.face.fields} />}
      nav="back"
      backSound="cardIn"
      right={<ToPhone card="veteran" />}
      lead="Prove it to anyone without handing over a card."
      actions={
        <>
          <Button primary label="Show a code" onPress={code} />
          <Button label={`Let someone act for you at ${person.delegation.agency}`} onPress={() => router.push('/delegates')} />
        </>
      }>
      <Heading mt={20}>They will see</Heading>
      <Sheet>
        <Row first minHeight={58} title="Veteran status" sub="Verified by VA" right={<Status>Yes</Status>} />
        <Row minHeight={58} title="Your photo" sub="So they can match your face" right={<Toggle label="Show my photo" value={photo} onChange={setPhoto} />} />
        <Row minHeight={58} title="Your name" sub="Off unless they need it" right={<Toggle label="Show my name" value={name} onChange={setName} />} />
      </Sheet>
    </Screen>
  );
}
