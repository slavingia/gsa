import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Segmented } from '../components/controls';
import { Button } from '../components/glass';
import { Mark } from '../components/marks';
import { Screen } from '../components/screen';
import { Heading, Intro, Note, Row, Sheet, Status } from '../components/ui';
import { useShort } from '../frame';
import { show, usePersona } from '../store';
import { C } from '../theme';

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
      by: 'Login.gov',
      photo: true,
      facts: [['Name', person.name], ['Date of birth', person.born]],
      kept: 'address, license number, travel history',
    });
    router.push('/present');
  };
  return (
    <Screen
      title="TSA checkpoint"
      nav="back"
      lead="Always carry an acceptable physical ID."
      actions={<Button primary label={tap ? 'Tap to share' : 'Show QR code'} onPress={present} sound="send" />}>
      <Intro>TSA accepts some states’ mobile licenses at select checkpoints. It would have to approve this Login.gov attestation.</Intro>
      {short ? <View style={{ height: 8 }} /> : <Heading>One identity check</Heading>}
      <Sheet>
        <Row first left={<Mark name="tsa" size={44} />} title="TSA officer’s reader" sub="Proposed proof from Login.gov" />
        <Row title="Name and birth date" sub={`${person.name} · ${person.born}`} right={<Status>Included</Status>} minHeight={56} />
        <Row title="Your photo" sub="To compare with your face" right={<Status>Included</Status>} minHeight={56} />
        <Row title="Address and ID number" right={<Status color={C.ink2}>Hidden</Status>} minHeight={48} />
      </Sheet>
      <Heading>How to share</Heading>
      <View>
        <Segmented label="How to share" options={['QR code', 'Tap']} index={method} onChange={setMethod} />
      </View>
      <Note>{tap ? 'A tap here stands in for a contactless tap.' : 'Hold the code up to the reader.'} The sample reader keeps nothing.</Note>
    </Screen>
  );
}
