import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { FullCard } from '../components/cards';
import { Answers, useAnswers, type Source } from '../components/checks';
import { Button } from '../components/glass';
import { Screen } from '../components/screen';
import { feel } from '../feel';
import { usePersona } from '../store';
import { C } from '../theme';

/**
 * The step that needs an app. A passport's chip holds the photo page and a signature from the country that
 * issued it. A phone held against the passport reads both, so the passport is shown to be real without asking
 * that country's records for anything. The face in front of the phone is then matched to the photo on the chip.
 */
export default function ItinChip() {
  const person = usePersona();
  const country = person.itin?.country ?? 'Issuing country';
  const sources: Source[] = [
    { title: 'Passport chip', sub: 'Read by this phone', icon: 'doc', result: 'Read' },
    { title: country, sub: 'Its signature on the chip', icon: 'building', result: 'Genuine' },
    { title: 'Your face', sub: 'Against the photo on the chip', icon: 'person', result: 'Match' },
  ];
  const [done, setDone] = useState(false);
  const step = useAnswers(sources.length, () => {
    setDone(true);
    feel('success', 'success');
  });
  return (
    <Screen
      title="Read your passport"
      nav="close"
      lead={done ? 'A signed chip cannot be edited or copied.' : 'A real phone reads the chip. This is a sample.'}
      card={<FullCard bare arrive="drop" bg={C.cardForest} title={`Passport · ${country}`} label="Held by" value={person.name} labelColor="#CFE3DA" fields={[['Issued by', country], ['Chip', 'Signed'], ['Valid thru', person.itin?.passportThru ?? '']]} />}
      actions={<Button primary label={done ? 'Check with the IRS' : 'Reading the chip'} busy={!done} onPress={() => router.replace('/itin-check')} sound="send" />}>
      <View style={{ marginTop: 18 }}>
        <Answers sources={sources} step={step} />
      </View>
    </Screen>
  );
}
