import { router } from 'expo-router';

import { usePersona } from '../store';
import { CredentialCard } from './credential';
import { Avatar, Button } from './glass';
import { Mark } from './marks';
import { Screen } from './screen';
import { chevron, Heading, Intro, Note, Row, Sheet } from './ui';

export function Start() {
  const person = usePersona();
  return (
    <Screen
      title="Verify your identity"
      right={<Avatar initials={person.initials} onPress={() => router.push('/account')} />}
      lead="Personal concept. No agency endorsement."
      actions={<Button primary label="Use Utah mobile driver license" onPress={() => router.push('/verify')} />}>
      <Intro>Try a proposed Login.gov identity check with Jordan’s Utah mobile driver license.</Intro>
      <CredentialCard id="license" />
      <Heading>Already on this phone</Heading>
      <Sheet>
        <Row first left={<Mark name="get" />} title="GET Mobile ID" sub="Review the six requested fields" right={chevron} onPress={() => router.push('/fields')} />
      </Sheet>
      <Note>This December 2026 example uses Utah’s mDL. The program ends January 1, 2027 as Utah prepares for State-Endorsed Digital Identity.</Note>
    </Screen>
  );
}
