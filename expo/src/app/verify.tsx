import { Redirect, router, useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Stamp } from '../components/cards';
import { Answers, useAnswers, type Source } from '../components/checks';
import { Button } from '../components/glass';
import { Mark, Portrait } from '../components/marks';
import { Screen } from '../components/screen';
import { chevron, Heading, Intro, Note, Row, Sheet, Txt } from '../components/ui';
import { feel } from '../feel';
import { useShort } from '../frame';
import { closeFlow } from '../navigation';
import { checkSample } from '../proof/mdl';
import { sample, testKey } from '../proof/utah.json';
import { finishVerification, usePersona, useWallet } from '../store';
import { C, type } from '../theme';

export default function Verify() {
  const [approved, approve] = useState(false);
  const { name, born, license } = usePersona();
  const short = useShort();
  const { proof } = useWallet();
  if (approved) return <Match />;
  if (proof) return <Redirect href="/" />;
  return (
    <Screen
      title="GET Mobile ID"
      nav="close"
      actions={
        <>
          <Button primary label="Share with Login.gov" onPress={() => approve(true)} sound="send" />
          <Button label="Don’t share" onPress={closeFlow} sound="back" />
        </>
      }>
      <Intro>Sample of a proposed request in Utah’s app.</Intro>
      <Sheet mt={short ? 10 : 18}>
        <View style={{ paddingVertical: short ? 7 : 14, alignItems: 'center', gap: 4, backgroundColor: '#D9E9F0' }}>
          <View style={{ position: 'absolute', top: 14, left: 16 }}><Mark name="utah" size={34} /></View>
          {short ? null : <Txt style={[type(16, 20, 800), { letterSpacing: 1.2 }]}>UTAH</Txt>}
          <Portrait size={short ? 59 : 100} />
        </View>
        <View style={{ backgroundColor: '#153459', paddingVertical: 11, alignItems: 'center' }}>
          <Txt style={type(15, 20, 600, '#FFFFFF')}>Login.gov wants to verify your identity</Txt>
        </View>
        <Row first title="Name and birth date" sub={`${name} · ${born}`} minHeight={54} />
        <Row title="License number and expiration" sub={`${license.number} · ${license.expires}`} minHeight={54} />
        <Row title="License photo" sub="To match you to a live selfie" minHeight={54} />
        <Row title="See the data fields" sub="Address and driving privileges stay here" right={chevron} minHeight={56} onPress={() => router.push('/fields')} />
      </Sheet>
      <Note>One check. Login.gov would keep your name and birth date for your account.</Note>
    </Screen>
  );
}

type Signature = Awaited<ReturnType<typeof checkSample>>;

function Match() {
  const [result, setResult] = useState<Signature>();
  const [started, setStarted] = useState(false);
  const focused = useIsFocused();
  const person = usePersona();
  const short = useShort();
  useEffect(() => {
    let live = true;
    checkSample(sample, testKey, '2026-12-13T12:00:00Z').then((value) => {
      if (live) setResult(value);
    });
    return () => { live = false; };
  }, []);
  const sources: Source[] = [
    { title: 'Utah mobile ID', sub: 'Six requested fields', left: <Mark name="get" />, result: 'Shared' },
    { title: 'Issuer signature', sub: result === 'verified' ? 'Checked here with a test key' : 'Simulated on this device', left: <Mark name="utah" />, result: result === 'verified' ? 'Valid' : 'Simulated' },
    { title: 'Selfie and ID photo', sub: 'Simulated live face check', icon: 'person', result: 'Match' },
    { title: 'Login.gov', sub: 'Sample identity check', left: <Mark name="login" />, result: 'IAL2' },
  ];
  const step = useAnswers(started ? sources.length : 0, {
    onLast() {
      if (!focused) return;
      finishVerification('utah');
      feel('success', 'success');
    },
  });
  const done = started && step === sources.length;
  if (result === 'invalid') {
    return (
      <Screen title="Check failed" nav="close" actions={<Button label="Choose another way" onPress={closeFlow} />}>
        <Intro>We couldn’t verify the sample signature. Your wallet is still unverified.</Intro>
      </Screen>
    );
  }
  const size = short ? 86 : 116;
  return (
    <Screen
      title={done ? 'Identity verified' : started ? 'Checking your ID' : 'Match your photo'}
      nav="close"
      lead="Our goal is 10 seconds. This demo isn’t timed."
      actions={
        <Button
          primary
          label={done ? 'Open my wallet' : started ? 'Verifying identity' : !result ? 'Checking signature' : 'Use sample selfie'}
          busy={!result || (started && !done)}
          onPress={done ? closeFlow : () => setStarted(true)}
        />
      }>
      <Intro>{done ? 'Jordan can now answer the IRS sign-in request with one approval.' : 'Compare the license portrait with a live selfie. This demo uses drawings and never opens a camera.'}</Intro>
      <Sheet mt={short ? 10 : 18} style={{ flexDirection: 'row', justifyContent: 'center', gap: 30, paddingVertical: short ? 12 : 18 }}>
        {['License photo', 'Sample selfie'].map((label, i) => (
          <View key={label} style={{ alignItems: 'center', gap: 6 }}>
            <Portrait size={size} selfie={i === 1} />
            <Txt style={type(14, 18, 600)}>{label}</Txt>
          </View>
        ))}
        {done ? <View style={{ position: 'absolute', top: size / 2 - 7, alignSelf: 'center', backgroundColor: '#FFFFFF', borderRadius: 30, padding: 2 }}><Stamp size={46} fill={C.green} check="#FFFFFF" quiet /></View> : null}
      </Sheet>
      {started ? (
        <View style={{ marginTop: short ? 10 : 16 }}><Answers step={step} sources={sources} /></View>
      ) : (
        <View>
          <Heading>Back in Login.gov</Heading>
          <Sheet>
            <Row first left={<Mark name="utah" />} title={result === 'verified' ? 'Test signature verified' : result ? 'Signature check simulated' : 'Checking signature'} sub={result === 'unavailable' ? 'Web Crypto isn’t available here.' : 'A test key stands in for the state.'} />
            <Row left={<Mark name="login" />} title={person.name} sub="Login.gov would discard the selfie after the match." />
          </Sheet>
          <Note>This sample assumes a confirmed contact, a trusted issuer and a device check. A real identity check would need all three.</Note>
        </View>
      )}
    </Screen>
  );
}
