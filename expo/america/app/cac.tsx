import { router } from 'expo-router';
import { useEffect, useState } from 'react';

import { CredentialCard } from '../../src/components/credential';
import { Toggle } from '../../src/components/controls';
import { Button } from '../../src/components/glass';
import { ToPhone } from '../../src/components/phone';
import { Screen } from '../../src/components/screen';
import { chevron, Heading, Row, Sheet, Status } from '../../src/components/ui';
import { useShort } from '../../src/frame';
import { closeFlow } from '../../src/navigation';
import { removeFederal, show, useAnswer, useFeature, useFederal, usePersona } from '../../src/store';
import { C } from '../../src/theme';

/**
 * The Common Access Card, the Defense Department's ID. A physical CAC is accepted as ID at TSA checkpoints,
 * and the DoD ID number on its back works as a Known Traveler Number. This screen carries both uses.
 */
export default function Cac() {
  const person = usePersona();
  const answer = useAnswer('ktn');
  const short = useShort();
  const { federal } = useFederal();
  const federalCards = useFeature('federalCards');
  useEffect(() => {
    if (!federal) closeFlow();
  }, [federal]);
  const [number, setNumber] = useState(false);
  const shown = ['Name', 'photo', 'birth date', number ? 'DoD ID number' : null].filter(Boolean).join(', ');
  const code = () => {
    const facts: [string, string][] = [['Name', person.name], ['Date of birth', person.born]];
    if (number) facts.push(['DoD ID number', '1036847259']);
    show({ what: 'Common Access Card', shown, by: 'the Department of Defense', photo: true, facts, kept: number ? 'rank, unit' : 'DoD ID number, rank, unit' });
    router.push('/present');
  };
  const serving = () => {
    show({ source: 'cac', signed: 'federal', disclose: ['holds_valid_card', 'uniformed_service', 'verification'], what: 'Uniformed service', shown: 'Status', by: 'Login with America', photo: false, facts: [['Uniformed service', 'Yes'], ['Checked with', federal?.level === 2 ? 'Card and PIN' : 'Card only']], kept: 'name, DoD ID number, rank, unit' });
    router.push('/present');
  };
  if (federal?.withdrawn) {
    return (
      <Screen title="Common Access Card" card={<CredentialCard id="cac" />} nav="back" backSound="cardIn" lead="A checker would now be told no." actions={<Button primary label="Remove this card" onPress={removeFederal} sound="end" />}>
        <Sheet mt={12}>
          <Row first minHeight={58} title="Common Access Card" sub="Revoked by its issuer today" right={<Status color={C.red}>Revoked</Status>} />
        </Sheet>
      </Screen>
    );
  }
  return (
    <Screen
      title="Common Access Card"
      card={<CredentialCard id="cac" />}
      nav="back"
      backSound="cardIn"
      right={<ToPhone card="cac" />}
      lead="Have your physical ID ready at the checkpoint."
      actions={
        <>
          <Button primary label="Show at a checkpoint" onPress={code} />
          {answer ? null : <Button label="Share your traveler number" onPress={() => router.push('/ktn')} />}
        </>
      }>
      <Heading mt={3}>At a checkpoint they will see</Heading>
      <Sheet>
        <Row first minHeight={58} title="Your name and photo" sub="As on your ID" right={<Status>Shown</Status>} />
        <Row minHeight={58} title="Date of birth" sub="To match your boarding pass" right={<Status>Shown</Status>} />
        <Row minHeight={58} title="DoD ID number" sub="Off unless they ask" right={<Toggle label="Show my DoD ID number" value={number} onChange={setNumber} />} />
        {!federalCards || (short && !answer) ? null : <Row minHeight={58} title="Anywhere else" sub="A code that says only that you serve" label="Anywhere else. Show a code that says only that you serve." right={chevron} onPress={serving} />}
        {answer ? <Row title="Airline request" sub={answer === 'Declined' ? 'Nothing shared.' : 'Traveler number shared for this booking.'} right={<Status>{answer}</Status>} /> : null}
      </Sheet>
    </Screen>
  );
}
