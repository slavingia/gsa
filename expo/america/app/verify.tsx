import { router, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';

import { Connection } from '../../src/components/connect';
import { StepMark } from '../../src/components/controls';
import { Consent } from '../components/consent';
import { useWalletId } from '../components/wallet-id';
import { Action, Body, box, Close, ink, Masthead, Page, Title } from '../../src/components/portal/page';
import { useSenderWords } from '../../src/components/portal/sender';
import { Txt } from '../../src/components/ui';
import { feel, timeline } from '../../src/feel';
import { useShort } from '../../src/frame';
import { closeFlow, returnToApp } from '../../src/navigation';
import { checkLicense } from '../../src/online/license';
import { checkSample } from '../../src/proof/mdl';
import { sample, testKey } from '../../src/proof/utah.json';
import { look } from '../../src/look';
import { useSender, useWallet } from '../../src/store';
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
  // Utah signed Jordan’s and the DMV signed Maya’s. Rosa’s was made from a passport by the phone’s wallet, which signed it.
  const id = useWalletId();
  const { kind } = id;
  const utah = kind === 'state';
  const { personaId } = useWallet();
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const wait = new Promise<void>((resolve) => { timer = setTimeout(resolve, 1500); });
    // Utah’s sample carries a real signature and it is checked here. A license goes through the whole online request:
    // the sample wallet seals its answer to this page, and the DMV’s signature and the phone’s are both checked. No wallet publishes a sample of a passport ID, so that check is acted.
    const check = utah ? checkSample(sample, testKey, '2026-12-13T12:00:00Z') : kind === 'license' ? checkLicense(personaId) : Promise.resolve<Signature>('verified');
    Promise.all([check, wait]).then(([value]) => {
      if (!live) return;
      setResult(value);
      feel(value === 'verified' ? 'tick' : 'nope', value === 'verified' ? 'light' : 'warning');
    });
    return () => { live = false; clearTimeout(timer); };
  }, [utah, kind, personaId]);

  const verified = result === 'verified';
  useEffect(() => {
    if (!verified) return;
    return timeline([
      [1300, () => { setDone(true); feel('success', 'success'); }],
      [2750, () => returnToApp(utah ? 'utah' : kind === 'license' ? 'license' : 'wallet')],
    ]);
  }, [verified, utah, kind]);

  const header = <Masthead right={<Close onPress={closeFlow} />} />;
  if (result && !verified) {
    return (
      <Page title="Check failed" header={header}>
        <View style={{ paddingHorizontal: 22, paddingTop: 32, gap: 18 }}>
          <Title>{kind === 'license' ? 'We couldn’t verify your license' : 'We couldn’t verify your digital identity'}</Title>
          <Body>{result === 'invalid' ? 'The signature on this credential didn’t pass the check.' : 'This browser can’t check the signature. Try another browser or use a different ID.'}</Body>
          <Action label="Choose another way" onPress={() => router.replace('/ways')} />
        </View>
      </Page>
    );
  }

  const { signer } = id;
  const steps: [string, 'done' | 'busy' | 'idle'][] = [
    [verified ? `${signer[0].toUpperCase()}${signer.slice(1)} signature verified` : `Checking ${signer} signature`, verified ? 'done' : 'busy'],
    [done ? 'Identity verified' : 'Checking your information', done ? 'done' : verified ? 'busy' : 'idle'],
  ];
  return (
    <Page title="Identity check" header={header}>
      <View style={{ alignItems: 'center', paddingHorizontal: 22, paddingTop: short ? 20 : 40, paddingBottom: 16, gap: short ? 14 : 22 }}>
        {/* The same two as on the wallet's sheet: America, and the ID it was just shown. */}
        <Connection from="america" to={id.end} size={short ? 56 : 72} dark={look().night} label={`America is checking ${id.yours}`} />
        <View accessibilityLiveRegion="polite"><Title center>{done ? 'Identity verified' : 'Verifying your identity'}</Title></View>
        <View accessibilityLiveRegion="polite" style={[box, { width: '100%', padding: 16, gap: 13 }]}>
          {steps.map(([label, state]) => (
            <View key={label} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <StepMark state={state} /><Txt style={type(16, 21, 500, ink)}>{label}</Txt>
            </View>
          ))}
        </View>
        <Body center>{done ? sender.leaving : 'No selfie or photo of your ID is needed.'}</Body>
        <Body center small>
          {kind !== 'passport' ? `America checks the signature without contacting ${id.from}.` : 'Your wallet read your passport’s chip and matched your face when you made this ID.'}
          {asked ? ` Only your verified name and ${from === 'utah' ? 'Utah’s signed ID' : 'account identifier'} go to ${sender.the}.` : ''}
        </Body>
        {done ? null : <Action outline label="Verify another way" onPress={() => router.replace('/ways')} />}
      </View>
    </Page>
  );
}
