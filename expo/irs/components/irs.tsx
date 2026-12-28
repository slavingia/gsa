import { useState, type ReactNode } from 'react';
import { Platform, View } from 'react-native';

import { useShort } from '../../src/frame';
import { openApp } from '../../src/apps/phone';
import { usePersona } from '../../src/store';
import { continueWithLogin, sendLetters, signOut, useIrs, type Session } from '../store';
import { type } from '../../src/theme';
import { AmericaTile } from '../../src/components/america/mark';
import { Mark, PrintedMark } from '../../src/components/marks';
import { Tap } from '../../src/components/motion';
import { Icon, Txt } from '../../src/components/ui';
import { ink, linkTarget, Page } from '../../src/components/portal/page';

const navy = '#002D62';
const blue = '#00599C';
const line = '#D6D7D9';
const white = '#FFFFFF';
export const font = (size: number, height: number, bold = false, color = ink) => ({
  ...type(size, height, bold ? 700 : 400, color),
  ...(Platform.OS === 'web' ? { fontFamily: bold ? 'IRSBold' : 'IRSRegular' } : {}),
});

export function Header({ session }: { session?: Session }) {
  const short = useShort();
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: short ? 56 : 66, paddingHorizontal: 20, backgroundColor: blue }}>
        <View accessible accessibilityRole="image" accessibilityLabel="Internal Revenue Service">
          <PrintedMark name="irs" width={short ? 78 : 88} height={32} />
        </View>
        {session ? (
          <Tap accessibilityRole="button" accessibilityLabel="Sign out" onPress={() => signOut()}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 44, paddingHorizontal: 8, marginRight: -8 }}>
            <Icon name="lock" color={white} size={17} />
            <Txt style={font(17, 22, false, white)}>Sign out</Txt>
          </Tap>
        ) : <Txt style={font(17, 22, false, white)}>Individual Online Account</Txt>}
      </View>
      {session ? (
        <View style={{ backgroundColor: navy, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ borderBottomColor: '#FFFFFF', borderBottomWidth: 3, paddingTop: 2 }}>
            <Txt style={font(16, 40, true, white)}>Account Home</Txt>
          </View>
          <Tap accessibilityRole="button" accessibilityLabel="Login app" onPress={() => openApp('login')} style={{ ...linkTarget, flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 }}>
            <Icon name="wallet" color={white} size={18} />
            <Txt style={font(16, 22, false, white)}>Login app</Txt>
          </Tap>
        </View>
      ) : null}
    </View>
  );
}

function Disclosure({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ borderTopWidth: 1, borderColor: line }}>
      <Tap accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)}
        scale={1} highlight="#E7F3FF" style={{ ...linkTarget, flexDirection: 'row', alignItems: 'center', minHeight: 54, paddingVertical: 10, gap: 12 }}>
        <Txt style={[font(18, 24, true, blue), { flex: 1 }]}>{label}</Txt>
        <View style={{ transform: [{ rotate: open ? '-90deg' : '90deg' }] }}><Icon name="next" size={19} color={blue} /></View>
      </Tap>
      {open ? <Txt style={[font(17, 23), { paddingBottom: 18 }]}>{children}</Txt> : null}
    </View>
  );
}

function SignedOut({ session }: { session: Session }) {
  const reported = session.ended === 'reported';
  const color = reported ? '#B50909' : '#008817';
  return (
    <View accessibilityLiveRegion="polite" style={{ backgroundColor: reported ? '#FDE9E7' : '#ECF3EC', borderLeftWidth: 6, borderLeftColor: color, paddingHorizontal: 15, paddingVertical: 12, marginBottom: 18 }}>
      <Txt style={font(19, 24, true)}>{reported ? 'We signed them out' : 'You’re signed out'}</Txt>
      {reported ? <Txt style={font(17, 22)}>This IRS session has ended. Check your other sign-ins for anything you don’t recognize.</Txt> : null}
      <Tap accessibilityRole="button" accessibilityLabel="Review Login.gov activity" onPress={() => openApp('login', 'activity')}
        style={{ ...linkTarget, alignSelf: 'flex-start', minHeight: 44, marginBottom: -6, justifyContent: 'center' }}>
        <Txt style={[font(17, 22, true, blue), { textDecorationLine: 'underline' }]}>Review Login.gov activity</Txt>
      </Tap>
    </View>
  );
}

function SignIn({ last }: { last?: Session }) {
  const short = useShort();
  return (
    <Page title="IRS sign-in" enter={!!last} header={<Header />}>
      <View style={{ flex: 1, paddingTop: short ? 22 : 36, paddingHorizontal: 22, paddingBottom: 22 }}>
        {last ? <SignedOut session={last} /> : null}
        <Txt accessibilityRole="header" aria-level={1} style={font(32, 38, true)}>Sign in to your account</Txt>
        <Txt style={[font(19, 26), { marginTop: 12 }]}>View your balance, check your refund status and get your tax records.</Txt>
        <View style={{ marginTop: short ? 23 : 32, marginBottom: 16, gap: 15 }}>
          <Txt style={font(18, 24)}>{last ? 'You can sign in again with Login.gov.' : 'To protect your tax information, Login.gov will verify your identity the first time you sign in.'}</Txt>
          <Tap accessibilityRole="button" accessibilityLabel="Continue with Login.gov" onPress={continueWithLogin} scale={0.99} highlight="#00000030"
            style={{ backgroundColor: '#205493', minHeight: 54, borderRadius: 4, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, overflow: 'hidden' }}>
            <Txt style={font(19, 25, true, white)}>Continue with</Txt>
            <PrintedMark name="white" width={118} height={17} />
          </Tap>
        </View>
        {last ? <Tap accessibilityRole="button" accessibilityLabel="Login app" onPress={() => openApp('login')} style={{ ...linkTarget, alignSelf: 'flex-start', justifyContent: 'center', minHeight: 44 }}>
          <Txt style={[font(17, 23, true, blue), { textDecorationLine: 'underline' }]}>Login app</Txt>
        </Tap> : null}
        <View style={{ marginTop: short ? 10 : 25, borderBottomWidth: 1, borderColor: line }}>
          <Disclosure label="What do I need to sign in?">If you haven’t verified your identity with Login.gov, have your ID ready. You can use a digital identity from your state or choose another way to verify.</Disclosure>
          <Disclosure label="How is my information protected?">Login.gov checks your identity before you can access your account. The IRS doesn’t get your ID photo or selfie.</Disclosure>
        </View>
      </View>
      <View style={{ backgroundColor: '#F3F3F3', borderTopWidth: 1, borderColor: line, paddingHorizontal: 22, paddingVertical: 18, flexDirection: 'row', alignItems: 'center', gap: 9 }}>
        <Icon name="lock" color="#454545" size={18} />
        <Txt style={font(16, 22, false, '#454545')}>Internal Revenue Service</Txt>
      </View>
    </Page>
  );
}

