import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { Button, Glass } from '../../src/components/glass';
import { Tap } from '../../src/components/motion';
import { Screen } from '../../src/components/screen';
import { Heading, Icon, IconTile, Intro, Note, Row, Sheet, Txt } from '../../src/components/ui';
import { closeFlow } from '../../src/navigation';
import { Document } from '../../src/records/document';
import { ExportCopy } from '../../src/records/export-copy';
import { isRecordId, type AgencyFile, type RecordId } from '../../src/records/files';
import { Pull } from '../../src/records/pull';
import { dateInReview, sharedWith } from '../../src/records/routes';
import { useWallet } from '../../src/store';
import { look } from '../../src/look';
import { type } from '../../src/theme';

export default function RecordScreen() {
  const { id, about } = useLocalSearchParams<{ id?: string; about?: string }>();
  const { files } = useWallet();
  const file = isRecordId(id) && files[id];
  if (!file) return <Redirect href="/records" />;
  return <RecordView id={id} file={file} about={about === 'yes'} />;
}

function RecordView({ id, file, about }: { id: RecordId; file: AgencyFile; about: boolean }) {
  const { copies, files, log } = useWallet();
  const copy = copies[id];
  const [returnToCopy] = useState(about && !!copy);
  const [pulling, setPulling] = useState(false);
  const [fresh, setFresh] = useState(false);
  if (pulling) return <Pull id={id} file={file} done={() => {
    if (returnToCopy) closeFlow('/records');
    else { setFresh(true); setPulling(false); }
  }} />;
  if (!copy || (about && !fresh)) return <Source id={id} file={file} pull={() => setPulling(true)} />;
  const stale = copy !== file;
  const mismatch = id === 'dmv' && copy.fields['Date of birth'] !== files.state?.fields['Date of birth'];
  return (
    <Screen title="Your copy" nav="back" backSound="cardIn" right={<AboutRecord id={id} file={file} />}
      actions={<ExportCopy key={stale ? 'older' : 'current'} id={id} copy={copy} />}>
      {stale ? <Intro>Older copy. Tap the info button to get the latest version.</Intro> : null}
      <Document id={id} file={copy} fresh={fresh} />
      {mismatch ? (
        <Sheet mt={12}>
          <Row first title={dateInReview(log) ? 'Correction in review' : 'Dates differ'}
            sub={`Your passport shows ${files.state?.fields['Date of birth']}. The DMV has ${copy.fields['Date of birth']}.`} />
        </Sheet>
      ) : null}
    </Screen>
  );
}

function AboutRecord({ id, file }: { id: RecordId; file: AgencyFile }) {
  return (
    <Tap accessibilityRole="button" accessibilityLabel={`About this record from ${file.agency}`} scale={0.9}
      onPress={() => router.push({ pathname: '/record', params: { id, about: 'yes' } })}>
      <Glass radius={22} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="info" size={23} color={look().control} />
      </Glass>
    </Tap>
  );
}

function Source({ id, file, pull }: { id: RecordId; file: AgencyFile; pull: () => void }) {
  const { files, copies, log } = useWallet();
  const copy = copies[id];
  const title = file.agency.length > 20 ? file.short : file.agency;
  const state = !copy ? 'Not pulled' : file === copy ? 'In wallet' : 'New version';
  const status = sharedWith(id, log, files);
  const latest = copy === file;
  return (
    <Screen title={title} nav={copy ? 'close' : 'back'}
      lead={copy && !latest ? 'A new copy replaces the one in Documents.' : 'Only you get this copy.'}
      actions={latest ? <Button primary label="Back to your copy" onPress={closeFlow} sound="back" />
        : <Button primary label={copy ? 'Pull a new copy' : 'Pull a copy'} icon="down" onPress={pull} sound="send" />}>
      {file.agency !== title ? <Intro>{file.agency}</Intro> : null}
      <Heading>What’s on file</Heading>
      <Sheet><Txt style={[type(15.5, 22), { padding: 16 }]}>{file.holds}</Txt></Sheet>
      <Heading>{copy ? 'At the agency' : 'Available to pull'}</Heading>
      <Sheet>
        <Row first left={<IconTile name="doc" />} title={file.title} sub={`Updated ${file.updated} · ${state}`} />
        <Row title="Your copy" sub={file.csv ? `Full record as a PDF or ${file.csv.toLowerCase()} as a CSV.` : 'PDF document to read, print or save.'} />
        {status ? <Row title="Approved requests" sub={status} /> : null}
      </Sheet>
      <Heading>How to get it today</Heading>
      <Sheet><Txt style={[type(15, 21), { padding: 16 }]}>{file.today}</Txt></Sheet>
      <Note>This connection is a proposal. Login with America would verify you without keeping your record.</Note>
    </Screen>
  );
}
