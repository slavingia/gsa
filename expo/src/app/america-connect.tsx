import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { FaceCheck } from '../components/face-check';
import { Button } from '../components/glass';
import { Screen } from '../components/screen';
import { Heading, IconTile, Intro, Note, Row, Sheet, Txt } from '../components/ui';
import { connectAmerica, usePersona } from '../store';
import { C, type } from '../theme';

/** Login.gov's side of connecting America.gov. It learns who the person is and nothing else; agencies come later, one at a time. */
export default function AmericaConnect() {
  const person = usePersona();
  const [checking, setChecking] = useState(false);
  return (
    <Screen
      title="Connect America.gov"
      nav="close"
      lead="You can end this any time in Activity."
      actions={<Button primary label="Allow with Face ID" onPress={() => setChecking(true)} sound="send" />}
      after={checking ? <FaceCheck onPassed={() => { connectAmerica(); router.back(); }} /> : null}>
      <Intro>America.gov’s assistant is asking to use your Login.gov account.</Intro>
      <Heading>It gets</Heading>
      <Sheet>
        <Row first left={<IconTile name="person" />} title="Your verified name" sub={person.name} />
        <Row left={<IconTile name="check" />} title="That Login.gov verified you" sub="Not how, and not your ID" />
      </Sheet>
      <Heading>Stays in Login.gov</Heading>
      <Sheet>
        <View style={{ padding: 16, gap: 6 }}>
          <Txt style={type(15.5, 21, 600)}>Your Social Security number, birth date, ID documents and agency records</Txt>
          <Txt style={type(14, 19, 400, C.ink2)}>Agencies answer the assistant with short facts, never the record.</Txt>
        </View>
      </Sheet>
      <Note>Before it asks any agency, the assistant asks you here. Anything that changes a record is sent from this phone.</Note>
    </Screen>
  );
}
