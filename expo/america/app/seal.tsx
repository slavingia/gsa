import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { LoginWithAmerica } from '../../src/components/america/login-with';
import { Answers, useAnswers, type Source } from '../../src/components/checks';
import { Connection, type End } from '../../src/components/connect';
import { Mark } from '../../src/components/marks';
import { font, Header } from '../../irs/components/irs';
import { green, ink, Link, Page } from '../../src/components/portal/daylight';
import { Screen } from '../../src/components/screen';
import { Icon, Intro, Txt, type IconName } from '../../src/components/ui';
import { offer, SOURCES } from '../../src/sealing';
import { type as plain } from '../../src/theme';
import { feel } from '../../src/feel';
import { useShort } from '../../src/frame';
import { closeFlow } from '../../src/navigation';
import { goToWallet, saveSealed, usePersona, useWallet } from '../../src/store';
import { askLogin } from '../../src/zk/login';
import { acceptSeals, isFact, sealAmount, type Fact, type Sealed } from '../../src/zk/sealed';

const line = '#D6D7D9';
/** Whose icon stands beside America's on each agency's page: the agency whose app would seal the fact. */
const ENDS: Record<Fact, End> = { agi: 'irs', ssa_earnings: 'ssa', va_rating: 'va', medicare_b: 'medicare', medicaid_ut: 'utah' };
const points: [IconName, string][] = [
  ['check', 'Login with America signs the seal. It can’t open it.'],
  ['person', 'You choose who gets an answer, one question at a time.'],
];

function Arrived({ sealed }: { sealed: Sealed }) {
  const focused = useIsFocused();
  const checks: Source[] = [
    { title: 'Login with America signature', sub: 'Checked on this device', left: <Mark name="america" size={40} />, result: 'Verified' },
    { title: sealed.fact === 'agi' ? 'Seals from the IRS app' : `Seals from ${SOURCES[sealed.fact].short}`, sub: `${sealed.made} seals only this phone opens`, icon: 'lock', result: 'Match' },
  ];
  const step = useAnswers(checks.length, {
    onLast() {
      if (focused) saveSealed(sealed);
    },
    onDone() {
      if (!focused) return;
      feel('success', 'success');
      if (sealed.fact === 'agi') router.replace({ pathname: '/income', params: { added: '1' } });
      else router.replace({ pathname: '/sealed-fact', params: { fact: sealed.fact, added: '1' } });
    },
  });
  return (
    <Screen title="Checking seals" lead={sealed.fact === 'agi' ? 'The amount stays on this device.' : SOURCES[sealed.fact].stays}>
      <Intro>{sealed.fact === 'agi' ? 'Your wallet checks what the IRS app handed over before it keeps anything.' : 'Your wallet checks what the agency’s app handed over before it keeps anything.'}</Intro>
      <View style={{ marginTop: 16 }}>
        <Answers sources={checks} step={step} />
      </View>
    </Screen>
  );
}

