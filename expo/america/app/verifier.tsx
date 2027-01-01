import { useEffect, useEffectEvent, useState } from 'react';
import { View } from 'react-native';

import { Code } from '../../src/components/code';
import { Waiting } from '../../src/components/controls';
import { Action, blue, Body, gray, ink, Link, Page, rule, Title } from '../../src/components/portal/page';
import { canScan, CodeScanner } from '../../src/components/scanner';
import { Told } from '../../src/components/told';
import { Txt } from '../../src/components/ui';
import { feel } from '../../src/feel';
import { Tap } from '../../src/components/motion';
import { useFrame, useShort } from '../../src/frame';
import { closeFlow } from '../../src/navigation';
import { look, type } from '../../src/theme';
import { SOURCES } from '../../src/sealing';
import { loginKeys, sealService } from '../../src/zk/login';
import { ANSWER, check, isFact, newAsk, PROGRAMS, type Answer, type Program, type Refusal, type Trust } from '../../src/zk/sealed';

const line = rule('#D6D7D9');
// What a row is printed in: the web page's black by day, the night's ivory after dark.
const black = look().night ? ink : '#1B1B1B';
/** A link can open the page on one agency's question: ?ask=va_rating. Otherwise it starts on the first. */
const linked = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('ask');
const first = PROGRAMS.find((p) => isFact(linked) && p.fact === linked) ?? PROGRAMS[0];

/**
 * The checker's side, as a page a desk's staff could open on any phone. It shows one listed question as a code,
 * scans the answer, and checks the proof on this device against Login with America's public keys. Nothing about the person
 * is sent anywhere: the only request this page makes is for those keys, before anyone is asked anything.
 */
