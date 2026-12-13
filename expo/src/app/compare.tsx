import { Redirect, router } from 'expo-router';
import { useState } from 'react';

import { Toggle } from '../components/controls';
import { Button } from '../components/glass';
import { Screen } from '../components/screen';
import { chevron, Heading, Intro, Note, Row, Sheet, Status } from '../components/ui';
import { closeFlow } from '../navigation';
import { compare, difference } from '../records/compare';
import { openRecord } from '../records/directory';
import { type RecordId } from '../records/files';
import { Pull } from '../records/pull';
import { useWallet } from '../store';

export default function CompareRecords() {
  const { files, copies } = useWallet();
  const [id] = useState(() => difference(files)?.from);
  const [pulling, setPulling] = useState(false);
  const [skip, setSkip] = useState<RecordId[]>([]);
  const [nudge, setNudge] = useState(0);
  if (!id) return <Redirect href="/" />;
  const { source, title, offices, different, current, field } = compare(id, files);
  if (!source || !current) return <Redirect href="/" />;
  if (pulling) return <Pull id={id} file={source} done={() => setPulling(false)} />;
  const ready = source === copies[id];
  const resolved = !different.length;
  const chosen = different.filter((office) => !skip.includes(office));
  const review = () => router.push({ pathname: '/review-record', params: { id, target: chosen.join('-'), match: 'yes' } });
  const intro = resolved ? 'These offices now agree. Any older copies in your wallet stay as you pulled them.'
    : id === 'ssa' ? 'Some accounts still use your previous name. An update won’t change your printed ID.'
      : 'Check where your mail should go. Your mailing address can differ from your home.';
  return (
    <Screen title={title} nav="back" nudge={nudge}
      lead={resolved ? 'Your changes are in Activity.' : !chosen.length ? 'Choose at least one office to update.' : 'Nothing goes out until you approve.'}
      actions={
        resolved ? <Button primary label="Done" onPress={closeFlow} sound="back" />
          : !ready ? <Button primary label={`Pull a copy from ${source.short}`} icon="down" onPress={() => setPulling(true)} sound="send" />
            : <Button primary label={chosen.length > 1 ? 'Review both updates' : 'Review update'}
                disabled={!chosen.length} onDisabledPress={() => setNudge((n) => n + 1)} onPress={review} />
      }>
      <Intro>{intro}</Intro>
      <Heading>{`${source.agency} · ${source.updated}`}</Heading>
      <Sheet>
        <Row first title={current} sub={ready ? 'Open your copy' : copies[id] ? 'New version available' : 'Available to pull'}
          right={ready ? chevron : null} onPress={ready ? () => openRecord(id) : undefined} />
      </Sheet>
      <Heading>{resolved ? 'Updated records' : ready ? 'Choose who to update' : 'On file elsewhere'}</Heading>
      <Sheet>
        {offices.map((office, i) => {
          const file = files[office]!;
          const matches = current === file.fields[field];
          return (
            <Row key={office} first={!i} title={file.agency} sub={file.fields[field]} minHeight={72}
              right={matches ? <Status>Matches</Status> : ready ? (
                <Toggle label={`Update ${file.short}`} value={chosen.includes(office)}
                  onChange={(v) => setSkip(v ? skip.filter((key) => key !== office) : [...skip, office])} />
              ) : null} />
          );
        })}
      </Sheet>
      {resolved ? null : <Note>{ready ? 'If the source is wrong, ask that office to correct it first. Sending a mistake spreads it.' : 'Your wallet compares these details on your phone. Pull a copy to choose who gets an update.'}</Note>}
    </Screen>
  );
}
