import { useIsFocused } from 'expo-router';
import { View } from 'react-native';

import { Answers, useAnswers, type Source } from '../components/checks';
import { Button } from '../components/glass';
import { Screen } from '../components/screen';
import { Intro } from '../components/ui';
import { feel } from '../feel';
import { pullRecord, usePersona } from '../store';
import { type AgencyFile, type RecordId } from './files';

export function Pull({ id, file, done }: { id: RecordId; file: AgencyFile; done: () => void }) {
  const person = usePersona();
  const focused = useIsFocused();
  const sources: Source[] = [
    { title: 'Login with America', sub: person.name, icon: 'person', result: 'Verified' },
    { title: file.short, sub: file.title, icon: 'building', result: 'Signed' },
  ];
  const step = useAnswers(sources.length, {
    onLast() {
      if (focused) pullRecord(id, file);
    },
    onDone() {
      if (!focused) return;
      feel('success', 'success');
      done();
    },
  });
  return (
    <Screen title="Pull a copy" nav="close" lead="Only this phone keeps the copy."
      actions={<Button primary label="Getting your record" busy />}>
      <Intro>{`Asking ${file.agency} for a copy just for you.`}</Intro>
      <View style={{ marginTop: 16 }}><Answers sources={sources} step={step} /></View>
    </Screen>
  );
}
