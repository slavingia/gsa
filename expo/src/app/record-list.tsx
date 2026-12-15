import { Redirect, useLocalSearchParams } from 'expo-router';

import { Screen } from '../components/screen';
import { Heading, Intro, Note, Sheet } from '../components/ui';
import { useShort } from '../frame';
import { AgencyRow, inGroup } from '../records/directory';
import { GROUPS } from '../records/files';
import { useWallet } from '../store';

export default function RecordList() {
  const { group } = useLocalSearchParams<{ group?: string }>();
  const { files, copies } = useWallet();
  const short = useShort();
  const topic = GROUPS.find((_, i) => String(i) === group);
  if (!topic) return <Redirect href="/records" />;
  const ids = inGroup(topic, files);
  if (!ids.length) return <Redirect href="/records" />;
  const count = inGroup(topic, copies).length;
  return (
    <Screen title={topic.title} nav="back">
      <Intro>{`${count} of ${ids.length} in your wallet. Choose an agency.`}</Intro>
      <Heading>Last updated at the source</Heading>
      <Sheet>
        {ids.map((id, i) => <AgencyRow key={id} id={id} first={!i} />)}
      </Sheet>
      {short ? null : <Note>Each office keeps its own records. You choose which copies to keep.</Note>}
    </Screen>
  );
}
