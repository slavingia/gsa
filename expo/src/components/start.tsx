import { router } from 'expo-router';

import { useShort } from '../frame';
import { usePersona } from '../store';
import { CredentialCard } from './credential';
import { Avatar, Button } from './glass';
import { Mark } from './marks';
import { Screen } from './screen';
import { chevron, IconTile, Intro, Note, Row, Sheet } from './ui';

export function Start() {
  const person = usePersona();
  const utah = person.id === 'jordan';
  const short = useShort();
  return (
    <Screen
      title="Verify your identity"
      right={<Avatar initials={person.initials} onPress={() => router.push('/account')} />}
      lead="Personal concept. No agency endorsement."
      actions={utah
        ? <Button primary label="Use Utah mobile driver license" onPress={() => router.push('/verify')} />
        : <Button primary label="Use passport chip" onPress={() => router.push('/alternative?method=passport')} />}>
      <Intro>{utah
        ? 'Try a proposed Login.gov identity check with Jordan’s Utah mobile driver license.'
        : 'Casey lives in North Carolina. The passport has Casey’s current name.'}</Intro>
      <CredentialCard id={utah ? 'license' : 'passport'} height={short ? 173 : undefined} />
      <Sheet mt={short ? 10 : 16}>
        {utah
          ? <Row first left={<Mark name="get" />} title="GET Mobile ID" sub="Review the six requested fields" right={chevron} onPress={() => router.push('/fields')} />
          : <Row first left={<IconTile name="id" />} title="Where mobile IDs are available" right={chevron} onPress={() => router.push('/coverage')} />}
        <Row left={<IconTile name="doc" />} title="Other ways to verify" sub={utah ? 'Passport, state ID or help in person' : 'State ID, a visit or agency review'} right={chevron} onPress={() => router.push('/ways')} />
      </Sheet>
      <Note>{utah
        ? 'This December 2026 example uses Utah’s mDL. The program ends January 1, 2027 as Utah prepares for State-Endorsed Digital Identity.'
        : 'North Carolina plans to launch mobile ID in spring 2027. This December 2026 example uses a passport book.'}</Note>
    </Screen>
  );
}
