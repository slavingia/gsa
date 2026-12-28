import { Redirect, useLocalSearchParams } from 'expo-router';

import { Screen } from '../../src/components/screen';
import { Heading, Intro, Note, Sheet } from '../../src/components/ui';
import { useShort } from '../../src/frame';
import { AgencyRow, inGroup } from '../../src/records/directory';
import { GROUPS } from '../../src/records/files';
import { useWallet } from '../../src/store';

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
