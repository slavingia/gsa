import { useEffect, useState } from 'react';
import { Image, View } from 'react-native';

import { Stamp } from '../../src/components/cards';
import { Code } from '../../src/components/code';
import { Waiting } from '../../src/components/controls';
import { FaceCheck } from '../../src/components/face-check';
import { Button } from '../../src/components/glass';
import { Rise } from '../../src/components/motion';
import { Screen } from '../../src/components/screen';
import { Heading, Intro, Row, Sheet, Txt } from '../../src/components/ui';
import { feel } from '../../src/feel';
import { useFrame } from '../../src/frame';
import { closeFlow } from '../../src/navigation';
import { C, look, type } from '../../src/theme';

/**
 * In-person verification by an agency's authorized employees, the agent's side, on sample data with no server. The
 * production screens are `src/login/app/agent.tsx` and `in-person.tsx`; this walks the same steps for the pitch. The
 * agency, the location, the person and the code are invented, the person's phone is acted, and nothing is typed:
 * the person's Social Security number is never shown here, only that they typed it on their own phone.
 */
type Step = 'start' | 'consent' | 'read' | 'compare' | 'face' | 'subject' | 'flag' | 'done' | 'reported';

const AGENCY = 'Sample Agency';
const LOCATION = 'LOC-0042';
const CODE = 'QWME26AM';
const LINK = `https://idp.example/verify/agent/${CODE}`;
const REASONS = ['The face does not match the photo', 'The passport looks altered', 'Someone may be pressuring them', 'They may not be who they say', 'Something else'];
const PHOTO = require('../../assets/portraits/casey.jpg');

