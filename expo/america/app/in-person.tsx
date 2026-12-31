import { Redirect } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Platform, View } from 'react-native';
import Svg, { Ellipse, Path, Rect } from 'react-native-svg';

import { readSample, type SampleRead } from '../../src/chip';
import { Answers, useAnswers, type Source } from '../../src/components/checks';
import { Code } from '../../src/components/code';
import { Connection } from '../../src/components/connect';
import { Waiting } from '../../src/components/controls';
import { FaceCheck } from '../../src/components/face-check';
import { useFaceGate } from '../../src/components/face-gate';
import { Tap } from '../../src/components/motion';
import { Action, blue, Body, box, Close, edge, gray, ink, Link, Masthead, Page, Title } from '../../src/components/portal/page';
import { Icon, Row, Sheet, Txt } from '../../src/components/ui';
import { feel } from '../../src/feel';
import { useShort } from '../../src/frame';
import { look } from '../../src/look';
import { returnToApp } from '../../src/navigation';
import { cancelSignIn, usePersona, useSender } from '../../src/store';
import { type } from '../../src/theme';
import { UNLOCK } from '../../src/unlock';

/**
 * The other way to prove who is applying for Medicaid: a Workforce Services employee reads the passport's chip and
 * looks from its photo to the person (Sahil, 2026-12-31, on the pull request for in-person verification: “Possible to
 * integrate this into Utah Medicaid example”). Two phones take part and this one screen stands in for both, so a
 * “Browser harness” line says whose phone is showing and moves between them. The employee's phone is given the photo
 * and nothing else. The person's own phone is where anything is shared, on the page every application ends on.
 *
 * The production screens for this are `src/login/app/agent.tsx` and `in-person.tsx`, behind `verifierAgent`.
 */
type Step = 'scan' | 'agree' | 'hand' | 'read' | 'compare' | 'report' | 'sent' | 'reported' | 'ended';

const EMPLOYEE: readonly Step[] = ['read', 'compare', 'report', 'sent', 'reported'];
const REASONS = ['The face doesn’t match the photo', 'The passport looks altered', 'Someone may be pressuring them', 'Something else'];
/** What the employee's code holds here. It is a sample and leads nowhere. */
const CODE = 'SAMPLE CODE QWME26AM';

/** An invented face, drawn, where the sample chip holds no photo. */
function StandIn({ width, name }: { width: number; name: string }) {
  return (
    <View style={{ alignItems: 'center', gap: 8 }}>
      <View accessible accessibilityRole="image" accessibilityLabel={`A drawing in place of ${name}’s passport photo`} style={{ width, height: width * 1.2, borderRadius: 16, overflow: 'hidden' }}>
        <Svg width={width} height={width * 1.2} viewBox="0 0 100 120" aria-hidden>
          <Rect width={100} height={120} fill="#C9D3E4" />
          <Path d="M24 92V52c0-22 11-32 26-32s26 10 26 32v40z" fill="#33251D" />
          <Path d="M8 120c0-22 17-32 42-32s42 10 42 32z" fill="#2F6B5E" />
          <Path d="M42 76h16v14q-8 8-16 0z" fill="#C99A73" />
          <Ellipse cx={50} cy={57} rx={19} ry={25} fill="#DDB08A" />
          <Path d="M31 54c0-18 8-25 19-25s19 7 19 25c-4-9-9-14-17-16-6 6-14 8-21 16z" fill="#33251D" />
          <Ellipse cx={43} cy={57} rx={2.1} ry={2.3} fill="#231A15" />
          <Ellipse cx={57} cy={57} rx={2.1} ry={2.3} fill="#231A15" />
          <Path d="M43.5 69q6.5 4 13 0" stroke="#8A4B3C" strokeWidth={1.7} fill="none" strokeLinecap="round" />
        </Svg>
      </View>
      <Txt style={type(13, 18, 400, gray)}>Drawing. The sample chip has no photo.</Txt>
    </View>
  );
}

