import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { FullCard } from '../components/cards';
import { Toggle } from '../components/controls';
import { Button } from '../components/glass';
import { ToPhone } from '../components/phone';
import { Screen } from '../components/screen';
import { Heading, Row, Sheet, Status } from '../components/ui';
import { CARDS } from '../data';
import { show, useAnswer, usePersona } from '../store';

/**
 * The Common Access Card, the Defense Department's ID. A physical CAC is accepted as ID at TSA checkpoints,
 * and the DoD ID number on its back works as a Known Traveler Number. This screen carries both uses.
 */
export default function Cac() {
  const person = usePersona();
  // Carried here out of the pocket, the card is set down from the hand. Tapped, it rises out of the pocket.
  const { carried } = useLocalSearchParams<{ carried?: string }>();
  const answer = useAnswer('ktn');
  const [number, setNumber] = useState(false);
  const shown = ['Name', 'photo', 'birth date', number ? 'DoD ID number' : null].filter(Boolean).join(', ');
  const code = () => {
    const facts: [string, string][] = [['Name', person.name], ['Date of birth', person.born]];
    if (number) facts.push(['DoD ID number', '0000000000']);
    show({ what: 'Common Access Card', shown, by: 'the Department of Defense', photo: true, facts, kept: number ? 'rank, unit' : 'DoD ID number, rank, unit' });
    router.push('/present');
  };
  return (
    <Screen
      title="Common Access Card"
      card={<FullCard arrive={carried ? 'drop' : 'rise'} bg={CARDS.cac.bg} title={CARDS.cac.title} label={CARDS.cac.face.label} value={person.name} labelColor={CARDS.cac.face.labelColor} fields={CARDS.cac.face.fields} />}
      nav="back"
      backSound="cardIn"
      right={<ToPhone card="cac" />}
      lead="TSA accepts a CAC as ID today. Whether it would accept this one is up to TSA."
      actions={
        <>
          <Button primary label="Show at a checkpoint" onPress={code} />
          {answer ? null : <Button label="Share your traveler number" onPress={() => router.push('/ktn')} />}
        </>
      }>
      <Heading mt={20}>At a checkpoint they will see</Heading>
      <Sheet>
        <Row first minHeight={58} title="Your name and photo" sub="As on your ID" right={<Status>Shown</Status>} />
        <Row minHeight={58} title="Date of birth" sub="To match your boarding pass" right={<Status>Shown</Status>} />
        <Row minHeight={58} title="DoD ID number" sub="Off unless they ask" right={<Toggle label="Show my DoD ID number" value={number} onChange={setNumber} />} />
        {answer ? <Row title="Airline request" sub={answer === 'Declined' ? 'Nothing shared.' : 'Traveler number shared for this booking.'} right={<Status>{answer}</Status>} /> : null}
      </Sheet>
    </Screen>
  );
}
