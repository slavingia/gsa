import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SvgXml } from 'react-native-svg';

import { Button } from '../components/glass';
import { Mark } from '../components/marks';
import { Pop, Tap } from '../components/motion';
import { Screen } from '../components/screen';
import { Splash } from '../components/splash';
import { Heading, Icon, IconTile, Intro, Note, Row, Sheet, Status, Txt } from '../components/ui';
import { feel, SPRING, timeline } from '../feel';
import { useShort } from '../frame';
import { signInIrs, usePersona, useWallet } from '../store';
import { C, type } from '../theme';

type Step = 'irs' | 'opening' | 'face' | 'confirm' | 'home';

const IRS_BLUE = '#00599C';
const INK = '#1B1B1B';
const GRAY = '#454545';

/**
 * Signing in to another app on the same phone. The IRS app hands off to this one, the phone checks the face, the
 * person confirms what goes back, and the IRS app opens signed in. Both apps are drawn here so the hand-off can be
 * followed from start to finish; the IRS screens are plain stand-ins.
 */
export default function SignIn() {
  const [step, setStep] = useState<Step>('irs');
  const [visit, setVisit] = useState(0);
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const cancel = () => {
    setVisit((n) => n + 1);
    setStep('irs');
  };
  if (step === 'irs') return <IrsSignIn key={visit} onContinue={() => setStep('opening')} onClose={leave} />;
  if (step === 'home') return <IrsHome onSignOut={cancel} onOpenLogin={() => router.replace('/activity')} />;
  return (
    <View style={{ flex: 1 }}>
      <Confirm
        ready={step === 'confirm'}
        onCancel={cancel}
        onConfirmed={() => {
          signInIrs();
          setStep('home');
        }}
      />
      <Switcher label="IRS" onPress={cancel} />
      {step === 'face' ? <FaceId onPassed={() => setStep('confirm')} /> : null}
      {step === 'opening' ? <Splash onDone={() => setStep('face')} /> : null}
    </View>
  );
}

/** The small way back that a phone shows at the top when one app has opened another. */
function Switcher({ label, onPress, dark }: { label: string; onPress: () => void; dark?: boolean }) {
  const insets = useSafeAreaInsets();
  const color = dark ? INK : '#FFFFFF';
  return (
    <View style={{ position: 'absolute', left: 6, top: Math.max(insets.top, 10) - 9, zIndex: 70 }}>
      <Tap accessibilityRole="button" accessibilityLabel={`Back to ${label}`} sound="back" onPress={onPress} style={{ height: 44, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 2 }}>
        <Icon name="back" size={13} sw={2.6} color={color} />
        <Txt style={type(13, 18, 600, color)}>{label}</Txt>
      </Tap>
    </View>
  );
}

function ConceptStrip() {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ alignItems: 'center', paddingTop: Math.max(insets.top, 10), paddingBottom: 8, backgroundColor: '#F0F0F0' }}>
      <View style={{ height: 26, paddingHorizontal: 13, borderRadius: 13, backgroundColor: '#253147', justifyContent: 'center' }}>
        <Txt style={type(11.5, 16, 600, '#FFFFFF')}>Concept, sample data</Txt>
      </View>
    </View>
  );
}

/** One of the IRS app's pages. It arrives the way an app does when the phone brings it forward. */
function IrsPage({ header, children }: { header: ReactNode; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(withSpring(1, SPRING.rise));
  }, [t]);
  const arrive = useAnimatedStyle(() => ({ opacity: Math.min(1, t.value * 1.8), transform: [{ scale: 0.94 + 0.06 * t.value }] }));
  return (
    <View style={{ flex: 1, backgroundColor: '#16273D' }}>
      <ConceptStrip />
      <Animated.View style={[{ flex: 1, backgroundColor: '#FFFFFF', overflow: 'hidden' }, arrive]}>
        {header}
        <ScrollView contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom }} showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
      </Animated.View>
    </View>
  );
}

function IrsHeader({ right }: { right: ReactNode }) {
  return (
    <View style={{ height: 56, paddingLeft: 20, paddingRight: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: IRS_BLUE }}>
      <View accessible accessibilityRole="image" accessibilityLabel="IRS">
        <Mark name="irs" width={80} height={28} />
      </View>
      {right}
    </View>
  );
}

