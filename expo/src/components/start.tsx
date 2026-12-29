import { useState } from 'react';
import { AppState, View } from 'react-native';

import { useShort } from '../frame';
import { look } from '../look';
import { advanceHandoff, finishHandoff, usePersona, useSender, type Handoff } from '../store';
import { type } from '../theme';
import { UNLOCK } from '../unlock';
import { Connection } from './connect';
import { Action, blue, Body, box, edge, ink, Page, Title } from './portal/page';
import { useSenderWords } from './portal/sender';
import { Icon, Txt } from './ui';

/**
 * Login with America, for someone America already knows: another app asked who this is, so this page comes up over
 * whatever America was showing, the phone checks a face, and the person goes back to the app that asked. The two
 * apps’ icons stand at the top of it with dots between them, the one that asks and then America, and the page says
 * in words what the first is asking for.
 */
export function Start({ handoff }: { handoff: Handoff }) {
  const short = useShort();
  const sender = useSender();
  const { end, asks, the } = useSenderWords();
  // While the phone checks a face, the page says what the look is for.
  const title = handoff.step !== 'face' ? titles[handoff.step] : sender === 'utah' ? 'Verify for your claim' : `Sign in to ${the}`;
  return (
    <Page title={title} systemPrompt={handoff.step === 'face'}>
      <View style={{ paddingHorizontal: 22, paddingTop: short ? 26 : 52, paddingBottom: 15, gap: short ? 12 : 20 }}>
        <View style={{ marginBottom: short ? 4 : 10 }}>
          <Connection from={end} to="america" size={short ? 60 : 72} dark={look().night} label={asks} />
        </View>
        <Title center>{title}</Title>
        <SignInDecision handoff={handoff} />
      </View>
    </Page>
  );
}

const titles = {
  face: 'Check it’s you',
  review: 'Sign in to the IRS',
  retry: UNLOCK === 'Face ID' ? 'Try Face ID again' : 'Try again',
  // The review stays up while the answer goes back, with its button busy, so nothing jumps.
  sending: 'Sign in to the IRS',
  rejected: 'Request not accepted',
  failed: 'IRS app unavailable',
  expired: 'Request expired',
  different: 'A different wallet is open',
};

function SignInDecision({ handoff }: { handoff: Handoff }) {
  const { step } = handoff;
  const person = usePersona();
  const { the: back } = useSenderWords();
  const sender = useSender();
  // Which button was pressed, so that one shows the work while the answer goes back to the IRS app.
  const [chose, setChose] = useState<'confirm' | 'cancel' | null>(null);
  const cancel = () => {
    setChose('cancel');
    void finishHandoff(handoff);
  };
  if (step === 'face') {
    // For Utah's claim page this look also shows Utah its own credential, so it says so.
    if (sender === 'utah') return <Body center>{`Use ${UNLOCK} to share your name and your Utah ID with your unemployment claim.`}</Body>;
    return <Body center>{`Use ${UNLOCK} to sign in with America.`}</Body>;
  }
  if (step === 'review' || step === 'sending') {
    const sending = step === 'sending';
    return (
      <>
        <Body center>The IRS app wants to sign you in. If you confirm, it will receive these two things.</Body>
        <View style={box}>
          {[
            ['Verified name', person.name],
            ['Account identifier', 'A number just for the IRS app'],
          ].map(([label, value], index) => (
            <View key={label} style={{ padding: 16, gap: 4, borderTopWidth: index, borderColor: edge }}>
              <Txt style={type(17, 22, 700, ink)}>{label}</Txt>
              <Body>{value}</Body>
            </View>
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Icon name="lock" size={19} color={blue} />
          <View style={{ flex: 1 }}>
            <Body small>Checked with {UNLOCK} on this phone. Your cards, address and photo stay here.</Body>
          </View>
        </View>
        <View style={{ gap: 12 }}>
          <Action label={sending && chose !== 'cancel' ? 'Returning to the IRS…' : 'Confirm and return to IRS'} busy={sending && chose !== 'cancel'} disabled={sending && chose === 'cancel'} onPress={() => {
            if (AppState.currentState !== 'active') return;
            setChose('confirm');
            void finishHandoff(handoff, true);
          }} />
          <Action label="Cancel" busy={sending && chose === 'cancel'} disabled={sending && chose !== 'cancel'} onPress={cancel} outline />
        </View>
      </>
    );
  }
  if (step === 'retry' || step === 'different') {
    return (
      <>
        <Body center>{step === 'retry' ? `Nothing was shared. You can try again or return to ${back}.` : 'This request needs Jordan’s verified wallet. Choose Already verified and start again in the IRS app.'}</Body>
        {step === 'retry' && <Action label="Try again" onPress={() => advanceHandoff(handoff)} />}
        <Action label="Cancel" onPress={cancel} outline />
      </>
    );
  }
  return (
    <>
      <Body center>{step === 'rejected' ? 'We couldn’t verify this sign-in request. ' : ''}Nothing was shared. Start again in the IRS app.</Body>
      <Action label="Done" onPress={cancel} />
    </>
  );
}
