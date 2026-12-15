import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Toggle } from '../components/controls';
import { FaceCheck } from '../components/face-check';
import { Button } from '../components/glass';
import { Screen } from '../components/screen';
import { Heading, IconTile, Intro, Note, Row, Sheet, Txt } from '../components/ui';
import { AGENCIES, useAgencies } from '../components/portal/america';
import { connectAmerica, usePersona, type AmericaAgency } from '../store';
import { C, type } from '../theme';

/** Login.gov's side of connecting America.gov: what the assistant gets, which agencies it may ask, and what stays here. */
export default function AmericaConnect() {
  const person = usePersona();
  const agencies = useAgencies();
  const [allowed, setAllowed] = useState<AmericaAgency[]>(agencies);
  const [checking, setChecking] = useState(false);
  const flip = (a: AmericaAgency, on: boolean) => setAllowed((list) => on ? agencies.filter((x) => x === a || list.includes(x)) : list.filter((x) => x !== a));
  return (
    <Screen
      title="Connect America.gov"
      nav="close"
      lead="You can end this any time in Activity."
      actions={<Button primary label="Allow with Face ID" disabled={!allowed.length} onPress={() => setChecking(true)} sound="send" />}
      after={checking ? <FaceCheck onPassed={() => { connectAmerica(allowed); router.back(); }} /> : null}>
      <Intro>America.gov’s assistant is asking to use your Login.gov account.</Intro>
      <Heading>It gets</Heading>
      <Sheet>
        <Row first left={<IconTile name="person" />} title="Your verified name" sub={person.name} />
        <Row left={<IconTile name="check" />} title="That Login.gov verified you" sub="Not how, and not your ID" />
      </Sheet>
      <Heading>It can ask these agencies for a summary</Heading>
      <Sheet>
        {agencies.map((a, i) => (
          <Row key={a} first={i === 0} left={<IconTile name={AGENCIES[a].icon} />} title={AGENCIES[a].name} sub={AGENCIES[a].asks}
            right={<Toggle label={`Let it ask ${AGENCIES[a].name}`} value={allowed.includes(a)} onChange={(on) => flip(a, on)} />} />
        ))}
      </Sheet>
      <Heading>Stays in Login.gov</Heading>
      <Sheet>
        <View style={{ padding: 16, gap: 6 }}>
          <Txt style={type(15.5, 21, 600)}>Your Social Security number, birth date, ID documents and agency records</Txt>
          <Txt style={type(14, 19, 400, C.ink2)}>Agencies answer the assistant with short facts, never the record.</Txt>
        </View>
      </Sheet>
      <Note>To change anything at an agency, the assistant asks here first. You confirm, and this phone sends it.</Note>
    </Screen>
  );
}
