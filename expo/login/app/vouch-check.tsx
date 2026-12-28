import { Redirect, router, useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { StepMark } from '../../src/components/controls';
import { Mark } from '../../src/components/marks';
import { Action, Body, Close, ink, Link, LoginHeader, Page, Title } from '../../src/components/portal/page';
import { Icon, Txt } from '../../src/components/ui';
import { feel, timeline } from '../../src/feel';
import { useShort } from '../../src/frame';
import { closeFlow } from '../../src/navigation';
import { checkSample } from '../../src/proof/mdl';
import { storyDate, vouch } from '../../src/proof/vouch';
import { sample, testKey } from '../../src/proof/vouch.json';
import { finishVerification, useSender } from '../../src/store';
import { type } from '../../src/theme';

/**
 * Login.gov checks the statement Treasury signed before it accepts anything in it. The check is real: the browser
 * rebuilds what was signed from the fields shown on the screen before and verifies the signature with Treasury's
 * test key. A statement that fails, or a browser that cannot check, leaves the person unverified with the usual
 * ways to verify still open.
 */
export default function VouchCheck() {
  const focused = useIsFocused();
  const sender = useSender();
  if (sender !== 'accounts') return <Redirect href="/" />;
  return focused ? <Check /> : null;
}

type Signature = Awaited<ReturnType<typeof checkSample>>;

function Check() {
  const [result, setResult] = useState<Signature>();
  const [done, setDone] = useState(false);
  const short = useShort();
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const wait = new Promise<void>((resolve) => { timer = setTimeout(resolve, 1500); });
    Promise.all([checkSample(sample, testKey, storyDate, vouch), wait]).then(([value]) => {
      if (!live) return;
      setResult(value);
      feel(value === 'verified' ? 'tick' : 'nope', value === 'verified' ? 'light' : 'warning');
    });
    return () => { live = false; clearTimeout(timer); };
  }, []);

  const verified = result === 'verified';
  useEffect(() => {
    if (!verified) return;
    return timeline([
      [1300, () => { setDone(true); feel('success', 'success'); }],
      [2750, () => {
        finishVerification('treasury');
        router.replace('/vouch-done');
      }],
    ]);
  }, [verified]);

  const header = <LoginHeader right={<Close onPress={closeFlow} />} />;
  if (result && !verified) {
    return (
      <Page title="Check failed" header={header}>
        <View style={{ paddingHorizontal: 22, paddingTop: 32, gap: 18 }}>
          <Title>We couldn’t accept Treasury’s check</Title>
          <Body>{result === 'invalid' ? 'The signature on Treasury’s statement didn’t pass the check. Nothing was accepted.' : 'This browser can’t check the signature. Nothing was accepted. Try another browser or verify another way.'}</Body>
          <Action label="Choose another way" onPress={() => router.replace('/ways')} />
        </View>
      </Page>
    );
  }

  const steps: [string, 'done' | 'busy' | 'idle'][] = [
    [verified ? 'Treasury’s signature verified' : 'Checking Treasury’s signature', verified ? 'done' : 'busy'],
    [done ? 'Identity verified by Login.gov' : 'Checking your information', done ? 'done' : verified ? 'busy' : 'idle'],
  ];
  return (
    <Page title="Login.gov identity check" header={header}>
      <View style={{ alignItems: 'center', paddingHorizontal: 22, paddingTop: short ? 18 : 32, paddingBottom: 16, gap: short ? 16 : 24 }}>
        <View accessibilityLiveRegion="polite"><Title center>{done ? 'Identity verified' : 'Verifying your identity'}</Title></View>
        <View style={{ borderRadius: 70, backgroundColor: done ? '#E2F2E7' : '#E9F1F8', alignItems: 'center', justifyContent: 'center', width: short ? 96 : 113, height: short ? 96 : 113 }}>
          {done ? <Icon name="check" size={short ? 54 : 65} sw={2.4} color="#216E46" /> : <Mark name="accounts" size={short ? 52 : 62} />}
        </View>
        <View accessibilityLiveRegion="polite" style={{ width: '100%', borderColor: '#C5CFD5', borderWidth: 1, padding: 16, borderRadius: 6, gap: 13 }}>
          {steps.map(([label, state]) => (
            <View key={label} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <StepMark state={state} /><Txt style={type(16, 21, 500, ink)}>{label}</Txt>
            </View>
          ))}
        </View>
        <Body center>{done ? 'Opening America…' : 'No photo of your ID and no selfie this time.'}</Body>
        <Body center small>Login.gov checks the signature on this phone. Treasury isn’t told where you sign in after this.</Body>
        {done ? null : <Link label="Verify another way" onPress={() => router.replace('/ways')} center />}
      </View>
    </Page>
  );
}