function AccountHome({ session }: { session: Session }) {
  const person = usePersona();
  const short = useShort();
  const { refund, letters } = useIrs();
  const status = { approved: 'Refund approved', sending: 'Sending refund', sent: 'Refund sent' }[refund];
  const gap = short ? 14 : 20;
  return (
    <Page title="IRS account home" header={<Header session={session} />} background="#F3F3F3">
      <View style={{ gap, paddingHorizontal: 18, paddingVertical: gap + 3 }}>
        <View style={{ gap: 2 }}>
          <Txt accessibilityRole="header" aria-level={1} style={font(short ? 27 : 30, 36, true)}>Welcome, {person.name}</Txt>
          <Txt style={font(17, 22, false, '#454545')}>Individual Online Account</Txt>
        </View>
        <View style={{ backgroundColor: white, borderWidth: 1, borderColor: line, padding: 17, gap: short ? 6 : 10 }}>
          <Txt accessibilityRole="header" aria-level={2} style={font(23, 27, true)}>Account balance</Txt>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <Txt style={font(18, 24)}>Total amount owed</Txt>
            <Txt style={font(28, 36, true)}>$0.00</Txt>
          </View>
          <View style={{ height: 1, backgroundColor: line, marginVertical: 3 }} />
          <Txt accessibilityRole="header" aria-level={2} style={font(21, 26, true)}>2025 refund status</Txt>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Icon name="check" color="#216E46" size={20} sw={2.4} />
            <Txt style={[font(18, 24, true, '#216E46'), { flex: 1 }]}>{status}</Txt>
            <Txt style={font(20, 26, true)}>{person.refund.amount}.00</Txt>
          </View>
          {refund === 'approved' ? (
            <Tap accessibilityRole="button" accessibilityLabel="Choose an account in America" onPress={() => openApp('america', 'refund')} scale={0.99} highlight="#00000022"
              style={{ minHeight: 48, borderRadius: 4, backgroundColor: '#205493', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
              <Txt style={font(17, 23, true, white)}>Choose an account in America</Txt>
            </Tap>
          ) : null}
        </View>
        <View style={{ backgroundColor: white, borderWidth: 1, borderColor: line, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <AmericaTile size={40} />
          <View style={{ flex: 1 }}>
            <Txt accessibilityRole="header" aria-level={2} style={font(17, 22, true)}>IRS letters in America</Txt>
            <Txt style={font(15, 20, false, '#454545')}>{letters ? 'On. A letter still comes by mail too.' : 'Get a message as well as the mail.'}</Txt>
          </View>
          {letters ? <Icon name="check" color="#216E46" size={24} sw={2.4} /> : (
            <Tap accessibilityRole="button" accessibilityLabel="Turn on IRS letters in America" onPress={sendLetters} style={{ minHeight: 44, minWidth: 74, paddingHorizontal: 10, borderRadius: 4, borderWidth: 2, borderColor: blue, alignItems: 'center', justifyContent: 'center' }}>
              <Txt style={font(16, 21, true, blue)}>Turn on</Txt>
            </Tap>
          )}
        </View>
        <View style={{ backgroundColor: white, paddingHorizontal: 16, borderColor: line, borderWidth: 1, borderTopWidth: 0 }}>
          <Disclosure label="Tax records">We received your 2025 Form 1040. Your return has been processed.</Disclosure>
          <Disclosure label="Payments">No payments are scheduled. You have no outstanding balance.</Disclosure>
          <Disclosure label="Notices and letters">You have no unread notices or letters.</Disclosure>
        </View>
        <Tap accessibilityRole="button" accessibilityLabel="Signed in with Login.gov View sign-in activity" onPress={() => openApp('login', 'activity')}
          style={{ flexDirection: 'row', gap: 11, alignItems: 'center', minHeight: 60, marginVertical: -3, paddingHorizontal: 9, marginHorizontal: -6 }}>
          <Mark name="login" size={36} />
          <View style={{ flex: 1 }}>
            <Txt style={font(16, 20, false, '#454545')}>Signed in with Login.gov{' '}</Txt>
            <Txt style={[font(17, 22, true, blue), { textDecorationLine: 'underline' }]}>View sign-in activity</Txt>
          </View>
          <Icon name="next" size={20} color={blue} />
        </Tap>
      </View>
    </Page>
  );
}

export function IRS() {
  const { session: last } = useIrs();
  return last && !last.ended ? <AccountHome session={last} /> : <SignIn last={last ?? undefined} />;
}
