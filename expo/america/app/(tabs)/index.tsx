import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Welcome } from '../../components/welcome';
import { Glass, ProfileButton } from '../../../src/components/glass';
import { Tap } from '../../../src/components/motion';
import { Accounts } from '../../components/accounts';
import { Attention } from '../../components/attention';
import { Review } from '../../components/review';
import { Vouch } from '../../components/vouch';
import { answer } from '../../../src/ask/answers';
import { useKnown } from '../../../src/ask/known';
import { useSky } from '../../../src/components/america/sky';
import { AskDock } from '../../../src/components/ask-dock';
import { Notification } from '../../../src/components/banner';
import { Screen } from '../../../src/components/screen';
import { Icon, Row, Sheet, Txt } from '../../../src/components/ui';
import { PERSONAS } from '../../../src/data';
import { feel, timeline } from '../../../src/feel';
import { useShort } from '../../../src/frame';
import { difference } from '../../../src/records/compare';
import { openRecord } from '../../../src/records/directory';
import { dateInReview } from '../../../src/records/routes';
import { lockLine } from '../../../src/notify/inbox';
import { interrupts, when } from '../../../src/notify/model';
import { beginErrand, clearQuestions, dismissReturnAlert, dismissReviewAlert, RETURN_NOTICE, receiveQuestions, seeNotice, useFeature, usePersona, useReview, useWallet } from '../../../src/store';
import { look } from '../../../src/look';
import { greeting } from '../../../src/sun';
import { C, type } from '../../../src/theme';
import { available, sampleMark, verificationStart } from '../../../src/verifier/channel';
import { askFailure, readAsk, readPoster, Scanner, useExpiry } from '../../../src/verifier/code';
import type { Request } from '../../../src/verifier/questions';
import { usePlaying } from '../../../src/screens/playing';

export default function America() {
  const { surface, sessions, sender } = useWallet();
  const { start } = useLocalSearchParams<{ start?: string }>();
  if (surface === 'accounts') return <Accounts />;
  // Nobody is verified yet: the welcome, or Treasury’s offer for someone who came from its app.
  if (surface === 'start') return sender === 'accounts' ? <Vouch /> : <Welcome />;
  if (surface === 'review' && sessions[0] && !sessions[0].ended) return <Review session={sessions[0]} />;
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

/**
 * Home: the sky for the hour, a greeting, and what the person has asked, newest first (Sahil, 2026-12-28: clean,
 * and a list of chats). The one thing that needs them stands above the list while it lasts. Nothing else is here.
 * Forms, records and family are reached by asking, the cards are in Wallet, and the line to ask on is at the bottom
 * of every tab. Someone who has asked nothing yet has the greeting and the sky.
 */
function Home() {
  const { files, copies, log, scenario, incoming, returnFiled, order, approval, proof, back, chats } = useWallet();
  const known = useKnown();
  const [now] = useState(Date.now);
  const person = usePersona();
  const mismatch = difference(files);
  const birthDate = copies.dmv?.fields['Date of birth'];
  const datesDiffer = birthDate && birthDate !== files.state?.fields['Date of birth'];
  const reviewing = dateInReview(log);
  const asking = useFeature('verifySomeone');
  const proofs = useFeature('yourProofs');
  // A sign-in on a computer that is waiting for this phone. It is answered from here when its alert was missed.
  const elsewhere = useFeature('computerSignIn') && approval?.state === 'open';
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
  // One thing at a time asks for the person: a sign-in waiting on this phone, someone waiting on an answer, a return to confirm, then records that disagree.
  const attention = elsewhere ? <Attention title="Someone is signing in" about="A computer is waiting for this phone." action="Answer" onPress={() => router.push('/approve')} />
    : pending ? <Attention title={`${PERSONAS[pending.asker].first} is asking`} about="Answer or decline before the request runs out." action="Answer" onPress={scan} />
    : filed ? <Attention title="Did you file this?" about="A tax return was filed in your name." action="Answer" onPress={() => router.push('/return-filed')} />
      : mismatch ? <Attention title={mismatch.label} about={mismatch.about} action="Fix" onPress={() => router.push('/compare')} />
        : datesDiffer && reviewing ? <Attention title="Date in review" about="The DMV is checking the birth date from your passport." onPress={() => openRecord('dmv')} />
          : datesDiffer ? <Attention title="Dates differ" about="Your license and your passport show different birth dates." action="Fix" onPress={() => openRecord('dmv')} />
            : null;
  // The sky for the hour, and a greeting to go with it: Hello to someone new, Welcome back to someone returning.
  const { at, sky } = useSky();
  const [lead, name] = greeting(at, person.first, back ? 'back' : proof === 'preset' ? 'again' : 'first');

  if (!playing) return null;
  return (
    <Screen
      title={`${lead} ${name}`}
      mark={verificationStart(scenario) ? sampleMark : undefined}
      tabs="Home"
      overlay={scanning ? <Scanner side="request" title="Scan a request" failure={askFailure} read={read} link={poster} cancel={() => setScanning(false)} /> : returnFiled?.alert ? <ReturnAlert key={playing} /> : <ReviewAlert key={playing} />}
      right={<ProfileButton onPress={() => router.push('/account')} />}
      hero={{ lead, name, sky }}
      // The greeting and what is under it come up again when the opening sets its flag down.
      replay={playing}
      // Scanning a request is one round button beside the line to ask on, where the wallet has its +.
      dock={(
        <AskDock
          trailing={canScan ? (
            <Tap accessibilityRole="button" accessibilityLabel={scanLabel} onPress={scan} scale={0.92}>
              <Glass radius={26} style={{ width: 52, height: 52, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="share" size={23} color={look().control} />
              </Glass>
            </Tap>
          ) : undefined}
        />
      )}>
      {attention}
      {chats.length ? (
        <Sheet mt={attention ? 12 : short ? 4 : 14}>
          {chats.map((chat, i) => {
            const time = when(chat.at, now);
            // The answer as it stands now, which is what opening the chat shows.
            const said = answer(chat.asked[chat.asked.length - 1], known).text;
            return (
              <Row
                key={chat.id}
                first={i === 0}
                minHeight={62}
                title={chat.asked[0]}
                sub={said}
                lines={1}
                label={`${chat.asked[0]} ${said} ${time}.`}
                right={<Txt style={type(12.5, 16, 400, C.ink2)}>{time}</Txt>}
                onPress={() => router.push({ pathname: '/ask', params: { chat: chat.id } })}
              />
            );
          })}
        </Sheet>
      ) : null}
    </Screen>
  );
}
