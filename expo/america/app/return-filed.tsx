// A tax return arrived in this person's name. The IRS holds it and the phone asks, the way a card company asks about a
// charge. The details stay sealed until the face check, a yes to a return that doesn't match the wallet takes a second
// tap, and a no goes through return-stop.tsx. Once answered, the same address shows what happened. Neither yes says
// “pay” or names an amount: the IRS pays what a return is owed, and the facts above the button say what doesn't match.
// The wallet checks who sent the return and who it was filed with. It holds no bank account, so the account is shown
// as the return's own word and is never called a match.
import { Redirect, router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { FaceCheck } from '../../src/components/face-check';
import { useFaceGate } from '../../src/components/face-gate';
import { Fact } from '../../src/components/fact';
import { Button } from '../../src/components/glass';
import { Mark } from '../../src/components/marks';
import { AccessTerm } from '../../src/components/request';
import { Screen } from '../../src/components/screen';
import { IconTile, Intro, Note, Row, Sheet, Status, Txt } from '../../src/components/ui';
import { useShort } from '../../src/frame';
import { closeFlow } from '../../src/navigation';
import { confirmReturn, RETURN_NOTICE, sealReturn, usePersona, useReturn, type ArrivedReturn } from '../../src/store';
import { C, type } from '../../src/theme';
import { UNLOCK } from '../../src/unlock';

const COUNT = ['Nothing here disagrees with', 'One thing here doesn’t match', 'Two things here don’t match'];
const AGAIN = ['', 'One thing doesn’t match.', 'Two things don’t match.'];
/** A double tap is one habit, so the second tap only counts after this long with no other, time to read what changed. */
const READ_MS = 700;

function Head({ title, sub }: { title: string; sub: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      <Mark name="irs" size={48} />
      <View style={{ flex: 1, gap: 2 }}>
        <Txt style={[type(20, 24, 700), { letterSpacing: -0.2 }]}>{title}</Txt>
        <Txt style={type(14, 19, 400, C.ink2)}>{sub}</Txt>
      </View>
    </View>
  );
}

function Locked({ unlock }: { unlock: () => void }) {
  const face = useFaceGate(true);
  return (
    <Screen
      title="Did you file this?"
      nav="close"
      lead={face.note ?? 'Sealed until this phone unlocks it.'}
      overlay={face.asking ? <FaceCheck onPassed={() => { face.passed(); unlock(); }} onCancel={face.cancel} /> : null}
      actions={face.stopped ? <Button primary label={`Open with ${UNLOCK}`} onPress={face.ask} /> : null}>
      <Sheet mt={10} style={{ padding: 18, gap: 14 }}>
        <Head title="IRS" sub="Security alerts · Now" />
        <View style={{ gap: 8 }}>
          <Txt accessibilityRole="header" aria-level={2} style={type(21, 27, 700)}>{RETURN_NOTICE.title}</Txt>
          <Txt style={type(16, 23, 400, C.body)}>The rest is sealed. Look at your phone to read it.</Txt>
        </View>
      </Sheet>
    </Screen>
  );
}

function Question({ filed, differs, ended, spouse }: ArrivedReturn) {
  const short = useShort();
  const [armed, setArmed] = useState(false);
  const [nudge, setNudge] = useState(0);
  const last = useRef(0);
  // A held key presses again and again without a release. The press that armed the button can’t also confirm.
  const down = useRef(false);
  const spent = useRef(false);
  const count = [differs.through, differs.status].filter(Boolean).length;
  useFocusEffect(useCallback(() => () => setArmed(false), []));
  const yes = () => {
    if (!count) return confirmReturn();
    const since = Date.now() - last.current;
    last.current = Date.now();
    if (!armed) {
      spent.current = down.current;
      setArmed(true);
      setNudge((n) => n + 1);
    } else if (since > READ_MS && !spent.current) confirmReturn();
  };
  return (
    <Screen
      title="Did you file this?"
      nav="close"
      nudge={nudge}
      lead={armed ? `${AGAIN[count]} Tap again if it’s yours.` : 'Not sure? Close this. The return waits.'}
      actions={
        <>
          <Button primary label={armed ? 'Yes, this return is mine' : 'Yes, I filed this'} onPress={yes} onPressIn={() => { down.current = true; }} onPressOut={() => { down.current = false; spent.current = false; }} sound={count && !armed ? 'tick' : 'send'} />
          <Button label="No, this wasn’t me" onPress={() => router.push('/return-stop')} sound="back" />
        </>
      }>
      <Sheet mt={short ? 6 : 16} style={{ paddingHorizontal: 18, paddingTop: short ? 12 : 18, paddingBottom: 4 }}>
        <Head title="2026 federal tax return" sub="Received by the IRS today · e-filed" />
        <Txt style={[type(15, 21, 400, C.body), { paddingTop: short ? 8 : 12 }]}>The IRS is holding this return until you answer. Nothing is paid while it waits.</Txt>
        <Txt style={[type(16, 21, 700), { paddingTop: 6, paddingBottom: short ? 8 : 12 }]}>{`${COUNT[count]} your wallet.`}</Txt>
        <Fact
          label="Filed through"
          value={filed.through}
          flag={ended ? 'You ended sharing with it today' : differs.through ? 'Not an app you’ve shared anything with' : undefined}
          source={differs.through ? 'From the return' : 'You share records with it until Apr 15, 2027'}
        />
        <Fact
          label="Refund"
          value={`${filed.refund} to ${filed.to}`}
          detail={`${filed.kind} ${filed.mask}`}
          source="From the return"
        />
        <Fact
          label="Filing status"
          value={filed.jointly ? 'Married filing jointly' : 'Single'}
          detail={filed.jointly ? `With ${filed.jointly}` : undefined}
          flag={differs.status ? `Your marriage record names ${spouse}` : undefined}
          source={filed.jointly ? `${filed.jointly.split(' ')[0]} said yes today. The IRS needs both of you.` : 'From the return'}
        />
        <View style={{ flexDirection: 'row', gap: 12, borderTopWidth: 2, borderStyle: 'dashed', borderColor: '#C3C9D4', paddingVertical: short ? 8 : 14 }}>
          <AccessTerm label="Status" value="On hold" />
          <AccessTerm label="Waits" value="7 days" />
          <AccessTerm label="Then" value="A letter" />
        </View>
      </Sheet>
      <Note>Not sure? Ask whoever does your taxes, then come back. With no answer in 7 days, the IRS mails you a letter instead. Silence is never a yes.</Note>
    </Screen>
  );
}

function Confirmed({ filed }: ArrivedReturn) {
  const person = usePersona();
  const spouse = filed.jointly?.split(' ')[0];
  return (
    <Screen
      title="Return confirmed"
      nav="close"
      lead="Your answer is in Activity."
      actions={
        <>
          <Button primary label="Done" onPress={closeFlow} sound="back" />
          <Button label="This wasn’t me after all" onPress={() => router.push('/return-stop')} />
        </>
      }>
      <Intro>{filed.jointly ? 'The IRS has both answers and is processing your 2026 return.' : 'The IRS is processing this 2026 return.'}</Intro>
      <Sheet mt={16}>
        <Row first left={<Mark name="america" size={40} />} title={person.name} sub="Yes, on this phone · today" right={<Status>Confirmed</Status>} />
        {spouse ? <Row left={<IconTile name="spouse" />} title={filed.jointly!} sub={`Yes, on ${spouse}’s phone · today`} right={<Status>Confirmed</Status>} /> : null}
        <Row left={<Mark name="irs" size={40} />} title="IRS" sub={`2026 return · ${filed.refund} to ${filed.kind} ${filed.mask}`} right={<Status color={C.blue}>Processing</Status>} />
      </Sheet>
      <Note>Saying yes confirms who filed. The IRS still checks this return the way it checks every return.</Note>
    </Screen>
  );
}

function Stopped({ filed, caseNumber }: ArrivedReturn) {
  return (
    <Screen title="Return stopped" nav="close" lead="No refund goes out from this return." actions={<Button primary label="Done" onPress={closeFlow} sound="back" />}>
      <Intro>The IRS will not process this return.</Intro>
      <Sheet mt={16}>
        <Row first left={<Mark name="irs" size={40} />} title={`2026 return through ${filed.through}`} sub={`${filed.refund} to ${filed.kind} ${filed.mask}`} right={<Status color={C.red}>Stopped</Status>} />
        <Row left={<IconTile name="lock" />} title="Identity theft case" sub={`Opened today · case ${caseNumber}`} right={<Status color={C.blue}>Open</Status>} />
        <Row left={<IconTile name="calc" />} title="Your own 2026 return" sub="File when you’re ready. You’ll be asked again." />
      </Sheet>
      <Note>Stopped a return that was yours? File it again and say yes. This one stays stopped.</Note>
    </Screen>
  );
}

export default function ReturnFiled() {
  const found = useReturn();
  useEffect(() => () => sealReturn(false), []);
  if (!found) return <Redirect href="/benefits" />;
  if (found.answer === 'yes') return <Confirmed {...found} />;
  if (found.answer === 'no') return <Stopped {...found} />;
  return found.unlocked ? <Question {...found} /> : <Locked unlock={() => sealReturn(true)} />;
}
