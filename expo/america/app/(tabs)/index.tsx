import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Welcome } from '../../components/welcome';
import { Avatar, Button, Glass } from '../../../src/components/glass';
import { Mark } from '../../../src/components/marks';
import { Messages } from '../../../src/components/messages';
import { Tap } from '../../../src/components/motion';
import { Accounts } from '../../components/accounts';
import { Notification } from '../../../src/components/banner';
import { Screen } from '../../../src/components/screen';
import { PeekStack } from '../../../src/components/stack';
import { chevron, Heading, Icon, IconTile, Row, Sheet, Txt } from '../../../src/components/ui';
import { PERSONAS } from '../../../src/data';
import { formsFor } from '../../../src/forms/forms';
import { feel, timeline } from '../../../src/feel';
import { useShort } from '../../../src/frame';
import { difference } from '../../../src/records/compare';
import { openRecord } from '../../../src/records/directory';
import { dateInReview } from '../../../src/records/routes';
import { lockLine, useMessages } from '../../../src/notify/inbox';
import { interrupts } from '../../../src/notify/model';
import { beginErrand, clearQuestions, dismissReturnAlert, dismissReviewAlert, RETURN_NOTICE, receiveQuestions, seeNotice, useAsks, useFeature, usePersona, useRecordRequests, useReview, useWallet } from '../../../src/store';
import { onDenim, type } from '../../../src/theme';
import { available, sampleMark, verificationStart } from '../../../src/verifier/channel';
import { askFailure, readAsk, readPoster, Scanner, useExpiry } from '../../../src/verifier/code';
import type { Request } from '../../../src/verifier/questions';
import { usePlaying } from '../../../src/screens/playing';
import { openApp } from '../../../src/apps/phone';

export default function America() {
  const { surface } = useWallet();
  const { start } = useLocalSearchParams<{ start?: string }>();
  if (surface === 'accounts') return <Accounts />;
  if (surface !== 'wallet') return <Welcome />;
  if (start === 'income') return <Redirect href="/income-request" />;
  return <Home />;
}

const REVIEW_NOTICE = { agency: 'utah-dws', category: 'action_required', title: 'A review is due soon' } as const;

function ReviewAlert() {
  const found = useReview();
  const { alerts } = useWallet();
  const insets = useSafeAreaInsets();
  const [now] = useState(Date.now);
  const waiting = !!found?.renewal.alert && found.renewal.status === 'due' && interrupts(alerts, REVIEW_NOTICE, now);
  const [arrived, setArrived] = useState(false);
  useEffect(() => {
    if (waiting) return timeline([[1500, () => { setArrived(true); feel('tick', 'light'); }]]);
  }, [waiting]);
  if (!found || !waiting || !arrived) return null;
  const open = () => {
    dismissReviewAlert();
    seeNotice('renewal');
    router.push('/renewal');
  };
  return <Notification top={Math.max(insets.top, 10) + 34} message={lockLine(REVIEW_NOTICE, alerts.names)} onPress={open} dismiss={dismissReviewAlert} />;
}

function ReturnAlert() {
  const { alerts, returnFiled } = useWallet();
  const insets = useSafeAreaInsets();
  const waiting = !!returnFiled?.alert && returnFiled.answer === null;
  const [arrived, setArrived] = useState(false);
  useEffect(() => {
    if (waiting) return timeline([[1500, () => { setArrived(true); feel('tick', 'light'); }]]);
  }, [waiting]);
  if (!waiting || !arrived) return null;
  const open = () => {
    dismissReturnAlert();
    seeNotice('return-filed');
    router.push('/return-filed');
  };
  return <Notification top={Math.max(insets.top, 10) + 34} message={lockLine(RETURN_NOTICE, alerts.names)} onPress={open} dismiss={dismissReturnAlert} />;
}

