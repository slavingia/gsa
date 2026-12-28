import { router } from 'expo-router';
import { useState } from 'react';

import { CredentialCard } from '../../src/components/credential';
import { Toggle } from '../../src/components/controls';
import { Button } from '../../src/components/glass';
import { ToPhone } from '../../src/components/phone';
import { FederalCard } from '../../src/components/federal-card';
import { Screen } from '../../src/components/screen';
import { Heading, Row, Sheet, Status } from '../../src/components/ui';
import { useShort } from '../../src/frame';
import { show, useFeature, usePersona } from '../../src/store';

/** A digital take on the PIV card: proof that you work for an agency, shown without handing a card over. */
function Employee() {
  const person = usePersona();
  const short = useShort();
  const [agency, setAgency] = useState(true);
  const [photo, setPhoto] = useState(true);
  const [name, setName] = useState(false);
  const shown = ['Status', agency ? 'agency' : null, photo ? 'photo' : null, name ? 'name' : null].filter(Boolean).join(', ');
  const code = () => {
    const facts: [string, string][] = [['Federal employee', 'Yes']];
    if (agency) facts.push(['Agency', 'Internal Revenue Service']);
    if (name) facts.push(['Name', person.name]);
    // With the agency switched off, the checker is not told which agency vouched either.
    show({ source: agency ? 'employee' : undefined, what: 'Federal employee', shown, by: agency ? 'the Internal Revenue Service' : 'a federal agency', photo, facts, kept: [agency ? null : 'agency', name ? null : 'name', photo ? null : 'photo', 'job title'].filter(Boolean).join(', ') });
    router.push('/present');
  };
  return (
    <Screen
      title="Federal employee"
      card={<CredentialCard id="employee" />}
      nav="back"
      backSound="cardIn"
      right={<ToPhone card="employee" />}
      lead="Proof of employment. It won’t unlock a door."
      actions={<Button primary label="Show a code" onPress={code} />}>
      {short ? null : <Heading mt={8}>They will see</Heading>}
      <Sheet mt={short ? 8 : 0}>
        <Row first minHeight={58} title="Federal employee" sub="Checked with your agency today" right={<Status>Yes</Status>} />
        <Row minHeight={58} title="Your agency" sub="Internal Revenue Service" right={<Toggle label="Show my agency" value={agency} onChange={setAgency} />} />
        <Row minHeight={58} title="Your photo" sub="So they can match your face" right={<Toggle label="Show my photo" value={photo} onChange={setPhoto} />} />
        <Row minHeight={58} title="Your name" sub="Off unless they need it" right={<Toggle label="Show my name" value={name} onChange={setName} />} />
      </Sheet>
    </Screen>
  );
}

/** With federal cards on, the card is one made from the PIV card itself, and a checker verifies it. */
export default function EmployeeCard() {
  return useFeature('federalCards') ? <FederalCard /> : <Employee />;
}