export default function InPersonAgent() {
  const frame = useFrame();
  const [step, setStep] = useState<Step>('start');
  const [ticked, setTicked] = useState(false);
  const [reason, setReason] = useState<number | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [from, setFrom] = useState<Step>('read');

  // The person's phone is acted: they agree, and later finish, a moment after the agent's phone asks.
  useEffect(() => {
    if (step !== 'consent' && step !== 'subject') return;
    const later = setTimeout(() => {
      feel('tick', 'soft');
      setStep(step === 'consent' ? 'read' : 'done');
    }, step === 'consent' ? 2600 : 3200);
    return () => clearTimeout(later);
  }, [step]);

  const stop = <Button label="Something’s wrong" onPress={() => (setFrom(step), setSaid(null), setStep('flag'))} />;

  if (step === 'start') {
    return (
      <Screen title="Verify someone in person" nav="close" lead={`For ${AGENCY} · ${LOCATION}`} actions={<Button primary label="Start" sound="send" onPress={() => setStep('consent')} />}>
        <Intro>You read their passport chip and compare its photo with them. They agree, and type their Social Security number, on their own phone.</Intro>
      </Screen>
    );
  }

  if (step === 'consent') {
    const size = Math.min(frame.width - 140, 240);
    return (
      <Screen title="Ask them to scan this" nav="close" lead="With the camera on their own phone." actions={<Button label="Cancel" onPress={() => setStep('start')} />}>
        <View style={{ alignItems: 'center', gap: 14, marginTop: 16 }}>
          <Code text={LINK.toUpperCase()} size={size} label="QR code to agree on their own phone" />
          <Txt style={[type(28, 34, 700, look().title), { letterSpacing: 4 }]}>{`${CODE.slice(0, 4)} ${CODE.slice(4)}`}</Txt>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Waiting color={look().quiet} />
            <Txt style={type(14, 19, 500, look().quiet)}>Waiting for Casey to agree on their phone</Txt>
          </View>
        </View>
      </Screen>
    );
  }

  if (step === 'read') {
    return (
      <Screen title="Read their passport" nav="close" lead="Casey agreed on their phone." actions={<View style={{ gap: 10 }}><Button primary label="Read the chip" sound="send" onPress={() => (feel('success', 'success'), setStep('compare'))} />{stop}</View>}>
        <Intro>Hold the top of your phone to the back cover of their passport. The chip’s photo stays on this phone and goes nowhere else.</Intro>
      </Screen>
    );
  }

  if (step === 'compare' || step === 'face') {
    const width = Math.min(frame.width - 120, 260);
    return (
      <Screen
        title="Is this them?"
        nav="close"
        lead="Look from the photo to the person in front of you."
        actions={
          <View style={{ gap: 10 }}>
            <Button primary label="Confirm with Face ID" onPress={() => (ticked ? setStep('face') : (setSaid('Tick the box first, or stop if it is not them.'), feel('nope')))} />
            {stop}
          </View>
        }>
        <View style={{ alignItems: 'center', gap: 8, marginTop: 12 }}>
          <Txt style={type(13.5, 18, 600, C.ink2)}>From the passport chip</Txt>
          <Image accessibilityLabel="The photo from the passport chip" source={PHOTO} style={{ width, height: width * 1.25, borderRadius: 16 }} />
        </View>
        <Sheet mt={14}>
          <Row first checked={ticked} title="It is them" sub="The photo is the person in front of me, and I checked their passport in person." onPress={() => (setTicked(!ticked), setSaid(null))} />
        </Sheet>
        {said ? <Txt accessibilityRole="alert" style={[type(14, 19, 600, look().title), { marginHorizontal: 24, marginTop: 10 }]}>{said}</Txt> : null}
        {step === 'face' ? <FaceCheck caption="Confirm it is you attesting" onPassed={() => (setTicked(false), setStep('subject'))} onCancel={() => setStep('compare')} /> : null}
      </Screen>
    );
  }

  if (step === 'flag') {
    return (
      <Screen
        title="Stop and report"
        nav="close"
        lead="This ends the check now. They are told only that it was cancelled."
        actions={
          <View style={{ gap: 10 }}>
            <Button primary label="Stop and report" onPress={() => (reason === null ? (setSaid('Choose a reason first.'), feel('nope')) : (feel('end', 'warning'), setStep('reported')))} />
            <Button label="Go back" onPress={() => (setSaid(null), setStep(from))} />
          </View>
        }>
        <Heading>Why</Heading>
        <Sheet>
          <View accessibilityRole="radiogroup" accessibilityLabel="Why">
            {REASONS.map((label, at) => (
              <Row key={label} first={at === 0} checked={reason === at} title={label} onPress={() => (setReason(at), setSaid(null))} />
            ))}
          </View>
        </Sheet>
        {said ? <Txt accessibilityRole="alert" style={[type(14, 19, 600, look().title), { marginHorizontal: 24, marginTop: 10 }]}>{said}</Txt> : null}
      </Screen>
    );
  }

  if (step === 'subject') {
    return (
      <Screen title="They finish on their phone" nav="close" lead="Casey types their Social Security number and phone on their own phone, so you never see them.">
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', marginHorizontal: 24, marginTop: 16 }}>
          <Waiting color={look().quiet} />
          <Txt style={type(15, 20, 500, look().text)}>Login.gov is checking their records</Txt>
        </View>
      </Screen>
    );
  }

  const reported = step === 'reported';
  return (
    <Screen
      title={reported ? 'Stopped and reported' : 'Identity verified'}
      nav="close"
      lead={reported ? 'The check has ended. Nothing was added to their account.' : 'Login.gov emailed Casey. They confirm their details on their own phone to finish.'}
      actions={<View style={{ gap: 10 }}><Button primary label="Verify someone else" onPress={() => (setReason(null), setStep('start'))} /><Button label="Done" onPress={() => closeFlow()} /></View>}>
      {reported ? null : (
        <Rise from={10}>
          <Sheet mt={14}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 }}>
              <Stamp size={44} fill={C.blue} check="#FFFFFF" quiet />
              <View style={{ flex: 1, gap: 1 }}>
                <Txt style={type(17, 22, 700)}>Passport, checked in person</Txt>
                <Txt style={type(13.5, 18, 400, C.ink2)}>You saw no name, birth date or number. The server checked those.</Txt>
              </View>
            </View>
          </Sheet>
        </Rise>
      )}
    </Screen>
  );
}

