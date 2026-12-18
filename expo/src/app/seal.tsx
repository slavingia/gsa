import { router, useIsFocused } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { Answers, useAnswers, type Source } from '../components/checks';
import { Mark } from '../components/marks';
import { font, Header } from '../components/portal/irs';
import { Action, green, Link, Page } from '../components/portal/page';
import { Screen } from '../components/screen';
import { Icon, Intro, Txt, type IconName } from '../components/ui';
import { feel } from '../feel';
import { useShort } from '../frame';
import { closeFlow } from '../navigation';
import { goToWallet, saveSealed, usePersona, useWallet } from '../store';
import { askLogin } from '../zk/login';
import { acceptSeals, sealAmount, type Sealed } from '../zk/sealed';

const line = '#D6D7D9';
const points: [IconName, string][] = [
  ['lock', 'The amount is sealed on this phone and stays here.'],
  ['check', 'Login.gov signs the seal. It can’t open it.'],
  ['person', 'You choose who gets an answer, one question at a time.'],
];

function Arrived({ sealed }: { sealed: Sealed }) {
  const focused = useIsFocused();
  const checks: Source[] = [
    { title: 'Login.gov signature', sub: 'Checked on this device', left: <Mark name="login" size={40} />, result: 'Verified' },
    { title: 'Seals from the IRS app', sub: `${sealed.made} seals only this phone opens`, icon: 'lock', result: 'Match' },
  ];
  const step = useAnswers(checks.length, {
    onLast() {
      if (focused) saveSealed(sealed);
    },
    onDone() {
      if (!focused) return;
      feel('success', 'success');
      router.replace({ pathname: '/income', params: { added: '1' } });
    },
  });
  return (
    <Screen title="Checking seals" lead="The amount stays on this device.">
      <Intro>Your wallet checks what the IRS app handed over before it keeps anything.</Intro>
      <View style={{ marginTop: 16 }}>
        <Answers sources={checks} step={step} />
      </View>
    </Screen>
  );
}

/**
 * The IRS app's side of a sealed amount, drawn here because only the wallet is in this repository. The IRS app reads
 * the figure it already shows the person, seals it on the phone, has Login.gov sign the seals, and hands the wallet
 * the seals and the numbers that open them. Login.gov is sent the seals, the tax year and the return type.
 */
export default function Seal() {
  const short = useShort();
  const person = usePersona();
  const { files, proof } = useWallet();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<'offline' | 'mismatch' | null>(null);
  const [sealed, setSealed] = useState<Sealed | null>(null);
  const asking = useRef<AbortController | null>(null);
  useEffect(() => () => asking.current?.abort(), []);

  const record = files.irs?.fields;
  const amount = Number((record?.['Adjusted gross income'] ?? '').replace(/[^0-9-]/g, ''));
  const year = Number(record?.['Tax year']);
  const status = person.delegation.people.some((p) => p.sub.includes('on your tax return')) ? 'joint' : 'single';

  const leave = () => {
    goToWallet();
    closeFlow();
  };
  const seal = () => {
    if (busy) return;
    const controller = new AbortController();
    asking.current = controller;
    setBusy(true);
    setFailed(null);
    // A moment for the button to show it is working before the phone does the sums.
    setTimeout(async () => {
      try {
        const openings = sealAmount(amount);
        const { trust, tokens } = await askLogin({ year, status, seals: openings.map((o) => o.seal) }, controller.signal);
        if (controller.signal.aborted) return;
        const made = acceptSeals(amount, year, status, openings, tokens, trust);
        if (made) setSealed(made);
        else setFailed('mismatch');
      } catch {
        if (!controller.signal.aborted) setFailed('offline');
      }
      if (!controller.signal.aborted) setBusy(false);
    }, 60);
  };

  if (sealed) return <Arrived sealed={sealed} />;
  if (!proof || !record || !Number.isSafeInteger(amount) || !Number.isSafeInteger(year)) return null;
  return (
    <Page title="Add income to Login.gov" header={<Header />}>
      <View style={{ flex: 1, paddingTop: short ? 18 : 30, paddingHorizontal: 22, paddingBottom: short ? 14 : 22, gap: short ? 12 : 18 }}>
        <Txt accessibilityRole="header" aria-level={1} style={font(short ? 26 : 30, short ? 31 : 36, true)}>Add your income to Login.gov, sealed</Txt>
        <Txt style={font(short ? 17 : 18, short ? 23 : 25)}>Prove your income is under a limit without showing anyone the amount.</Txt>
        <View style={{ borderWidth: 1, borderColor: line, backgroundColor: '#F3F3F3', paddingHorizontal: 16, paddingVertical: short ? 10 : 14, gap: 4 }}>
          <Txt style={font(16, 21, false, '#454545')}>{year} tax return · {status === 'joint' ? 'Joint' : 'Single'}</Txt>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <Txt style={[font(18, 24), { flex: 1 }]}>Adjusted gross income</Txt>
            <Txt style={font(24, 30, true)}>{record['Adjusted gross income']}</Txt>
          </View>
        </View>
        <View style={{ gap: short ? 6 : 10 }}>
          {points.map(([icon, text]) => (
            <View key={text} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
              <View style={{ marginTop: 2 }}><Icon name={icon} size={19} sw={2.2} color={green} /></View>
              <Txt style={[font(17, 23), { flex: 1 }]}>{text}</Txt>
            </View>
          ))}
        </View>
        {failed ? (
          <View accessibilityLiveRegion="polite" style={{ backgroundColor: '#FDE9E7', borderLeftWidth: 6, borderLeftColor: '#B50909', paddingHorizontal: 15, paddingVertical: 10 }}>
            <Txt style={font(18, 23, true)}>{failed === 'offline' ? 'Login.gov didn’t answer' : 'The signature didn’t check out'}</Txt>
            <Txt style={font(16, 22)}>Nothing was added to the Login.gov app. You can try again.</Txt>
          </View>
        ) : null}
        <View style={{ gap: 4, marginTop: short ? 0 : 4 }}>
          <Action label={busy ? 'Sealing' : 'Seal and add to Login.gov'} busy={busy} onPress={seal} />
          <Link label="Not now" center onPress={leave} />
        </View>
      </View>
      <View style={{ backgroundColor: '#F3F3F3', borderTopWidth: 1, borderColor: line, paddingHorizontal: 22, paddingVertical: short ? 12 : 18, flexDirection: 'row', alignItems: 'center', gap: 9 }}>
        <Icon name="lock" color="#454545" size={18} />
        <Txt style={font(16, 22, false, '#454545')}>Internal Revenue Service</Txt>
      </View>
    </Page>
  );
}
