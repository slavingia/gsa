import { router } from 'expo-router';
import { useState } from 'react';

import { openApp } from '../../src/apps/phone';
import { CredentialCard } from '../../src/components/credential';
import { Toggle } from '../../src/components/controls';
import { Button } from '../../src/components/glass';
import { ToPhone } from '../../src/components/phone';
import { Screen } from '../../src/components/screen';
import { Heading, Row, Sheet, Status } from '../../src/components/ui';
import { show, usePersona } from '../../src/store';

export default function Veteran() {
  const person = usePersona();
  const [photo, setPhoto] = useState(true);
  const [name, setName] = useState(false);
  const shown = ['Status', photo ? 'photo' : null, name ? 'name' : null].filter(Boolean).join(', ');
  const code = () => {
    show({ source: 'veteran', what: 'Veteran status', shown, by: 'VA', photo, facts: [['Veteran status', 'Yes'], ...(name ? [['Name', person.name] as [string, string]] : [])], kept: [name ? null : 'name', photo ? null : 'photo', 'service record'].filter(Boolean).join(', ') });
    router.push('/present');
  };
  return (
    <Screen
      title="Veteran status"
      card={<CredentialCard id="veteran" />}
      nav="back"
      backSound="cardIn"
      right={<ToPhone card="veteran" />}
      lead="Prove you served without giving up your card."
      actions={
        <>
          <Button primary label="Show a code" onPress={code} />
          <Button label={`Let someone act for you at ${person.delegation.agency}`} onPress={() => openApp('america', 'delegates')} />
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
