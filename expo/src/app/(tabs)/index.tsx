import { Redirect, router, useFocusEffect, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FullCard } from '../../components/cards';
import { geometry } from '../../components/faces/geometry';
import { Avatar, Button, Glass } from '../../components/glass';
import { Tap } from '../../components/motion';
import { Accounts } from '../../components/portal/accounts';
import { IRS } from '../../components/portal/irs';
import { BackToIrs, openRealIrs, useRealIrs } from '../../components/portal/real-irs';
import { Notification, Review } from '../../components/portal/review';
import { Vouch } from '../../components/portal/vouch';
import { Screen } from '../../components/screen';
import { Start } from '../../components/start';
import { PeekStack } from '../../components/stack';
import { Icon, Txt } from '../../components/ui';
import { heldFor, PERSONAS } from '../../data';
import { feel, timeline } from '../../feel';
import { useFrame, useShort } from '../../frame';
import { difference } from '../../records/compare';
import { openRecord } from '../../records/directory';
import { dateInReview } from '../../records/routes';
import { lockLine } from '../../notify/inbox';
import { interrupts } from '../../notify/model';
import { beginErrand, clearQuestions, dismissReturnAlert, dismissReviewAlert, RETURN_NOTICE, receiveQuestions, seeNotice, takeLanding, useAnswer, useDelegates, useFeature, usePersona, useReview, useSender, useWallet } from '../../store';
import { C, onDenim, type } from '../../theme';
import { available, sampleMark, verificationStart } from '../../verifier/channel';
import { askFailure, readAsk, readPoster, Scanner, useExpiry } from '../../verifier/code';
import type { Request } from '../../verifier/questions';

export default function Wallet() {
  const { surface, sessions, proof } = useWallet();
  const { start } = useLocalSearchParams<{ start?: string }>();
  const realIrs = useRealIrs();
  const sender = useSender();
  if (surface === 'wallet' && start === 'income') return <Redirect href="/income-request" />;
  if (surface === 'wallet') return <VerifiedWallet />;
  // Someone who starts in the Trump Accounts app is offered Treasury's ID check by Login.gov, not the IRS sign-in.
  if (surface === 'accounts' && !proof) return <Accounts />;
  if (surface === 'login' && sender === 'accounts' && !proof) return <Vouch />;
  // With the real IRS app on the phone, its pages are never imitated here: an unverified person starts at
  // Login.gov, and a verified one is handed to the IRS app.
  if (realIrs === undefined) return null;
  if (realIrs) return proof ? <BackToIrs /> : <Start cancel={openRealIrs} />;
  if (surface === 'login') return <Start />;
  if (surface === 'review' && sessions[0] && !sessions[0].ended) return <Review session={sessions[0]} />;
  return <IRS />;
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

function VerifiedWallet() {
  const { opening, order, children, files, copies, log, scenario, incoming, returnFiled } = useWallet();
  useEffect(() => {
    const to = takeLanding();
    if (to) router.navigate(to);
  }, [opening]);
  const person = usePersona();
  const delegates = useDelegates();
  const mismatch = difference(files);
  const birthDate = copies.dmv?.fields['Date of birth'];
  const datesDiffer = birthDate && birthDate !== files.state?.fields['Date of birth'];
  const dateStatus = dateInReview(log) ? 'Date in review' : 'Dates differ';
  const comparison = mismatch?.label ?? (datesDiffer ? dateStatus : undefined);
  const frame = useFrame();
  const insets = useSafeAreaInsets();
  const count = order.length;

  // The opening plays again when the person changes, a card is added or a replay is asked for, but only once the
  // wallet is back in view. A new card comes up out of the pocket with the rest.
  const want = `${person.id}-${opening}-${count}`;
  const focused = useIsFocused();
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
  const [playing, setPlaying] = useState(focused ? want : '');
  useFocusEffect(useCallback(() => setPlaying(want), [want]));

  // Every card counts: the one on top, the tucked ones, and the ones held for a child.
  const held = heldFor(children, useAnswer('claim') === 'Shared');
  const kids = children.length === 1 ? 'child' : 'children';
  // The line has to fit on one row, so it says less about each thing when there is more to say.
  const summary = [`${1 + count + held} ${1 + count + held === 1 ? 'card' : 'cards'}`, held ? `${held} ${delegates.length ? 'for' : 'held for'} your ${kids}` : null, delegates.length ? `${delegates.length} acting for you` : null, held || delegates.length ? null : 'last checked today'].filter(Boolean).join(' · ');

  const short = useShort();
  const usable = frame.height - Math.max(insets.top, 10) - Math.max(insets.bottom, 14);
  const header = 78 + (short ? 8 : 54);
  const pocket = 91;
  const tabs = 79;
  const space = usable - header - pocket - tabs - 8;
  const full = geometry('person', frame.width - 40).height;
  const strip = short && count >= 7 ? 40 : 44;
  const showCount = space >= full + 28 + count * 40;
  const compact = count > 7 && space < 86 + count * 40;
  const room = space - (showCount ? 28 : 0) + (compact ? 62 : 0);
  const height = Math.max(compact ? 78 : 86, Math.min(full, room - count * strip));
  const step = Math.max(28, Math.min(count < 6 ? 66 : 54, Math.floor((room - height) / count)));
  const scan = () => pending ? router.push('/answer') : setScanning(true);
  const scanLabel = pending ? 'Review request' : 'Scan a request';
  const filed = returnFiled?.answer === null;
  const smallAction = pending ? `${PERSONAS[pending.asker].first} is asking` : filed ? 'Did you file this?' : comparison;

  if (!playing) return null;
  return (
    <Screen
      title="Wallet"
      mark={verificationStart(scenario) ? sampleMark : undefined}
      nav={compact ? 'plus' : undefined}
      tabs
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
      stack={<PeekStack key={playing} ids={order} step={step} />}
      card={<FullCard key={playing} arrive="drop" delay={140} stamp quietStamp height={height} tilt="free" onPress={() => router.push('/person')} design="person" />}
      actions={compact ? null : (
        <>
          <Button label="Add a credential or relationship" icon="plus" onPress={() => router.push('/add')} />
          {!showCount ? null : (
            <Txt style={[type(13, 18, 400, C.soft), onDenim, { textAlign: 'center' }]}>
              {summary}
            </Txt>
          )}
        </>
      )}
    />
  );
}
