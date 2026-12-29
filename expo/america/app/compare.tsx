import { Redirect } from 'expo-router';
import { useState } from 'react';

import { Button } from '../../src/components/glass';
import { Screen } from '../../src/components/screen';
import { chevron, Heading, Intro, Note, Row, Sheet, Status } from '../../src/components/ui';
import { closeFlow } from '../../src/navigation';
import { compare, difference } from '../../src/records/compare';
import { openRecord, openRequest } from '../../src/records/directory';
import { useRecordRequests, useWallet } from '../../src/store';
import { C } from '../../src/theme';

export default function CompareRecords() {
  const { files } = useWallet();
  const questions = useRecordRequests();
  const [id] = useState(() => difference(files)?.from);
  if (!id) return <Redirect href="/" />;
  const { source, title, offices, different, current, field } = compare(id, files);
  if (!source || !current) return <Redirect href="/" />;
  const resolved = !different.length;
  const intro = resolved ? 'These offices now agree. Copies in your wallet stay as you pulled them.'
    : id === 'ssa' ? 'Some accounts still use your previous name. An update won’t change your printed ID.'
      : 'Check where your mail should go. Your mailing address can differ from your home.';
  return (
    <Screen title={title} nav="back" lead={resolved ? 'Your approvals are in Activity.' : 'Comparing records shares nothing.'}
      actions={<Button primary label="Done" onPress={closeFlow} sound="back" />}>
      <Intro>{intro}</Intro>
      <Heading>{`${source.agency} · ${source.updated}`}</Heading>
      <Sheet>
        <Row first title={current} sub={`View ${source.short} record`} right={chevron} onPress={() => openRecord(id)} />
      </Sheet>
      <Heading>On file elsewhere</Heading>
      <Sheet>
        {offices.map((office, i) => {
          const file = files[office]!;
          const matches = current === file.fields[field];
          const request = questions.find((item) => item.from === id && item.to === office && item.update === field);
          return (
            <Row key={office} first={!i} title={file.agency} sub={file.fields[field]} minHeight={72}
              label={`${file.agency}. ${file.fields[field]}. Review request`}
              right={matches ? <Status>Matches</Status> : request ? <Status color={C.blue}>Review request</Status> : <Status color={C.ink2}>Differs</Status>}
              onPress={!matches && request ? () => openRequest(request.id) : undefined} />
          );
        })}
      </Sheet>
      {resolved ? null : <Note>Open requests also appear in Forms. If a record is wrong, ask the source to correct it first.</Note>}
    </Screen>
  );
}