function Reading({ country, name, onRead }: { country: string; name: string; onRead: () => void }) {
  const [read, setRead] = useState<SampleRead | 'failed' | null>(null);
  const [done, setDone] = useState(false);
  useEffect(() => {
    let here = true;
    readSample().then((r) => here && setRead(r), () => here && setRead('failed'));
    return () => { here = false; };
  }, []);
  const opened = read !== null && read !== 'failed';
  const genuine = opened && read.genuine;
  const sources: Source[] = [
    { title: 'Passport chip', sub: 'Read by this phone', icon: 'doc', result: opened ? 'Read' : 'Not read', tone: opened ? 'good' : 'plain' },
    { title: country, sub: 'Its signature on the chip', icon: 'building', result: genuine ? 'Genuine' : 'Not checked', tone: genuine ? 'good' : 'plain' },
  ];
  const step = useAnswers(sources.length, { onDone() { setDone(true); feel('success', 'success'); } });
  const failed = done && !genuine;
  return (
    <>
      <View style={{ marginHorizontal: -20 }}><Answers sources={sources} step={read === null ? 0 : step} /></View>
      {failed ? <Body small>The chip couldn’t be checked. {name} can still apply with paper documents.</Body> : null}
      {failed ? null : <Action label={done ? 'See the photo' : 'Reading the chip'} busy={!done} onPress={() => done && onRead()} />}
    </>
  );
}

