import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Segmented } from '../../src/components/controls';
import { Button } from '../../src/components/glass';
import { Mark } from '../../src/components/marks';
import { Screen } from '../../src/components/screen';
import { Heading, Intro, Note, Row, Sheet, Status } from '../../src/components/ui';
import { useShort } from '../../src/frame';
import { show, usePersona } from '../../src/store';
import { C } from '../../src/theme';

export default function Checkpoint() {
  const person = usePersona();
  const short = useShort();
  const [method, setMethod] = useState(0);
  const tap = method === 1;
  const present = () => {
    show({
      checkpoint: tap ? 'Tap' : 'QR',
      what: 'Verified identity',
      shown: 'Name, birth date and photo',
      by: 'Login with America',
      photo: true,
      facts: [['Name', person.name], ['Date of birth', person.born]],
      kept: 'address, license number and travel history',
    });
    router.push('/present');
  };
  return (
    <Screen
      title="TSA checkpoint"
      nav="back"
      lead="Always carry an acceptable physical ID."
      actions={<Button primary label={tap ? 'Tap to share' : 'Show QR code'} onPress={present} sound="send" />}>
      <Intro>Share a verified identity with the officer for this checkpoint only.</Intro>
      {short ? <View style={{ height: 8 }} /> : <Heading>One identity check</Heading>}
      <Sheet>
        <Row first left={<Mark name="tsa" size={44} />} title="TSA officer’s reader" sub="Identity attestation from Login with America" />
        <Row title="Name and birth date" sub={`${person.name} · ${person.born}`} right={<Status>Included</Status>} minHeight={56} />
        <Row title="Your photo" sub="To compare with your face" right={<Status>Included</Status>} minHeight={56} />
        <Row title="Address and ID number" right={<Status color={C.ink2}>Hidden</Status>} minHeight={48} />
      </Sheet>
      <Heading>How to share</Heading>
      <View>
        <Segmented label="How to share" options={['QR code', 'Tap']} index={method} onChange={setMethod} />
      </View>
      <Note>{tap ? 'Hold the top of your phone near the reader.' : 'Hold the code up to the reader.'} The reader keeps nothing.</Note>
    </Screen>
  );
}
