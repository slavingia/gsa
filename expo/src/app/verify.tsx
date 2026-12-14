import { router, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';

import { StepMark } from '../components/controls';
import { Mark, Portrait } from '../components/marks';
import { Camera } from '../components/portal/camera';
import { Consent } from '../components/portal/consent';
import { Action, blue, Body, Close, gray, green, ink, LoginHeader, Page, Title } from '../components/portal/page';
import { Icon, Txt } from '../components/ui';
import { feel, timeline } from '../feel';
import { useShort } from '../frame';
import { closeFlow, returnToIRS } from '../navigation';
import { checkSample } from '../proof/mdl';
import { sample, testKey } from '../proof/utah.json';
import { type } from '../theme';

export default function Verify() {
  const [approved, setApproved] = useState(false);
  const approve = useCallback(() => setApproved(true), []);
  const focused = useIsFocused();
  return approved ? (focused ? <Match /> : null) : <Consent onApproved={approve} />;
}

type Signature = Awaited<ReturnType<typeof checkSample>>;

function SignatureStatus({ result }: { result?: Signature }) {
  return (
    <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
      <StepMark state={result === 'verified' ? 'done' : 'busy'} />
      <Txt style={type(16, 22, 600, result === 'verified' ? green : gray)}>{result ? 'Utah’s signature verified' : 'Checking Utah’s signature'}</Txt>
    </View>
  );
}

function Match() {
  const [result, setResult] = useState<Signature>();
  const [ready, setReady] = useState(false);
  const onReady = useCallback(() => setReady(true), []);
  const [step, setStep] = useState<'ready' | 'blink' | 'hold' | 'match' | 'verify' | 'done'>('ready');
  const started = step !== 'ready';
  const short = useShort();
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const wait = new Promise<void>((resolve) => { timer = setTimeout(resolve, 1500); });
    Promise.all([checkSample(sample, testKey, '2026-12-13T12:00:00Z'), wait]).then(([value]) => {
      if (!live) return;
      setResult(value);
      feel(value === 'verified' ? 'tick' : 'nope', value === 'verified' ? 'light' : 'warning');
    });
    return () => { live = false; clearTimeout(timer); };
  }, []);

  useEffect(() => {
    if (!started) return;
    return timeline([
      [1150, () => setStep('hold')],
      [2150, () => { setStep('match'); feel('tick', 'light'); }],
      [4400, () => { setStep('verify'); feel('tick', 'light'); }],
      [5750, () => { setStep('done'); feel('success', 'success'); }],
      [7200, () => returnToIRS('utah')],
    ]);
  }, [started]);

  const header = <LoginHeader right={<Close onPress={closeFlow} />} />;
  if (result && result !== 'verified') {
    return (
      <Page title="Check failed" header={header}>
        <View style={{ paddingHorizontal: 22, paddingTop: 32, gap: 18 }}>
          <Title>We couldn’t verify your license</Title>
          <Body>{result === 'invalid' ? 'The signature on this mobile ID didn’t pass the check.' : 'This browser can’t check the signature. Try another browser or use a different ID.'}</Body>
          <Action label="Choose another way" onPress={() => router.replace('/ways')} />
        </View>
      </Page>
    );
  }

  const title = step === 'done' ? 'Identity verified' : step === 'verify' ? 'Verifying your identity' : step === 'match' ? 'Matching your photo' : 'Take a selfie';
  const cue = { ready: ready ? 'Center your face in the oval' : 'Getting ready…', blink: 'Blink once', hold: 'Hold still', match: 'Comparing with your license photo' };
  const done = step === 'done';
  return (
    <Page title="Login.gov identity check" header={header}>
      <View style={{ alignItems: 'center', paddingHorizontal: 22, paddingTop: short ? 16 : 29, paddingBottom: 16, gap: short ? 13 : 21 }}>
        <View accessibilityLiveRegion="polite"><Title center>{title}</Title></View>
        <SignatureStatus result={result} />
        {step === 'done' || step === 'verify' ? (
          <View style={{ width: '100%', alignItems: 'center', gap: 23, paddingTop: short ? 12 : 27 }}>
            <View style={{ borderRadius: 70, backgroundColor: '#E2F2E7', alignItems: 'center', justifyContent: 'center', width: 113, height: 113 }}>
              <Icon name="check" size={65} sw={2.4} color={green} />
            </View>
            <View style={{ width: '100%', borderColor: '#C5CFD5', borderWidth: 1, padding: 16, borderRadius: 6, gap: 13 }}>
              <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                <StepMark state="done" /><Txt style={type(16, 21, 500, ink)}>Photo matched</Txt>
              </View>
              <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                <StepMark state={done ? 'done' : 'busy'} /><Txt style={type(16, 21, 500, ink)}>{done ? 'Identity verified by Login.gov' : 'Checking your information'}</Txt>
              </View>
            </View>
            <Body center>{done ? 'Returning you to the IRS…' : 'Keep this window open.'}</Body>
          </View>
        ) : (
          <>
            <View style={{ width: short ? 176 : 224, height: short ? 214 : 277, padding: 4, borderWidth: 3, borderRadius: '50%', borderColor: step === 'match' ? green : blue }}>
              <View accessible accessibilityRole="image" accessibilityLabel={step === 'match' ? 'Your selfie' : 'Camera preview'} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: '50%', overflow: 'hidden', backgroundColor: '#E9F1F8' }}>
                {result ? <Camera onReady={onReady} capture={step === 'match'} /> : <Mark name="utah" size={short ? 82 : 104} />}
              </View>
              {step === 'match' ? (
                <View style={{ position: 'absolute', bottom: 2, right: -5, padding: 4, backgroundColor: '#FFFFFF', borderRadius: 48, boxShadow: '0 2px 10px rgba(0,0,0,0.18)' }}>
                  <Portrait size={short ? 58 : 76} />
                </View>
              ) : null}
            </View>
            <Txt accessibilityLiveRegion="polite" style={[type(17, 23, 600, ink), { textAlign: 'center' }]}>{cue[step]}</Txt>
            <Body center small>Your selfie stays on this device. We delete it after the photo check.</Body>
            <View style={{ width: '100%', gap: 8 }}>
              <Action label={started ? 'Checking your photo' : 'Take selfie and sign in'} disabled={!ready || started} onPress={() => setStep('blink')} />
              <Body center small>Only your verified name and account identifier go to the IRS.</Body>
            </View>
          </>
        )}
      </View>
    </Page>
  );
}