/** America: what agencies have for you, newest first, then the cards they gave you. */
function Home() {
  const { files, copies, log, scenario, incoming, returnFiled, proof, sent, order } = useWallet();
  const person = usePersona();
  const messages = useMessages();
  const [now] = useState(Date.now);
  const mismatch = difference(files);
  const birthDate = copies.dmv?.fields['Date of birth'];
  const datesDiffer = birthDate && birthDate !== files.state?.fields['Date of birth'];
  const dateStatus = dateInReview(log) ? 'Date in review' : 'Dates differ';
  const comparison = mismatch?.label ?? (datesDiffer ? dateStatus : undefined);
  const asking = useFeature('verifySomeone');
  const proofs = useFeature('yourProofs');
  const canScan = available && (asking || proofs);
  const pending = incoming?.request;
  const [scanning, setScanning] = useState(false);
  const accept = useCallback((request: Request) => {
    if (!receiveQuestions(request)) return false;
    setScanning(false);
    router.push('/answer');
    return true;
  }, []);
  const read = useMemo(() => readAsk(accept), [accept]);
  const poster = useMemo(() => readPoster((need) => { setScanning(false); beginErrand(need); router.push('/checklist'); }), []);
  const expire = useCallback(() => {
    if (pending) clearQuestions(pending);
  }, [pending]);
  useExpiry(pending?.expires, expire);
  const playing = usePlaying(order.length);
  const short = useShort();
  const scan = () => pending ? router.push('/answer') : setScanning(true);
  const scanLabel = pending ? 'Review request' : 'Scan a request';
  const filed = returnFiled?.answer === null;
  const smallAction = pending ? `${PERSONAS[pending.asker].first} is asking` : filed ? 'Did you file this?' : comparison;
  const shown = messages.slice(0, short ? 2 : 3);
  const unread = messages.filter((m) => !m.read).length;
  const forms = formsFor(files).filter((form) => !sent[form.id]).length;
  const requests = useAsks().length + useRecordRequests().length;
  const waiting = [forms ? `${forms} to sign` : null, requests ? `${requests} ${requests === 1 ? 'request' : 'requests'}` : null].filter(Boolean).join(' · ');

  if (!playing) return null;
  return (
    <Screen
      title="America"
      mark={verificationStart(scenario) ? sampleMark : undefined}
      tabs="Home"
      overlay={scanning ? <Scanner side="request" title="Scan a request" failure={askFailure} read={read} link={poster} cancel={() => setScanning(false)} /> : returnFiled?.alert ? <ReturnAlert key={playing} /> : <ReviewAlert key={playing} />}
      besideTitle={smallAction ? (
        <Tap accessibilityRole="button" accessibilityLabel={smallAction} style={{ height: 44, marginVertical: -2, justifyContent: 'center' }} onPress={pending ? scan : filed ? () => router.push('/return-filed') : () => mismatch ? router.push('/compare') : openRecord('dmv')}>
          <Glass radius={18} style={{ height: 36, paddingLeft: 14, paddingRight: 9, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Txt style={[type(14, 18, 600, '#FFFFFF'), onDenim]}>{smallAction}</Txt>
            <Icon name="next" size={16} color="#FFFFFF" />
          </Glass>
        </Tap>
      ) : null}
      right={(
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {canScan ? (
            <Tap accessibilityRole="button" accessibilityLabel={scanLabel} onPress={scan}>
              <Glass radius={22} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="qr" size={22} color="#FFFFFF" />
              </Glass>
            </Tap>
          ) : null}
          <Avatar initials={person.initials} onPress={() => router.push('/account')} />
        </View>
      )}
      stack={order.length ? <PeekStack key={playing} ids={order} step={short ? 44 : 54} /> : null}
      actions={<Button label="Add a credential or relationship" icon="plus" onPress={() => router.push('/add')} />}>
      <Heading mt={10} right={
        <Tap accessibilityRole="button" accessibilityLabel={`All messages${unread ? `, ${unread} new` : ''}`} onPress={() => router.push('/notifications')} style={{ minHeight: 44, marginVertical: -12, marginRight: -8, paddingHorizontal: 8, justifyContent: 'center' }}>
          <Txt style={[type(14, 18, 600, '#FFFFFF'), onDenim]}>See all</Txt>
        </Tap>
      }>{unread ? `Messages · ${unread} new` : 'Messages'}</Heading>
      {shown.length ? <Messages items={shown} now={now} /> : <Sheet><Row first minHeight={66} left={<IconTile name="mail" />} title="No messages yet" sub="Agencies you use will reach you here." /></Sheet>}
      <Sheet mt={10}>
        <Row first minHeight={58} left={<Mark name="login" />} title={person.name} sub={proof === 'preset' ? 'Verified with Login' : 'Verified with Login today'} right={chevron} onPress={() => openApp('login', 'person')} />
        {waiting ? <Row minHeight={58} left={<IconTile name="doc" size={38} />} title="Forms and requests" sub={waiting} right={chevron} onPress={() => router.navigate('/forms')} /> : null}
      </Sheet>
    </Screen>
  );
}
