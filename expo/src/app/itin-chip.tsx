import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { readSample, type SampleRead } from '../chip';
import { FullCard } from '../components/cards';
import { Answers, useAnswers, type Source } from '../components/checks';
import { Button } from '../components/glass';
import { Screen } from '../components/screen';
import { Note } from '../components/ui';
import { feel } from '../feel';
import { usePersona } from '../store';
import { C } from '../theme';

/**
 * The step that needs an app. A passport's chip holds the photo page and a signature from the country that
 * issued it. A phone held against the passport reads both, so the passport is shown to be real without asking
 * that country's records for anything. The face in front of the phone is then matched to the photo on the chip.
 *
 * The first two rows are not acted out. The reader in `src/chip` opens a session with a sample chip, reads its
 * files over encrypted commands and checks the signature on them, and the rows say what it found. On a phone the
 * same reader would be handed the NFC radio instead of the sample chip. The face match is still a stand-in.
 */
export default function ItinChip() {
  const person = usePersona();
  const country = person.itin?.country ?? 'Issuing country';
  const [read, setRead] = useState<SampleRead | 'failed' | null>(null);
  useEffect(() => {
    let here = true;
    readSample().then(
      (r) => here && setRead(r),
      () => here && setRead('failed'),
    );
    return () => {
      here = false;
    };
  }, []);
  const opened = read !== null && read !== 'failed';
  const genuine = opened && read.genuine;
  const sources: Source[] = [
    { title: 'Passport chip', sub: 'Read by this phone', icon: 'doc', result: opened ? 'Read' : 'Not read', tone: opened ? 'good' : 'plain' },
    { title: country, sub: 'Its signature on the chip', icon: 'building', result: genuine ? 'Genuine' : 'Not checked', tone: genuine ? 'good' : 'plain' },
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
      actions={<Button primary label={done && genuine ? 'Check with the IRS' : 'Reading the chip'} busy={!done || !genuine} onPress={() => router.replace('/itin-check')} sound="send" />}>
      <View style={{ marginTop: 18 }}>
        <Answers sources={sources} step={read === null ? 0 : step} />
      </View>
      {done && opened ? <Note>{`The sample chip was read with the real passport protocol: ${read.encrypted} encrypted commands, ${read.files} files, one signature.`}</Note> : null}
    </Screen>
  );
}
