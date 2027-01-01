import type { ReactNode } from 'react';
import { Platform, View } from 'react-native';

import { openApp } from '../../src/apps/phone';
import { LoginWithAmerica } from '../../src/components/america/login-with';
import { AmericaTile, Flag } from '../../src/components/america/mark';
import { PrintedMark } from '../../src/components/marks';
import { Tap } from '../../src/components/motion';
import { ink, linkTarget, Page } from '../../src/components/portal/daylight';
import { Txt } from '../../src/components/ui';
import { useShort } from '../../src/frame';
import { type } from '../../src/theme';
import { AGENCIES, attributeKey, fact } from '../../src/verifier/facts';
import { own, useRecords } from '../../src/verifier/mine';
import { loginWithAmerica, signOut, useVa, type Session } from '../store';

const navy = '#162E51';
const blue = '#005EA2';
const line = '#DFE1E2';
const gray = '#454545';
const white = '#FFFFFF';
// Source Sans, the face the VA's sites are set in. The files are the ones the other agency stand-ins use.
const font = (size: number, height: number, bold = false, color = ink) => ({
  ...type(size, height, bold ? 700 : 400, color),
  ...(Platform.OS === 'web' ? { fontFamily: bold ? 'IRSBold' : 'IRSRegular' } : {}),
});

export function Header({ session, section = 'Health and benefits' }: { session?: Session; section?: string }) {
  const short = useShort();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: short ? 56 : 64, paddingHorizontal: 20, backgroundColor: navy }}>
      <View accessible accessibilityRole="image" accessibilityLabel="Veterans Affairs">
        <Txt aria-hidden style={[font(30, 36, true, white), { letterSpacing: -1 }]}>VA</Txt>
      </View>
      {session ? (
        <Tap accessibilityRole="button" accessibilityLabel="Sign out" onPress={signOut} style={{ height: 44, paddingHorizontal: 8, marginRight: -8, justifyContent: 'center' }}>
          <Txt style={font(17, 22, false, white)}>Sign out</Txt>
        </Tap>
      ) : <Txt style={font(17, 22, false, white)}>{section}</Txt>}
    </View>
  );
}

function Footer() {
  return (
    <View style={{ borderTopWidth: 1, borderColor: line, paddingHorizontal: 22, paddingVertical: 16, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <PrintedMark name="va" width={26} />
      <Txt style={font(16, 22, false, gray)}>U.S. Department of Veterans Affairs</Txt>
    </View>
  );
}

function SignIn({ last }: { last?: Session }) {
  const short = useShort();
  return (
    <Page title="VA sign-in" enter={!!last} header={<Header />}>
      <View style={{ flex: 1, paddingTop: short ? 24 : 40, paddingHorizontal: 22, paddingBottom: 22, gap: short ? 16 : 22 }}>
        {last ? (
          <View accessibilityLiveRegion="polite" style={{ backgroundColor: last.ended === 'reported' ? '#FDE9E7' : '#ECF3EC', borderLeftWidth: 6, borderLeftColor: last.ended === 'reported' ? '#B50909' : '#008817', paddingHorizontal: 15, paddingVertical: 12 }}>
            <Txt style={font(19, 24, true)}>{last.ended === 'reported' ? 'We signed them out' : 'You’re signed out'}</Txt>
          </View>
        ) : null}
        <View style={{ gap: 10 }}>
          <Txt accessibilityRole="header" aria-level={1} style={font(32, 38, true)}>Your VA health care and benefits</Txt>
          <Txt style={font(19, 26)}>See your disability rating, your claims and your letters.</Txt>
        </View>
        <LoginWithAmerica onPress={loginWithAmerica} />
        <Txt style={font(16, 22, false, gray)}>The VA doesn’t get your ID photo or a selfie.</Txt>
      </View>
      <Footer />
    </Page>
  );
}

function Card({ children }: { children: ReactNode }) {
  return <View style={{ backgroundColor: white, borderWidth: 1, borderColor: line, borderRadius: 6, padding: 16, gap: 8 }}>{children}</View>;
}

function Home({ session }: { session: Session }) {
  const short = useShort();
  const records = useRecords();
  const rows = ['veteran', 'va-health', 'post-911'].flatMap((id) => {
    const f = fact(id);
    const held = records?.attributes[attributeKey(f)];
    return held ? [[f.name, own(f, held.value)]] : [];
  });
  const rating = records?.attributes[attributeKey(fact('rating'))];
  return (
    <Page title="VA home" header={<Header session={session} />} background="#F0F0F0">
      <View style={{ flex: 1, padding: 18, gap: short ? 12 : 16 }}>
        <Txt accessibilityRole="header" aria-level={1} style={font(short ? 26 : 29, 35, true)}>{`Welcome, ${session.name}`}</Txt>
        {rating ? (
          <Card>
            <Txt accessibilityRole="header" aria-level={2} style={font(18, 23, true)}>Disability rating</Txt>
            <Txt style={font(44, 48, true, navy)}>{own(fact('rating'), rating.value)}</Txt>
            <Txt style={font(16, 22, false, gray)}>Combined, service-connected</Txt>
          </Card>
        ) : null}
        {rows.length ? (
          <Card>
            <Txt accessibilityRole="header" aria-level={2} style={font(18, 23, true)}>On your record</Txt>
            {rows.map(([label, value]) => (
              <View key={label} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
                <Txt style={[font(17, 23), { flex: 1 }]}>{label}</Txt>
                <Txt style={font(17, 23, true)}>{value}</Txt>
              </View>
            ))}
          </Card>
        ) : <Card><Txt style={font(17, 23)}>{`${AGENCIES.va.full} has no record for you.`}</Txt></Card>}
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <AmericaTile size={40} />
            <Txt style={[font(16.5, 22), { flex: 1 }]}>Someone needs proof of your rating? America can show yes or no in place of a letter.</Txt>
          </View>
          <Tap accessibilityRole="button" accessibilityLabel="America app" onPress={() => openApp('america')} style={{ ...linkTarget, flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 44, alignSelf: 'flex-start' }}>
            <Flag width={21} />
            <Txt style={[font(17, 22, true, blue), { textDecorationLine: 'underline' }]}>America app</Txt>
          </Tap>
        </Card>
      </View>
      <Footer />
    </Page>
  );
}

export function VA() {
  const { session } = useVa();
  return session && !session.ended ? <Home session={session} /> : <SignIn last={session ?? undefined} />;
}