export default function Verifier() {
  const short = useShort();
  const frame = useFrame();
  const [trust, setTrust] = useState<Trust | 'down' | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [program, setProgram] = useState<Program>(first);
  const [choosing, setChoosing] = useState(false);
  const [question, setQuestion] = useState(() => newAsk(first));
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
    if (!scanning && !result && question.ask.iat + 270 <= time / 1000) setQuestion(newAsk(program));
  });
  useEffect(() => {
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);
  const left = Math.max(0, question.ask.iat + 300 - Math.floor(now / 1000));

  const again = () => {
    setResult(null);
    setBlocked(false);
    setQuestion(newAsk(program));
  };
  const choose = (next: Program) => {
    setProgram(next);
    setQuestion(newAsk(next));
    setChoosing(false);
    setBlocked(false);
  };
  const read = (text: string) => {
    setScanning(false);
    if (!trust || trust === 'down') return;
    const told = check(text, question.text, trust);
    setResult(told);
    if (typeof told === 'object') feel('success', 'success');
    else feel('end', 'warning');
  };

  const out = <Link label="Done" center onPress={closeFlow} />;
  const frameStyle = { flex: 1, paddingHorizontal: 22, paddingTop: short ? 16 : 26, paddingBottom: 22, gap: short ? 12 : 16 };
  const { purpose } = question.ask;

  if (!sealService || !trust || trust === 'down') {
    return (
      <Page title="Check an answer">
        <View style={frameStyle}>
          <Title>Check an answer</Title>
          {!sealService ? (
            <>
              <Body>This page checks an answer against Login with America’s public keys, and it has no Login with America service on this computer to get them from.</Body>
              <Body small>From the repo’s root, run node idp-mock/server.mjs. Then open this page with ?start=checker&seal=http://127.0.0.1:4180.</Body>
            </>
          ) : trust === 'down' ? (
            <>
              <Body>{`Nothing answered at ${sealService}.`}</Body>
              <Body small>Without Login with America’s public keys this page can’t check an answer.</Body>
              <Action label="Try again" onPress={() => { setTrust(null); setAttempt(attempt + 1); }} />
            </>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Waiting color={blue} />
              <Body>Getting Login with America’s public keys.</Body>
            </View>
          )}
          {out}
        </View>
      </Page>
    );
  }

  if (result) {
    return (
      <Page title="Their answer">
        <View style={frameStyle}>
          <Title>{typeof result === 'object' ? 'Their answer' : 'No answer'}</Title>
          <View style={{ borderWidth: 1, borderColor: line, borderRadius: 8, overflow: 'hidden' }}>
            <Told result={result} />
          </View>
          <Body small>{`Checked on this device. Nothing about the person was sent to Login with America or ${SOURCES[program.fact].short}.`}</Body>
          <Action label="Ask someone else" onPress={again} />
          {typeof result === 'object' ? null : <Link label="Scan again" center onPress={() => { setResult(null); setScanning(true); }} />}
        </View>
      </Page>
    );
  }

  if (scanning) {
    return (
      <Page title="Scan their answer">
        <View style={frameStyle}>
          <Title>Scan their answer</Title>
          <CodeScanner starts={ANSWER} height={short ? 250 : 340} onRead={read} onBlocked={() => { setScanning(false); setBlocked(true); }} />
          <Body small>Point this camera at the code on their phone.</Body>
          <Link label="Back to the question" center onPress={() => setScanning(false)} />
        </View>
      </Page>
    );
  }

  if (choosing) {
    return (
      <Page title="Choose a question">
        <View style={frameStyle}>
          <Title>Choose a question</Title>
          <Body small>Each has a fixed limit, so a number can’t be found by asking again.</Body>
          <View style={{ borderWidth: 1, borderColor: line, borderRadius: 8, overflow: 'hidden' }}>
            {PROGRAMS.map((listed, i) => (
              <Tap key={listed.purpose} accessibilityRole="button" accessibilityLabel={`${listed.purpose}. ${listed.asked}`} onPress={() => choose(listed)}
                style={{ paddingHorizontal: 16, paddingVertical: short ? 9 : 12, borderTopWidth: i ? 1 : 0, borderColor: line, backgroundColor: listed === program ? (look().night ? look().wash : '#EFF6FB') : look().night ? 'transparent' : '#FFFFFF' }}>
                <Txt style={type(16, 21, 700, black)}>{listed.asked}</Txt>
                <Txt style={type(14, 19, 400, gray)}>{`${listed.purpose} · from ${listed.source}`}</Txt>
              </Tap>
            ))}
          </View>
          <Link label="Back to the question" center onPress={() => setChoosing(false)} />
        </View>
      </Page>
    );
  }

  const size = Math.min(frame.width - 84, short ? 190 : 240);
  const title = program.fact === 'agi' ? 'Ask about income' : 'Ask one question';
  return (
    <Page title={title}>
      <View style={frameStyle}>
        <Title>{title}</Title>
        <View style={{ gap: 2 }}>
          <Txt style={type(17, 23, 700, black)}>{purpose}</Txt>
          <Body>{`${program.asked} The answer is yes or no.${SOURCES[program.fact].never}`}</Body>
        </View>
        <View style={{ alignItems: 'center', gap: 8, borderWidth: 1, borderColor: line, borderRadius: 8, paddingVertical: short ? 10 : 16 }}>
          <Code text={question.text} size={size} label="QR code with your question" />
          <Txt style={type(14, 19, 400, gray)}>The person scans this with the America app.</Txt>
          <Txt style={[type(13, 18, 600, blue), { fontVariant: ['tabular-nums'] }]}>{`New code in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}</Txt>
        </View>
        {blocked ? <Body small>The camera is off for this page. Turn it on to scan an answer.</Body> : null}
        {canScan
          ? <Action label="Scan their answer" onPress={() => { setBlocked(false); setScanning(true); }} />
          : <Body small>This device has no camera to scan an answer with. Open this page on a phone.</Body>}
        <Link label="Ask something else" center onPress={() => setChoosing(true)} />
        {out}
      </View>
    </Page>
  );
}
