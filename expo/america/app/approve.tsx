// The phone’s answer to a sign-in on a computer. Login with America sends the request, a look at the phone opens it, the
// screen says where the sign-in is, and a yes is the phone reading the code off that computer’s screen and sending
// it back to Login with America. A tap alone approves nothing. The design is docs/computer-sign-in/README.md.
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';

import { SCHEMES } from '../../src/apps/phone';
import { FaceCheck } from '../../src/components/face-check';
import { AppIcon, Connection } from '../../src/components/connect';
import { useFaceGate } from '../../src/components/face-gate';
import { Action, Body, box, gray, green, ink, Link, Page, Title } from '../../src/components/portal/page';
import { Icon, Txt, type IconName } from '../../src/components/ui';
import { feel } from '../../src/feel';
import { useShort } from '../../src/frame';
import { look } from '../../src/look';
import { closeFlow } from '../../src/navigation';
import { answerElsewhere, doneElsewhere, expireElsewhere, sessionTime, useWallet, type Approval } from '../../src/store';
import { type } from '../../src/theme';
import { UNLOCK } from '../../src/unlock';
import { DeskCamera } from '../components/desk-camera';

/** How the code on the computer’s screen starts. Anything else the camera sees is not for this app. */
const CODE = `${SCHEMES.america}://approve?`;
const LASTS = 600000;
const SITE = { irs: { name: 'the IRS', said: 'The IRS', account: 'IRS Individual Online Account' } } as const;

/** The secret in a code, when the code is for this request. The app sends nothing it read from any other. */
function secretIn(text: string, request: string) {
  if (!text.startsWith(CODE)) return null;
  const said = new URLSearchParams(text.slice(CODE.length));
  const secret = said.get('s') ?? '';
  return said.get('r') === request && /^[\w-]{16,64}$/.test(secret) ? secret : null;
}

function ending(approval: Approval | null) {
  if (!approval) return { title: 'Nothing to answer', body: 'No sign-in is waiting for this phone.' };
  if (approval.state === 'approved') return { good: true, title: 'You’re signed in on your computer', body: `${SITE[approval.site].said} got your verified name and an account identifier. You can end this session in Activity.` };
  if (approval.state === 'stopped') return { title: 'Sign-in stopped', body: 'That browser was not signed in, and nothing was shared.' };
  if (approval.state === 'expired') return { title: 'That request ran out', body: 'A request lasts 10 minutes. Start again on the computer.' };
  if (approval.state === 'gone') return { title: 'That request is over', body: 'It was cancelled on the computer, or it was already answered.' };
  return null;
}

function Fact({ icon, children }: { icon: IconName; children: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 7, alignItems: 'center' }}>
      <Icon name={icon} size={17} color={gray} />
      <Txt style={[type(15, 21, 400, gray), { flex: 1 }]}>{children}</Txt>
    </View>
  );
}

