import * as FaceID from 'expo-local-authentication';
import { Redirect, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';

import { Button } from '../components/glass';
import { Screen } from '../components/screen';
import { Heading, IconTile, Intro, Note, Row, Sheet } from '../components/ui';
import { closeFlow } from '../navigation';
import { freshSignIn, signInReply, type SignIn } from '../proof/app-link';
import { currentSignIn, finishSignIn, paired, useSignIn } from '../proof/simulator';
import { recordSignIn, usePersona, useWallet } from '../store';

export default function SignInRequest() {
  const request = useSignIn();
  if (!paired) return <Redirect href="/" />;
  if (!request) {
    return (
      <Screen title="Request not accepted" actions={<Button primary label="Done" onPress={closeFlow} />}>
        <Intro>We couldn’t verify this sign-in request. Nothing was shared. Start again in the IRS app.</Intro>
      </Screen>
    );
  }
  return <Review key={request.nonce} request={request} />;
}

function Review({ request }: { request: SignIn }) {
  const person = usePersona();
  const { proof } = useWallet();
  const eligible = proof && person.id === 'jordan';
  const focused = useIsFocused();
  const [step, setStep] = useState<'check' | 'retry' | 'review' | 'sending' | 'failed' | 'expired'>('check');
  const sending = useRef(false);

  const send = useCallback(async (approve: boolean) => {
    if (!paired || sending.current || currentSignIn() !== request) return;
    if (approve && (!eligible || step !== 'review' || AppState.currentState !== 'active')) return;
    sending.current = true;
    setStep('sending');
    try {
      const url = signInReply(paired, request, approve ? person.name : undefined);
      await Linking.openURL(url);
      if (currentSignIn() !== request) return;
      if (approve) recordSignIn();
      finishSignIn(request);
      closeFlow();
    } catch {
      sending.current = false;
      setStep(freshSignIn(request) ? 'failed' : 'expired');
    }
  }, [eligible, person.name, request, step]);

  useEffect(() => {
    const timer = setTimeout(() => setStep('expired'), (request.iat + 300) * 1000 - Date.now());
    return () => clearTimeout(timer);
  }, [request]);

  useEffect(() => {
    if (!focused || !eligible || step !== 'check') return;
    let live = true;
    let started = false;
    const check = async () => {
      if (started || AppState.currentState !== 'active') return;
      started = true;
      try {
        const types = await FaceID.supportedAuthenticationTypesAsync();
        if (!types.includes(FaceID.AuthenticationType.FACIAL_RECOGNITION) || !await FaceID.isEnrolledAsync()) {
          if (live) setStep('retry');
          return;
        }
        if (!live || !freshSignIn(request) || currentSignIn() !== request) return;
        const result = await FaceID.authenticateAsync({
          promptMessage: 'Check it’s you before signing in to the IRS app.',
          cancelLabel: 'Cancel', disableDeviceFallback: true, fallbackLabel: '',
        });
        if (!live || currentSignIn() !== request) return;
        if (result.success) setStep('review');
        else if (result.error === 'user_cancel') await send(false);
        else setStep('retry');
      } catch {
        if (live) setStep('retry');
      }
    };
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check();
    });
    void check();
    return () => {
      live = false;
      listener.remove();
    };
  }, [eligible, focused, request, send, step]);

  useEffect(() => {
    if (step !== 'review') return;
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'background' && !sending.current) setStep('retry');
    });
    return () => listener.remove();
  }, [step]);

  if (step === 'failed' || step === 'expired') {
    return (
      <Screen title={step === 'failed' ? 'IRS app unavailable' : 'Request expired'}
        actions={<Button primary label="Done" onPress={() => { finishSignIn(request); closeFlow(); }} />}>
        <Intro>Nothing was shared. Start again in the IRS app.</Intro>
      </Screen>
    );
  }
  const ready = step === 'review';
  const busy = step === 'sending';
  const lead = !eligible ? 'This request needs Jordan’s verified wallet.'
    : ready ? 'Checked with Face ID on this phone.' : busy ? 'Taking you back to the IRS app.'
    : step === 'retry' ? 'We couldn’t check Face ID. Nothing was shared.' : 'Check it’s you with Face ID.';
  return (
    <Screen
      title="Sign-in request"
      lead={lead}
      actions={
        <>
          {eligible && (step === 'retry'
            ? <Button primary label="Try Face ID again" onPress={() => setStep('check')} />
            : <Button primary label={busy ? 'Returning to IRS' : 'Confirm and return to IRS'} busy={busy} disabled={!ready} onPress={() => send(true)} sound="send" />)}
          <Button label="Cancel" disabled={busy} onPress={() => send(false)} sound="back" />
        </>
      }>
      <Intro>The IRS app wants to sign you in. Nothing is typed.</Intro>
      <Heading>The IRS app will receive</Heading>
      <Sheet>
        <Row first minHeight={62} left={<IconTile name="id" />} title="Verified name" sub={ready ? person.name + ' · from your wallet' : 'From your wallet'} />
        <Row minHeight={62} left={<IconTile name="lock" />} title="Account identifier" sub="A number just for the IRS app" />
      </Sheet>
      <Note>Your cards, address and photo stay here. You choose whether to sign in.</Note>
    </Screen>
  );
}