function Footer() {
  return (
    <View style={{ marginTop: 'auto', paddingHorizontal: 24, paddingVertical: 18, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#F1F1F1', borderTopWidth: 1, borderColor: '#D6D7D9' }}>
      <Icon name="lock" size={17} color={GRAY} />
      <Txt style={type(14, 19, 400, GRAY)}>Internal Revenue Service</Txt>
    </View>
  );
}

function IrsSignIn({ onContinue, onClose }: { onContinue: () => void; onClose: () => void }) {
  const short = useShort();
  return (
    <IrsPage
      header={
        <IrsHeader
          right={
            <Tap accessibilityRole="button" accessibilityLabel="Close the IRS app" sound="back" onPress={onClose} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="close" size={24} color="#FFFFFF" />
            </Tap>
          }
        />
      }>
      <View style={{ paddingHorizontal: 22, paddingTop: short ? 22 : 30, paddingBottom: 26, gap: 14 }}>
        <Txt accessibilityRole="header" style={[type(short ? 26 : 30, short ? 32 : 37, 700, INK), { letterSpacing: -0.6 }]}>Sign in to your account</Txt>
        <Txt style={type(17, 25, 400, INK)}>View your balance, check your refund status and get your tax records.</Txt>
        <Tap
          accessibilityRole="button"
          accessibilityLabel="Continue with Login.gov"
          sound="send"
          hap="medium"
          scale={0.985}
          onPress={onContinue}
          style={{ marginTop: 8, minHeight: 54, borderRadius: 5, backgroundColor: '#1A4480', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 }}>
          <Txt style={type(17, 22, 700, '#FFFFFF')}>Continue with</Txt>
          <Mark name="loginWhite" width={118} height={16} />
        </Tap>
        <Txt style={type(14.5, 21, 400, GRAY)}>Opens the Login.gov app on this phone. No password to type and no code to wait for.</Txt>
      </View>
      <Footer />
    </IrsPage>
  );
}

function IrsHome({ onSignOut, onOpenLogin }: { onSignOut: () => void; onOpenLogin: () => void }) {
  const person = usePersona();
  const short = useShort();
  return (
    <View style={{ flex: 1 }}>
      <IrsPage
        header={
          <IrsHeader
            right={
              <Tap accessibilityRole="button" accessibilityLabel="Sign out" sound="back" onPress={onSignOut} style={{ height: 44, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                <Icon name="lock" size={16} color="#FFFFFF" />
                <Txt style={type(15.5, 20, 500, '#FFFFFF')}>Sign out</Txt>
              </Tap>
            }
          />
        }>
        <View style={{ paddingHorizontal: 22, paddingTop: short ? 20 : 28, paddingBottom: 26, gap: 14 }}>
          <View style={{ gap: 3 }}>
            <Txt accessibilityRole="header" accessibilityLiveRegion="polite" style={[type(short ? 25 : 28, short ? 31 : 35, 700, INK), { letterSpacing: -0.5 }]}>{`Welcome, ${person.name}`}</Txt>
            <Txt style={type(16, 22, 400, GRAY)}>Individual Online Account</Txt>
          </View>
          <View style={{ borderWidth: 1, borderColor: '#D6D7D9', borderRadius: 6, padding: 16, flexDirection: 'row', gap: 13, alignItems: 'flex-start' }}>
            <Mark name="login" width={36} />
            <View style={{ flex: 1, gap: 3 }}>
              <Txt style={type(16, 21, 700, INK)}>Signed in with Login.gov</Txt>
              <Txt style={type(14.5, 20, 400, GRAY)}>The IRS app received your verified name and an identifier for this account. Nothing else left the Login.gov app.</Txt>
            </View>
          </View>
          <Tap
            accessibilityRole="button"
            accessibilityLabel="See this sign-in in Login.gov"
            scale={0.985}
            onPress={onOpenLogin}
            style={{ minHeight: 50, borderRadius: 5, borderWidth: 2, borderColor: IRS_BLUE, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 }}>
            <Txt style={type(16.5, 22, 700, IRS_BLUE)}>See this sign-in in Login.gov</Txt>
          </Tap>
        </View>
        <Footer />
      </IrsPage>
      <Switcher label="Login.gov" dark onPress={onOpenLogin} />
    </View>
  );
}

const FACE = '<svg viewBox="0 0 64 64" fill="none" stroke="#FFFFFF" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 20v-6a8 8 0 0 1 8-8h6M44 6h6a8 8 0 0 1 8 8v6M58 44v6a8 8 0 0 1-8 8h-6M20 58h-6a8 8 0 0 1-8-8v-6"/><path d="M22 24v5M42 24v5M32 24v11c0 1.6-1 2.6-3 2.6M23 43c2.4 2.4 5.4 3.6 9 3.6s6.6-1.2 9-3.6"/></svg>';

/** The phone's own face check, drawn the way the system shows it. Nothing is read: it passes by itself after a moment. */
function FaceId({ onPassed }: { onPassed: () => void }) {
  const [passed, setPassed] = useState(false);
  useEffect(
    () =>
      timeline([
        [1100, () => {
          setPassed(true);
          feel('success', 'success');
        }],
        [1750, onPassed],
      ]),
    // onPassed is left out on purpose: it changes every render and must not restart the check.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  return (
    <View accessibilityViewIsModal style={[StyleSheet.absoluteFill, { zIndex: 65, backgroundColor: 'rgba(4,8,20,0.5)', alignItems: 'center', justifyContent: 'center' }]}>
      <View accessible accessibilityLiveRegion="polite" accessibilityLabel={passed ? 'Face ID passed' : 'Face ID'} style={{ width: 156, height: 156, borderRadius: 28, backgroundColor: 'rgba(36,38,46,0.94)', alignItems: 'center', justifyContent: 'center', gap: 14 }}>
        <View style={{ width: 64, height: 64, alignItems: 'center', justifyContent: 'center' }}>
          {passed ? (
            <Pop show>
              <Icon name="check" size={58} sw={2.6} color="#FFFFFF" />
            </Pop>
          ) : (
            <SvgXml xml={FACE} width={64} height={64} />
          )}
        </View>
        <Txt style={type(17, 22, 500, '#FFFFFF')}>Face ID</Txt>
      </View>
    </View>
  );
}

function Confirm({ ready, onCancel, onConfirmed }: { ready: boolean; onCancel: () => void; onConfirmed: () => void }) {
  const person = usePersona();
  const { verified } = useWallet();
  const [sending, setSending] = useState(false);
  useEffect(() => {
    if (sending) return timeline([[800, onConfirmed]]);
    // onConfirmed is left out on purpose: it changes every render and must not restart the hand-off.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sending]);
  if (!verified) {
    return (
      <Screen
        title="Sign-in request"
        lead="The IRS app needs a verified person."
        actions={
          <>
            <Button primary label="Verify without an SSN" disabled={!ready} onPress={() => router.replace('/itin')} />
            <Button label="Cancel" disabled={!ready} onPress={onCancel} sound="back" />
          </>
        }>
        <Intro>The IRS app wants to sign you in. You are signed in here, not verified yet.</Intro>
        <Heading>It asks for</Heading>
        <Sheet>
          <Row first minHeight={62} left={<IconTile name="id" />} title="Verified name" sub="You are signed in, not verified" right={<Status color={C.blue}>Missing</Status>} />
        </Sheet>
        <Note>Verify once with your passport, then come back and sign in.</Note>
      </Screen>
    );
  }
  return (
    <Screen
      title="Sign-in request"
      lead={sending ? 'Taking you back to the IRS app.' : 'Checked with Face ID on this phone.'}
      actions={
        <>
          <Button primary label={sending ? 'Returning to IRS' : 'Confirm and return to IRS'} busy={sending} disabled={!ready} onPress={() => setSending(true)} sound="send" />
          <Button label="Cancel" disabled={!ready || sending} onPress={onCancel} sound="back" />
        </>
      }>
      <Intro>The IRS app wants to sign you in. Nothing is typed.</Intro>
      <Heading>The IRS app will receive</Heading>
      <Sheet>
        <Row first minHeight={62} left={<IconTile name="id" />} title="Verified name" sub={`${person.name} · from your wallet`} />
        <Row minHeight={62} left={<IconTile name="lock" />} title="Account identifier" sub="A number only the IRS app can use" />
      </Sheet>
      <Note>Your cards, address and photo stay here. Login.gov answers only the IRS app on this phone.</Note>
    </Screen>
  );
}
