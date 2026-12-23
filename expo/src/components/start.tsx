import { router } from 'expo-router';
import { useState } from 'react';
import { AppState, View } from 'react-native';

import { useNfc } from '../chip/use-nfc';
import { useShort } from '../frame';
import { advanceHandoff, finishHandoff, goToIRS, usePersona, useSender, type Handoff } from '../store';
import { type } from '../theme';
import { UNLOCK } from '../unlock';
import { Mark, StateTile } from './marks';
import { Tap } from './motion';
import { Action, blue, Body, gray, ink, Link, LoginHeader, Page, Title } from './portal/page';
import { Icon, Txt } from './ui';

export function Start({ handoff, cancel = goToIRS }: { handoff?: Handoff; cancel?: () => void }) {
  const person = usePersona();
  const utah = person.id === 'jordan';
  const short = useShort();
  // On a phone that can read a chip, a real passport is offered beside the state's sample ID.
  const nfc = useNfc();
  const title = handoff ? titles[handoff.step] : 'Verify your identity';
  const account = (
    <Tap accessibilityRole="button" accessibilityLabel={`Account and settings, ${person.initials}`} onPress={() => router.push('/account')}
      style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E8F1FA' }}>
      <Txt style={type(15, 20, 700, '#153E75')}>{person.initials}</Txt>
    </Tap>
  );
  return (
    <Page title={title} header={<LoginHeader right={handoff ? null : account} />} systemPrompt={handoff?.step === 'face'}>
      <View style={{ paddingHorizontal: 22, paddingTop: short ? 18 : 32, paddingBottom: 15, gap: short ? 12 : 20 }}>
        <View style={{ gap: 10 }}>
          <Title>{title}</Title>
          {!handoff && <Body>Before you can access your IRS account, we need to make sure it’s you.</Body>}
        </View>
        {handoff ? <SignInDecision handoff={handoff} /> : <>
          <View style={{ borderWidth: 1, borderColor: '#B6C3D0', borderRadius: 7, padding: short ? 14 : 18, gap: short ? 10 : 15 }}>
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              {utah ? <StateTile size={45} /> : <Mark name="state" size={45} />}
              <View style={{ flex: 1, gap: 3 }}>
                <Txt style={type(18, 23, 700, ink)}>{utah ? 'Utah digital identity' : 'U.S. passport'}</Txt>
                <Txt style={type(14, 19, 400, gray)}>{utah ? 'Endorsed by Utah · in your phone’s wallet' : 'Department of State'}</Txt>
              </View>
            </View>
            <Body>{utah ? 'Present it from the wallet on your phone. No selfie or photo of your ID.' : 'North Carolina doesn’t issue mobile IDs yet. Your passport has your current name.'}</Body>
            <Action label={utah ? 'Use Utah digital identity' : 'Use passport chip'} onPress={() => router.push(utah ? '/verify' : '/alternative?method=passport')} />
            {utah && nfc ? <Action outline label="Use passport chip" onPress={() => router.push('/alternative?method=passport')} /> : null}
            <View style={{ alignItems: 'center', marginBottom: -5 }}>
              <Link label="Other ways to verify" onPress={() => router.push('/ways')} center />
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
            <Icon name="lock" size={19} color={blue} />
            <View style={{ flex: 1 }}>
              <Body small>{utah ? 'We ask only for what this sign-in needs. The IRS gets your verified name and an identifier for your account. It won’t see your ID.' : 'The IRS gets your verified name and an identifier for your account. It won’t see your ID or selfie.'}</Body>
            </View>
          </View>
          <Link label="Cancel and return to IRS" onPress={cancel} center />
        </>}
      </View>
    </Page>
  );
}

const titles = {
  // Drawn under the splash in the app: the same words as the step that follows, so the title does not change twice.
  opening: 'Check it’s you',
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
  const back = useSender() === 'accounts' ? 'Trump Accounts' : 'the IRS';
  // Which button was pressed, so that one shows the work while the answer goes back to the IRS app.
  const [chose, setChose] = useState<'confirm' | 'cancel' | null>(null);
  const cancel = () => {
    setChose('cancel');
    void finishHandoff(handoff);
  };
  if (step === 'face' || step === 'opening') {
    return <Body>Use {UNLOCK} to continue with Login.gov.</Body>;
  }
  if (step === 'review' || step === 'sending') {
    const sending = step === 'sending';
    return (
      <>
        <Body>The IRS app wants to sign you in. If you confirm, it will receive these two things.</Body>
        <View style={{ borderColor: '#B6C3D0', borderWidth: 1, borderRadius: 7 }}>
          {[
            ['Verified name', person.name],
            ['Account identifier', 'A number just for the IRS app'],
          ].map(([label, value], index) => (
            <View key={label} style={{ padding: 16, gap: 4, borderTopWidth: index, borderColor: '#D6D7D9' }}>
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
        <Body>{step === 'retry' ? `Nothing was shared. You can try again or return to ${back}.` : 'This request needs Jordan’s verified wallet. Choose Already verified and start again in the IRS app.'}</Body>
        {step === 'retry' && <Action label="Try again" onPress={() => advanceHandoff(handoff)} />}
        <Action label="Cancel" onPress={cancel} outline />
      </>
    );
  }
  return (
    <>
      <Body>{step === 'rejected' ? 'We couldn’t verify this sign-in request. ' : ''}Nothing was shared. Start again in the IRS app.</Body>
      <Action label="Done" onPress={cancel} />
    </>
  );
}