export default function InPerson() {
  const sender = useSender();
  const person = usePersona();
  const short = useShort();
  const face = useFaceGate();
  const [step, setStep] = useState<Step>('scan');
  const [ticked, setTicked] = useState(false);
  const [reason, setReason] = useState<number | null>(null);
  const [from, setFrom] = useState<Step>('read');
  const [said, setSaid] = useState<string | null>(null);
  // The camera is acted: it finds the employee's code a moment after it opens.
  useEffect(() => {
    if (step !== 'scan') return;
    const found = setTimeout(() => { feel('tick', 'soft'); setStep('agree'); }, 2400);
    return () => clearTimeout(found);
  }, [step]);
  if (sender !== 'medicaid') return <Redirect href="/" />;

  const { first } = person;
  const country = person.itin?.country ?? 'Issuing country';
  const employee = EMPLOYEE.includes(step);
  const go = (next: Step) => { setSaid(null); setStep(next); };
  const wrong = <Link center label="Something’s wrong" onPress={() => { setFrom(step); setReason(null); go('report'); }} />;
  const alert = said ? <Txt accessibilityRole="alert" style={[type(15, 20, 600, ink), { textAlign: 'center' }]}>{said}</Txt> : null;
  const switchTo = (label: string, onPress: () => void) => <Link center label={`${Platform.OS === 'web' ? 'Browser harness: ' : 'Demo: '}${label}`} onPress={onPress} />;
  const waiting = (words: string) => (
    <View accessible accessibilityLiveRegion="polite" accessibilityLabel={words} style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10 }}>
      <Waiting color={gray} />
      <Txt style={type(15, 21, 500, gray)}>{words}</Txt>
    </View>
  );
  const facts = (rows: [string, string][]) => (
    <View style={box}>
      {rows.map(([label, value], i) => (
        <View key={label} style={{ paddingHorizontal: 16, paddingVertical: short ? 9 : 12, gap: 1, borderTopWidth: i ? 1 : 0, borderColor: edge }}>
          <Txt style={type(14, 19, 400, gray)}>{label}</Txt>
          <Txt style={type(16, 22, 600, ink)}>{value}</Txt>
        </View>
      ))}
    </View>
  );

  const says: Record<Step, { title: string; body: string; rest: ReactNode }> = {
    scan: {
      title: 'Scan the employee’s code', body: 'It’s on their phone.',
      rest: <>
        <View style={{ alignSelf: 'center', padding: 26, borderRadius: 26, backgroundColor: '#10131C' }}><Code text={CODE} size={short ? 180 : 220} label="The code on the employee’s phone" /></View>
        {waiting('Looking for the code')}
        <Body small center>{Platform.OS === 'web' ? 'Browser harness: the camera is acted.' : 'The camera is acted.'}</Body>
      </>,
    },
    agree: {
      title: 'Let them check your passport?', body: 'You don’t need to take a selfie.',
      rest: <>
        {facts([['Who’s checking', 'A Workforce Services employee'], ['Their phone shows', 'The photo on your passport’s chip'], ['What Utah gets', 'Nothing until you share it from this phone']])}
        <Action label="Agree" onPress={() => { feel('send', 'soft'); go('hand'); }} />
        <Action label="Not now" outline onPress={cancelSignIn} />
      </>,
    },
    hand: {
      title: 'Hand them your passport', body: 'Keep your phone. You’ll finish on it.',
      rest: <>{waiting('Waiting for the employee')}{switchTo('see the employee’s phone', () => go('read'))}</>,
    },
    read: {
      title: `Read ${first}’s passport`, body: 'Hold your phone to the back cover.',
      rest: <><Reading country={country} name={first} onRead={() => go('compare')} />{wrong}</>,
    },
    compare: {
      title: `Is this ${first}?`, body: 'Look from the photo to the person in front of you.',
      rest: <>
        <StandIn width={short ? 128 : 190} name={first} />
        <Tap accessibilityRole="checkbox" accessibilityLabel="It’s the same person. I checked their passport and face in person." accessibilityState={{ checked: ticked }} aria-checked={ticked} scale={1} onPress={() => { setTicked(!ticked); setSaid(null); }}
          style={{ ...box, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 12, overflow: 'hidden' }}>
          <View style={{ width: 26, height: 26, borderRadius: 7, borderWidth: 2, borderColor: blue, backgroundColor: ticked ? blue : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
            {ticked ? <Icon name="check" size={17} sw={3} color={look().night ? look().page : '#FFFFFF'} /> : null}
          </View>
          <View style={{ flex: 1, gap: 1 }}>
            <Txt style={type(16, 21, 600, ink)}>It’s the same person</Txt>
            <Txt style={type(14, 19, 400, gray)}>I checked their passport and face in person.</Txt>
          </View>
        </Tap>
        {alert}
        <Action label={`Confirm with ${UNLOCK}`} onPress={() => { if (ticked) face.ask(); else { setSaid('Tick the box first, or tell us what’s wrong.'); feel('nope'); } }} />
        {face.note ? <Body small center>{face.note}</Body> : null}
        {wrong}
      </>,
    },
    report: {
      title: 'Stop and report', body: `This ends the check. ${first} is told only that it was cancelled.`,
      rest: <>
        <View style={{ marginHorizontal: -20 }}>
          <Sheet>
            <View accessibilityRole="radiogroup" accessibilityLabel="What’s wrong">
              {REASONS.map((label, i) => <Row key={label} first={i === 0} checked={reason === i} tabStop={reason === null ? i === 0 : reason === i} title={label} onPress={() => { setReason(i); setSaid(null); }} />)}
            </View>
          </Sheet>
        </View>
        {alert}
        <Action label="Stop and report" danger onPress={() => { if (reason === null) { setSaid('Choose a reason first.'); feel('nope'); } else { feel('end', 'warning'); go('reported'); } }} />
        <Action label="Go back" outline onPress={() => go(from)} />
      </>,
    },
    sent: {
      title: 'Checked', body: `${first} chooses what to share on their own phone. This phone kept nothing from the passport.`,
      rest: switchTo(`go back to ${first}’s phone`, () => returnToApp('passport', true)),
    },
    reported: {
      title: 'Stopped and reported', body: `The check has ended. ${first} can still apply another way.`,
      rest: switchTo(`go back to ${first}’s phone`, () => go('ended')),
    },
    ended: {
      title: 'The check was cancelled', body: 'Nothing was shared with Utah. You can still apply with your own phone, at an office, by mail or by fax.',
      rest: <Action label="Back to your application" onPress={cancelSignIn} />,
    },
  };
  const { title, body, rest } = says[step];
  return (
    <>
      <Page key={employee ? 'employee' : 'person'} title={title} header={
        <>
          <View style={{ backgroundColor: employee ? '#8A4B08' : '#33415C', paddingHorizontal: 20, paddingVertical: 7 }}>
            <Txt accessibilityLiveRegion="polite" style={[type(13, 18, 600, '#FFFFFF'), { textAlign: 'center' }]}>{employee ? 'The employee’s phone' : `${first}’s phone`}</Txt>
          </View>
          <Masthead right={employee ? <Txt style={type(14, 19, 500, gray)}>Workforce Services</Txt> : <Close onPress={cancelSignIn} />} />
        </>
      }>
        <View style={{ paddingHorizontal: 22, paddingTop: short ? 14 : 28, paddingBottom: 16, gap: short ? 12 : 18 }}>
          {step === 'agree' ? <Connection from="utah" to="america" size={short ? 48 : 72} dark={look().night} label="Utah Workforce Services is asking America who you are" /> : null}
          <View style={{ gap: 6 }}>
            <Title center>{title}</Title>
            <Body center>{body}</Body>
          </View>
          {rest}
        </View>
      </Page>
      {face.asking ? <FaceCheck caption="Confirm it’s you, the employee" onPassed={() => { face.passed(); setTicked(false); go('sent'); }} onCancel={face.cancel} /> : null}
    </>
  );
}