/**
 * An agency app's side of a sealed fact, drawn here because only the wallet is in this repository. The app reads the
 * figure it already shows the person, seals it on the phone, has Login with America sign the seals, and hands the wallet the
 * seals and the numbers that open them. Login with America is sent the seals, the fact's name, a year and a status. The IRS
 * page is drawn in the IRS's style. The other agencies get a plain bar with their name.
 *
 * It is a page where one app offers another something, so the two icons stand at its top with dots between them:
 * the agency that offers on the left, America on the right (connect.tsx).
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

  const params = useLocalSearchParams<{ fact?: string }>();
  const fact = isFact(params.fact) ? params.fact : 'agi';
  const source = SOURCES[fact];
  const irs = fact === 'agi';
  const made = offer(fact, person, files);
  const { amount, year, status } = made ?? { amount: NaN, year: NaN, status: 'current' as const };
  // The IRS's pages have their own type. The others use the wallet's.
  const text = (size: number, lineHeight: number, bold = false, color: string = ink) => (irs ? font(size, lineHeight, bold, color) : plain(size, lineHeight, bold ? 700 : 400, color));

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
        const { trust, tokens } = await askLogin({ fact, year, status, seals: openings.map((o) => o.seal) }, controller.signal);
        if (controller.signal.aborted) return;
        const kept = acceptSeals(fact, amount, year, status, openings, tokens, trust);
        if (kept) setSealed(kept);
        else setFailed('mismatch');
      } catch {
        if (!controller.signal.aborted) setFailed('offline');
      }
      if (!controller.signal.aborted) setBusy(false);
    }, 60);
  };

  if (sealed) return <Arrived sealed={sealed} />;
  if (!proof || !made || !Number.isSafeInteger(amount) || !Number.isSafeInteger(year)) return null;
  const bar = (
    <View accessible accessibilityRole="header" accessibilityLabel={source.footer} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: short ? 56 : 66, paddingHorizontal: 20, backgroundColor: source.bar }}>
      {source.mark ? <Mark name={source.mark} size={36} /> : null}
      <Txt style={plain(19, 24, 700, '#FFFFFF')}>{source.agency}</Txt>
    </View>
  );
  return (
    <Page title={made.page} header={irs ? <Header /> : bar}>
      <View style={{ flex: 1, paddingTop: short ? 10 : 26, paddingHorizontal: 22, paddingBottom: short ? 12 : 22, gap: short ? 8 : 16 }}>
        <View style={{ alignItems: 'center', paddingBottom: short ? 0 : 4 }}>
          <Connection from={ENDS[fact]} to="america" size={short ? 40 : 64} label={`${source.agency} is offering to add this to America`} />
        </View>
        <Txt accessibilityRole="header" aria-level={1} style={[text(short ? 24 : 28, short ? 29 : 34, true), { textAlign: 'center' }]}>{made.heading}</Txt>
        <Txt style={[text(short ? 16 : 18, short ? 22 : 25), { textAlign: 'center' }]}>{made.intro}</Txt>
        <View style={{ borderWidth: 1, borderColor: line, backgroundColor: '#F3F3F3', paddingHorizontal: 16, paddingVertical: short ? 10 : 14, gap: 4 }}>
          <Txt style={text(16, 21, false, '#454545')}>{made.line}</Txt>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <Txt style={[text(18, 24), { flex: 1 }]}>{made.label}</Txt>
            <Txt style={text(24, 30, true)}>{made.value}</Txt>
          </View>
        </View>
        <View style={{ gap: short ? 5 : 10 }}>
          {([['lock', made.first], ...points] as [IconName, string][]).map(([icon, words]) => (
            <View key={words} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
              <View style={{ marginTop: 2 }}><Icon name={icon} size={19} sw={2.2} color={green} /></View>
              <Txt style={[text(short ? 16 : 17, short ? 21 : 23), { flex: 1 }]}>{words}</Txt>
            </View>
          ))}
        </View>
        {failed ? (
          <View accessibilityLiveRegion="polite" style={{ backgroundColor: '#FDE9E7', borderLeftWidth: 6, borderLeftColor: '#B50909', paddingHorizontal: 15, paddingVertical: 10 }}>
            <Txt style={text(18, 23, true)}>{failed === 'offline' ? 'Login with America didn’t answer' : 'The signature didn’t check out'}</Txt>
            <Txt style={text(16, 22)}>Nothing was added to the America app. You can try again.</Txt>
          </View>
        ) : null}
        <View style={{ gap: 4, marginTop: short ? 0 : 4 }}>
          {/* America's own button, the same one every agency's page shows for it. */}
          <LoginWithAmerica verb="Add to" busy={busy} onPress={seal} />
          <Link label="Not now" center onPress={leave} />
        </View>
      </View>
      <View style={{ backgroundColor: '#F3F3F3', borderTopWidth: 1, borderColor: line, paddingHorizontal: 22, paddingVertical: short ? 12 : 18, flexDirection: 'row', alignItems: 'center', gap: 9 }}>
        <Icon name="lock" color="#454545" size={18} />
        <Txt style={text(16, 22, false, '#454545')}>{source.footer}</Txt>
      </View>
    </Page>
  );
}
