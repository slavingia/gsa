import { Redirect, router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Answers, useAnswers, type Source } from '../components/checks';
import { Button } from '../components/glass';
import { Screen } from '../components/screen';
import { chevron, Heading, IconTile, Intro, Note, Row, Sheet, Txt } from '../components/ui';
import { feel } from '../feel';
import { useShort } from '../frame';
import { closeFlow } from '../navigation';
import { choices, sharedWith } from '../records/routes';
import { Document } from '../records/document';
import { isRecordId, type AgencyFile, type RecordId } from '../records/files';
import { pullRecord, usePersona, useWallet } from '../store';
import { type } from '../theme';

export default function RecordScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { files } = useWallet();
  const file = isRecordId(id) && files[id];
  if (!file) return <Redirect href="/records" />;
  return <RecordView id={id} file={file} />;
}

function RecordView({ id, file }: { id: RecordId; file: AgencyFile }) {
  const { copies, log, files } = useWallet();
  const shared = sharedWith(id, log, files);
  const copy = copies[id];
  const short = useShort();
  const [pulling, setPulling] = useState(false);
  const [fresh, setFresh] = useState(false);
  const pull = () => setPulling(true);
  const title = file.agency.length > 20 ? file.short : file.agency;
  if (pulling) return <Pull id={id} file={file} done={() => { setFresh(true); setPulling(false); }} />;
  if (!copy) {
    return (
      <Screen title={title} nav="back" lead="Pulling a copy shares nothing with others."
        actions={<Button primary label="Pull a copy" icon="down" onPress={pull} sound="send" />}>
        {shared || file.agency !== title ? <Intro>{shared || file.agency}</Intro> : null}
        <Heading>Available to pull</Heading>
        <Sheet>
          <Row first left={<IconTile name="doc" />} title={file.title} sub={`Updated ${file.updated} · Not pulled`} />
          <Row title="What’s on file" sub={file.holds} />
        </Sheet>
        <Heading>How to get it today</Heading>
        <Sheet><Txt style={[type(15, 21), { padding: 16 }]}>{file.today}</Txt></Sheet>
        <Note>Most agencies can’t send a copy this way today. Login.gov would verify you without keeping the record.</Note>
      </Screen>
    );
  }
  const stale = copy !== file;
  return (
    <Screen title="Your copy" nav="back" backSound="cardIn" lead={stale ? 'The source has a newer version.' : short ? undefined : 'You can find this copy in Records.'}
      actions={<DocumentActions id={id} file={file} pull={pull} />}>
      {shared ? <Intro>{shared}</Intro> : null}
      <Document id={id} file={copy} fresh={fresh} />
      <RecordDetail id={id} />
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

function Pull({ id, file, done }: { id: RecordId; file: AgencyFile; done: () => void }) {
  const person = usePersona();
  const focused = useIsFocused();
  const sources: Source[] = [
    { title: 'Login.gov', sub: person.name, icon: 'person', result: 'Verified' },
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
    <Screen title="Pull a copy" nav="close" lead="Login.gov keeps no copy."
      actions={<Button primary label="Getting your record" busy />}>
      <Intro>{`Asking ${file.agency} for a copy just for you.`}</Intro>
      <View style={{ marginTop: 16 }}><Answers sources={sources} step={step} /></View>
    </Screen>
  );
}
