import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Glass } from '../components/glass';
import { Tap } from '../components/motion';
import { Screen } from '../components/screen';
import { chevron, Heading, Icon, IconTile, Intro, Note, Row, Sheet, Txt } from '../components/ui';
import { useShort } from '../frame';
import { closeFlow } from '../navigation';
import { choices, sharedWith, sharingOptions } from '../records/routes';
import { Document } from '../records/document';
import { isRecordId, type AgencyFile, type RecordId } from '../records/files';
import { Pull } from '../records/pull';
import { useWallet } from '../store';
import { type } from '../theme';

export default function RecordScreen() {
  const { id, about } = useLocalSearchParams<{ id?: string; about?: string }>();
  const { files } = useWallet();
  const file = isRecordId(id) && files[id];
  if (!file) return <Redirect href="/records" />;
  return <RecordView id={id} file={file} about={about === 'yes'} />;
}

function RecordView({ id, file, about }: { id: RecordId; file: AgencyFile; about: boolean }) {
  const { copies, log, files } = useWallet();
  const shared = sharedWith(id, log, files);
  const copy = copies[id];
  const short = useShort();
  const [pulling, setPulling] = useState(false);
  const [fresh, setFresh] = useState(false);
  const pull = () => setPulling(true);
  if (pulling) return <Pull id={id} file={file} done={() => { setFresh(true); setPulling(false); }} />;
  if (!copy || about) return <Source id={id} file={file} pull={pull} />;
  const stale = copy !== file;
  return (
    <Screen title="Your copy" nav="back" backSound="cardIn" right={<AboutRecord id={id} file={file} />}
      lead={stale ? 'The source has a newer version.' : short ? undefined : 'You can find this copy in Records.'}
      actions={<DocumentActions id={id} file={file} pull={pull} />}>
      {shared ? <Intro>{shared}</Intro> : null}
      <Document id={id} file={copy} fresh={fresh} />
      <RecordDetail id={id} />
    </Screen>
  );
}

function AboutRecord({ id, file }: { id: RecordId; file: AgencyFile }) {
  return (
    <Tap accessibilityRole="button" accessibilityLabel={`About this record from ${file.agency}`} scale={0.9}
      onPress={() => router.push({ pathname: '/record', params: { id, about: 'yes' } })}>
      <Glass radius={22} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="info" size={23} color="#FFFFFF" />
      </Glass>
    </Tap>
  );
}

function Source({ id, file, pull }: { id: RecordId; file: AgencyFile; pull: () => void }) {
  const { files, copies, log } = useWallet();
  const copy = copies[id];
  const title = file.agency.length > 20 ? file.short : file.agency;
  const state = !copy ? 'Not pulled' : file === copy ? 'In wallet' : 'New version';
  const shared = sharedWith(id, log, files);
  const status = shared || sharingOptions(id, files, log);
  return (
    <Screen title={title} nav={copy ? 'close' : 'back'}
      lead={copy ? 'Your copy stays as it was when you pulled it.' : 'Pulling a copy shares nothing with others.'}
      actions={copy ? <Button primary label="Back to your copy" onPress={closeFlow} sound="back" /> : <Button primary label="Pull a copy" icon="down" onPress={pull} sound="send" />}>
      {file.agency !== title ? <Intro>{file.agency}</Intro> : null}
      <Heading>{copy ? 'At the agency' : 'Available to pull'}</Heading>
      <Sheet>
        <Row first left={<IconTile name="doc" />} title={file.title} sub={`Updated ${file.updated} · ${state}`} />
        <Row title="What’s on file" sub={file.holds} />
        <Row title="Sharing" sub={status} />
      </Sheet>
      <Heading>How to get it today</Heading>
      <Sheet><Txt style={[type(15, 21), { padding: 16 }]}>{file.today}</Txt></Sheet>
      <Note>Most agencies can’t send a copy this way today. Login.gov would verify you without keeping the record.</Note>
    </Screen>
  );
}

function DocumentActions({ id, file, pull }: { id: RecordId; file: AgencyFile; pull: () => void }) {
  const { copies, files, log, sending } = useWallet();
  if (file !== copies[id]) return <Button primary label="Pull a new copy" icon="down" onPress={pull} sound="send" />;
  if (id === 'dmv' && !log.some((e) => e.receipt?.correction) && !sending?.delivery.plan.correction) {
    return <Button primary label="Ask the DMV to fix it" onPress={() => router.push('/correct-record')} />;
  }
  if (id === 'census') return <Button primary icon="lock" label="IRS address check · Blocked" onPress={() => router.push('/census-limit')} />;
  if (choices(id, files).length) return <Button primary label="Choose where to send" icon="up" onPress={() => router.push({ pathname: '/send-record', params: { id } })} />;
  return <Button primary label="Done" onPress={closeFlow} sound="cardIn" />;
}

function RecordDetail({ id }: { id: RecordId }) {
  const { files, log, sending } = useWallet();
  if (id === 'dmv') {
    const requested = log.some((e) => e.receipt?.correction);
    return (
      <View>
        <Heading>Dates differ</Heading>
        <Sheet>
          <Row first title={`Passport · ${files.state?.fields['Date of birth']}`}
            sub={requested || sending?.delivery.plan.correction
              ? 'Only the DMV can change its file.'
              : 'The DMV has a different date of birth. A wrong date could spread if you sent it.'} />
          {requested || sending?.delivery.plan.correction ? <Row title={requested ? 'Correction in review' : 'Request on its way'} /> : null}
        </Sheet>
      </View>
    );
  }
  if (id === 'usps') {
    return (
      <Sheet mt={12}>
        <Row first title="Review your home address" sub="Confirm a move before forwarding mail there." right={chevron} onPress={() => router.push('/person')} />
      </Sheet>
    );
  }
  if (id === 'state') {
    return (
      <Sheet mt={12}>
        <Row first title="Show your passport" sub="Choose what to show in person." right={chevron} onPress={() => router.push('/passport')} />
      </Sheet>
    );
  }
  const note = files[id]?.private;
  return note ? <Note>{id === 'census' ? note : `For you only. ${note}`}</Note> : null;
}
