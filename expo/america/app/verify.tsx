import { router, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';

import { StepMark } from '../../src/components/controls';
import { StateTile } from '../../src/components/marks';
import { Consent } from '../components/consent';
import { Action, Body, Close, ink, Masthead, Page, rule, Title } from '../../src/components/portal/page';
import { useSenderWords } from '../../src/components/portal/sender';
import { Icon, Txt } from '../../src/components/ui';
import { feel, timeline } from '../../src/feel';
import { useShort } from '../../src/frame';
import { closeFlow, returnToApp } from '../../src/navigation';
import { checkSample } from '../../src/proof/mdl';
import { sample, testKey } from '../../src/proof/utah.json';
import { NAVY } from '../../src/look';
import { usePersona, useSender } from '../../src/store';
import { type } from '../../src/theme';

export default function Verify() {
  const [approved, setApproved] = useState(false);
  const approve = useCallback(() => setApproved(true), []);
  const focused = useIsFocused();
  return approved ? (focused ? <Check /> : null) : <Consent onApproved={approve} />;
}

type Signature = Awaited<ReturnType<typeof checkSample>>;

function Check() {
  const [result, setResult] = useState<Signature>();
  const [done, setDone] = useState(false);
  const short = useShort();
  const sender = useSenderWords();
  const from = useSender();
  const asked = from !== null;
  // Utah signed Jordan’s. Rosa’s was made from a passport by the phone’s wallet, which signed it.
  const utah = usePersona().walletId === 'state';
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const wait = new Promise<void>((resolve) => { timer = setTimeout(resolve, 1500); });
    // Utah’s sample carries a real signature and it is checked here. No wallet publishes a sample of a passport ID, so that check is acted.
    const check = utah ? checkSample(sample, testKey, '2026-12-13T12:00:00Z') : Promise.resolve<Signature>('verified');
    Promise.all([check, wait]).then(([value]) => {
      if (!live) return;
      setResult(value);
      feel(value === 'verified' ? 'tick' : 'nope', value === 'verified' ? 'light' : 'warning');
    });
    return () => { live = false; clearTimeout(timer); };
  }, [utah]);

  const verified = result === 'verified';
  useEffect(() => {
    if (!verified) return;
    return timeline([
      [1300, () => { setDone(true); feel('success', 'success'); }],
      [2750, () => returnToApp(utah ? 'utah' : 'wallet')],
    ]);
  }, [verified, utah]);

  const header = <Masthead right={<Close onPress={closeFlow} />} />;
  if (result && !verified) {
    return (
      <Page title="Check failed" header={header}>
        <View style={{ paddingHorizontal: 22, paddingTop: 32, gap: 18 }}>
          <Title>We couldn’t verify your digital identity</Title>
          <Body>{result === 'invalid' ? 'The signature on this credential didn’t pass the check.' : 'This browser can’t check the signature. Try another browser or use a different ID.'}</Body>
          <Action label="Choose another way" onPress={() => router.replace('/ways')} />
        </View>
      </Page>
    );
  }

  const signer = utah ? 'Utah’s' : 'the wallet’s';
  const steps: [string, 'done' | 'busy' | 'idle'][] = [
    [verified ? `${utah ? 'Utah’s' : 'The wallet’s'} signature verified` : `Checking ${signer} signature`, verified ? 'done' : 'busy'],
    [done ? 'Identity verified' : 'Checking your information', done ? 'done' : verified ? 'busy' : 'idle'],
  ];
  return (
    <Page title="Identity check" header={header}>
      <View style={{ alignItems: 'center', paddingHorizontal: 22, paddingTop: short ? 18 : 32, paddingBottom: 16, gap: short ? 16 : 24 }}>
        <View accessibilityLiveRegion="polite"><Title center>{done ? 'Identity verified' : 'Verifying your identity'}</Title></View>
        <View style={{ borderRadius: 70, backgroundColor: done ? '#E2F2E7' : '#E9F1F8', alignItems: 'center', justifyContent: 'center', width: short ? 96 : 113, height: short ? 96 : 113 }}>
          {done ? <Icon name="check" size={short ? 54 : 65} sw={2.4} color="#216E46" /> : utah ? <StateTile size={short ? 52 : 62} /> : <Icon name="wallet" size={short ? 46 : 54} color={NAVY} />}
        </View>
        <View accessibilityLiveRegion="polite" style={{ width: '100%', borderColor: rule('#C5CFD5'), borderWidth: 1, padding: 16, borderRadius: 6, gap: 13 }}>
          {steps.map(([label, state]) => (
            <View key={label} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <StepMark state={state} /><Txt style={type(16, 21, 500, ink)}>{label}</Txt>
            </View>
          ))}
        </View>
        <Body center>{done ? sender.leaving : 'No selfie or photo of your ID is needed.'}</Body>
        <Body center small>
          {utah ? 'America checks the signature without contacting Utah.' : 'Your wallet read your passport’s chip and matched your face when you made this ID.'}
          {asked ? ` Only your verified name and ${from === 'utah' ? 'Utah’s signed ID' : 'account identifier'} go to ${sender.the}.` : ''}
        </Body>
        {done ? null : <Action outline label="Verify another way" onPress={() => router.replace('/ways')} />}
      </View>
    </Page>
  );
}
