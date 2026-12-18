import { useEffect, useEffectEvent, useState } from 'react';
import { View } from 'react-native';

import { Code } from '../components/code';
import { Waiting } from '../components/controls';
import { Action, blue, Body, Close, gray, Link, LoginHeader, Page, Title } from '../components/portal/page';
import { canScan, CodeScanner } from '../components/scanner';
import { asked, Told } from '../components/told';
import { Txt } from '../components/ui';
import { feel } from '../feel';
import { useFrame, useShort } from '../frame';
import { closeFlow } from '../navigation';
import { type } from '../theme';
import { loginKeys, sealService } from '../zk/login';
import { ANSWER, check, newAsk, type Answer, type Refusal, type Trust } from '../zk/sealed';

const line = '#D6D7D9';

/**
 * The checker's side, as a page a pool's staff could open on any phone. It shows one listed question as a code,
 * scans the answer, and checks the proof on this device against Login.gov's public keys. Nothing about the person
 * is sent anywhere: the only request this page makes is for those keys, before anyone is asked anything.
 */
export default function Verifier() {
  const short = useShort();
  const frame = useFrame();
  const [trust, setTrust] = useState<Trust | 'down' | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [question, setQuestion] = useState(newAsk);
  const [scanning, setScanning] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [result, setResult] = useState<Answer | Refusal | null>(null);
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    if (!sealService) return;
    const asking = new AbortController();
    loginKeys(asking.signal).then(setTrust).catch(() => {
      if (!asking.signal.aborted) setTrust('down');
    });
    return () => asking.abort();
  }, [attempt]);
  // A question nobody has answered is replaced before it runs out, so the code on screen always works.
  const tick = useEffectEvent(() => {
    const time = Date.now();
    setNow(time);
    if (!scanning && !result && question.ask.iat + 270 <= time / 1000) setQuestion(newAsk());
  });
  useEffect(() => {
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);
  const left = Math.max(0, question.ask.iat + 300 - Math.floor(now / 1000));

  const again = () => {
    setResult(null);
    setBlocked(false);
    setQuestion(newAsk());
  };
  const read = (text: string) => {
    setScanning(false);
    if (!trust || trust === 'down') return;
    const told = check(text, question.text, trust);
    setResult(told);
    if (typeof told === 'object') feel('success', 'success');
    else feel('end', 'warning');
  };

  const header = <LoginHeader partner={false} right={<Close onPress={closeFlow} />} />;
  const frameStyle = { flex: 1, paddingHorizontal: 22, paddingTop: short ? 16 : 26, paddingBottom: 22, gap: short ? 12 : 16 };
  const { purpose } = question.ask;

  if (!sealService || !trust || trust === 'down') {
    return (
      <Page title="Check an income answer" header={header}>
        <View style={frameStyle}>
          <Title>Check an income answer</Title>
          {!sealService ? (
            <>
              <Body>This page checks an answer against Login.gov’s public keys, and it has no Login.gov service on this computer to get them from.</Body>
              <Body small>From the repo’s root, run node idp-mock/server.mjs. Then open this page with ?start=checker&seal=http://127.0.0.1:4180.</Body>
            </>
          ) : trust === 'down' ? (
            <>
              <Body>{`Nothing answered at ${sealService}.`}</Body>
              <Body small>Without Login.gov’s public keys this page can’t check an answer.</Body>
              <Action label="Try again" onPress={() => { setTrust(null); setAttempt(attempt + 1); }} />
            </>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Waiting color={blue} />
              <Body>Getting Login.gov’s public keys.</Body>
            </View>
          )}
        </View>
      </Page>
    );
  }

  if (result) {
    return (
      <Page title="Income answer" header={header}>
        <View style={frameStyle}>
          <Title>{typeof result === 'object' ? 'Their answer' : 'No answer'}</Title>
          <View style={{ borderWidth: 1, borderColor: line, borderRadius: 8, overflow: 'hidden' }}>
            <Told result={result} />
          </View>
          <Body small>Checked on this device. Nothing about the person was sent to Login.gov or the IRS.</Body>
          <Action label="Ask someone else" onPress={again} />
          {typeof result === 'object' ? null : <Link label="Scan again" center onPress={() => { setResult(null); setScanning(true); }} />}
        </View>
      </Page>
    );
  }

  if (scanning) {
    return (
      <Page title="Scan their answer" header={header}>
        <View style={frameStyle}>
          <Title>Scan their answer</Title>
          <CodeScanner starts={ANSWER} height={short ? 250 : 340} onRead={read} onBlocked={() => { setScanning(false); setBlocked(true); }} />
          <Body small>Point this camera at the code on their phone.</Body>
          <Link label="Back to the question" center onPress={() => setScanning(false)} />
        </View>
      </Page>
    );
  }

  const size = Math.min(frame.width - 84, short ? 190 : 240);
  return (
    <Page title="Ask about income" header={header}>
      <View style={frameStyle}>
        <Title>Ask about income</Title>
        <View style={{ gap: 2 }}>
          <Txt style={type(17, 23, 700, '#1B1B1B')}>{purpose}</Txt>
          <Body>{asked(question.ask)} The answer is yes or no. You never see the amount.</Body>
        </View>
        <View style={{ alignItems: 'center', gap: 8, borderWidth: 1, borderColor: line, borderRadius: 8, paddingVertical: short ? 10 : 16 }}>
          <Code text={question.text} size={size} label="QR code with your question" />
          <Txt style={type(14, 19, 400, gray)}>The person scans this with the Login.gov app.</Txt>
          <Txt style={[type(13, 18, 600, blue), { fontVariant: ['tabular-nums'] }]}>{`New code in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}</Txt>
        </View>
        {blocked ? <Body small>The camera is off for this page. Turn it on to scan an answer.</Body> : null}
        {canScan
          ? <Action label="Scan their answer" onPress={() => { setBlocked(false); setScanning(true); }} />
          : <Body small>This device has no camera to scan an answer with. Open this page on a phone.</Body>}
      </View>
    </Page>
  );
}