export default function Approve() {
  const { approval } = useWallet();
  const short = useShort();
  // Nothing about a request shows before a look at the phone. Leaving this screen, or a new request, closes it again.
  const [step, setStep] = useState<'face' | 'ask' | 'scan'>('face');
  const [shown, setShown] = useState(approval?.id);
  const [looks, setLooks] = useState(0);
  const [found, setFound] = useState(true);
  const face = useFaceGate(true);
  if (approval?.id !== shown) {
    setShown(approval?.id);
    setStep('face');
    setFound(true);
    face.ask();
  }
  const id = approval?.id;
  const open = approval?.state === 'open';
  const until = approval?.until ?? 0;
  const state = approval?.state;
  useEffect(() => {
    if (!id || !open) return;
    const timer = setTimeout(() => expireElsewhere(id), Math.max(0, until - Date.now()) + 50);
    return () => clearTimeout(timer);
  }, [id, open, until]);
  useEffect(() => {
    if (state === 'approved') feel('success', 'success');
    else if (state === 'stopped') feel('end', 'warning');
  }, [state]);

  const leave = () => {
    doneElsewhere();
    closeFlow();
  };
  const over = ending(approval);
  const waiting = !over && approval ? approval : null;
  const busy = waiting?.state === 'sending';
  const site = waiting ? SITE[waiting.site] : null;
  const again = () => {
    setFound(true);
    setLooks(looks + 1);
  };
  const title = over?.title ?? (step === 'face' ? 'Sign-in request' : step === 'ask' ? 'Is this you signing in?' : 'Point your phone at the code');
  const top = { alignItems: 'center', gap: short ? 13 : 20 } as const;
  // Who is asking, then who is asked: the site on the computer, and this app.
  const pair = <Connection from="irs" to="america" size={short ? 60 : 72} dark={look().night} label="The IRS is asking America if this is you" />;

  return (
    <View style={{ flex: 1 }}>
      <Page title={title} enter={false}>
        <View style={{ paddingHorizontal: 23, paddingTop: short ? 23 : 45, paddingBottom: 25, gap: short ? 16 : 24 }}>
          {over ? <>
            <View style={top}>
              {over.good ? (
                <View style={{ width: short ? 62 : 76, height: short ? 62 : 76, borderRadius: 38, backgroundColor: '#E3F2E9', alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="check" size={short ? 36 : 44} sw={2.6} color={green} />
                </View>
              ) : <AppIcon end="irs" size={short ? 60 : 72} dark={look().night} />}
              <Title center>{over.title}</Title>
              <Body center>{over.body}</Body>
            </View>
            <Action label="Done" onPress={leave} />
          </> : waiting && site && step === 'scan' ? <>
            <View style={{ gap: short ? 8 : 12 }}>
              <Title>Point your phone at the code</Title>
              <Body>It is on the computer’s screen, under “Check your phone”.</Body>
            </View>
            {found ? <DeskCamera key={looks} starts={CODE} height={short ? 220 : 260} onRead={(text) => { const secret = secretIn(text, waiting.id); if (secret) answerElsewhere(waiting.id, secret); else setFound(false); }} onNothing={() => setFound(false)} /> : (
              <View style={[box, { paddingHorizontal: 16, paddingVertical: 15, gap: 4 }]}>
                <Txt style={type(17, 23, 700, ink)}>No code for this sign-in in view</Txt>
                <Txt style={type(15, 21, 400, gray)}>The computer shows it under “Check your phone” until the request runs out.</Txt>
              </View>
            )}
            {waiting.wrong && found ? <Body small>That code was not for this request. Use the one on your computer’s screen now.</Body> : null}
            {Platform.OS === 'web' ? <Body small center>Browser harness: the camera is acted. It is shown the code on the computer beside this phone, and the app reads it.</Body> : null}
            <View style={{ gap: 4 }}>
              {found ? null : <Action label="Look again" onPress={again} />}
              <Link center label="Back" onPress={() => setStep('ask')} />
            </View>
          </> : waiting && site && step === 'ask' ? <>
            <View style={top}>
              {pair}
              <Title center>Is this you signing in?</Title>
              <Body center>{`Someone is using Login with America to sign in to ${site.name} as you.`}</Body>
            </View>
            <View style={[box, { paddingHorizontal: 16, paddingVertical: 15, gap: 7 }]}>
              <Txt style={type(17, 23, 700, ink)}>{site.account}</Txt>
              <Fact icon="computer">{waiting.browser}</Fact>
              <Fact icon="pin">{`Near ${waiting.near}`}</Fact>
              <Fact icon="clock">{`Asked at ${sessionTime(waiting.until - LASTS)}`}</Fact>
            </View>
            <Body small center>Say yes only if you are at that computer now.</Body>
            <View style={{ gap: 12 }}>
              <Action label="Yes, scan the code on its screen" busy={busy} onPress={() => { if (!busy) setStep('scan'); }} />
              <Action label="No, it’s not me" outline danger onPress={() => answerElsewhere(waiting.id, null)} />
            </View>
            <Link center label="Not now" onPress={leave} />
          </> : (
            <View style={top}>
              {pair}
              <Title center>Sign-in request</Title>
              <Body center>{face.note ?? 'Look at your phone to open it.'}</Body>
              {face.stopped ? <View style={{ alignSelf: 'stretch', marginTop: 8 }}><Action label={`Open with ${UNLOCK}`} onPress={face.ask} /></View> : null}
              <Link center label="Not now" onPress={leave} />
            </View>
          )}
        </View>
      </Page>
      {waiting && step === 'face' && face.asking ? <FaceCheck onPassed={() => { face.passed(); setStep('ask'); }} onCancel={face.cancel} /> : null}
    </View>
  );
}
