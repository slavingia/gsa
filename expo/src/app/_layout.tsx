import '../crypto-polyfill';
import { PublicSans_400Regular } from '@expo-google-fonts/public-sans/400Regular';
import { PublicSans_500Medium } from '@expo-google-fonts/public-sans/500Medium';
import { PublicSans_600SemiBold } from '@expo-google-fonts/public-sans/600SemiBold';
import { PublicSans_700Bold } from '@expo-google-fonts/public-sans/700Bold';
import { PublicSans_800ExtraBold } from '@expo-google-fonts/public-sans/800ExtraBold';
import { useFonts } from 'expo-font';
import { router, SplashScreen, Stack, usePathname, type ErrorBoundaryProps, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState, Linking, Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useReducedMotion } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { agencyFonts } from '../agency-fonts';
import { FaceId } from '../components/faceid';
import { Tap } from '../components/motion';
import { RefundTransfer } from '../components/refund-transfer';
import { Splash } from '../components/splash';
import { Start } from '../components/start';
import { RecordTransfer } from '../records/transfer';
import { loadSounds } from '../feel';
import { Arrivals } from '../notify/inbox';
import { FrameContext } from '../frame';
import { advanceHandoff, changeHandoff, clearAnswered, clearShowing, namedStart, replayOpening, resumingErrand, resumingIncome, useFeature, useWallet } from '../store';
import { C } from '../theme';

// Keep the splash up until the typeface is ready, so the first frame is the real one.
SplashScreen.preventAutoHideAsync().catch(() => {});

export default function Layout() {
  const [ready, error] = useFonts({ ...agencyFonts, PublicSans_400Regular, PublicSans_500Medium, PublicSans_600SemiBold, PublicSans_700Bold, PublicSans_800ExtraBold });
  useEffect(() => {
    loadSounds();
  }, []);
  useEffect(() => {
    if (ready || error) SplashScreen.hide();
  }, [ready, error]);

  useEffect(() => {
    const start = process.env.EXPO_PUBLIC_START_AT;
    if (!ready || !start) return;
    const timer = setTimeout(() => router.push(start as Href), 600);
    return () => clearTimeout(timer);
  }, [ready]);

  if (!ready && !error) {
    return (
      <View style={{ flex: 1, backgroundColor: C.navy }} />
    );
  }
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style="light" />
        <WalletFrame />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function WalletFrame() {
  const window = useWindowDimensions();
  // On a wide browser window the app sits in a phone-sized frame. Everywhere else it fills the screen.
  const framed = Platform.OS === 'web' && window.width >= 560;
  const height = framed ? Math.min(window.height - 48, 880) : window.height;
  const width = framed ? 410 : window.width;
  return (
    <View role="main" style={{ flex: 1, backgroundColor: C.stage, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 64 }}>
      {framed && window.width >= 980 ? <About /> : null}
      <View
        style={
          framed
            ? { width, height, borderRadius: 44, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(190,212,255,0.22)', boxShadow: '0 30px 80px rgba(0,0,0,0.6)' }
            : { flex: 1, alignSelf: 'stretch' }
        }>
        <FrameContext.Provider value={{ width, height, framed }}>
          <Routes />
          <Arrivals />
          <Opening />
          <RefundTransfer />
          <RecordTransfer />
        </FrameContext.Provider>
      </View>
    </View>
  );
}

function Opening() {
  const { handoff } = useWallet();
  const [opened, setOpened] = useState(resumingIncome || resumingErrand);
  useEffect(() => {
    if (!handoff?.request || ['sending', 'expired', 'failed'].includes(handoff.step)) return;
    const timer = setTimeout(() => changeHandoff(handoff, 'expired'), (handoff.request.iat + 300) * 1000 - Date.now());
    return () => clearTimeout(timer);
  }, [handoff]);
  useEffect(() => {
    if (handoff?.step !== 'review') return;
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'background') changeHandoff(handoff, 'retry');
    });
    return () => listener.remove();
  }, [handoff]);
  // The splash shows as the app opens and as a hand-off arrives. In the app, the Login.gov page it is about to
  // leave is already drawn under it, so the splash fades to that page and never to the wallet behind.
  // A sign-in request from the IRS app opens on its page at once, with no splash, and counts as the app opening.
  const asked = !!handoff?.request;
  if (asked && !opened) setOpened(true);
  const splashing = (!opened && !asked) || handoff?.step === 'opening';
  const face = handoff?.step === 'face';
  const web = Platform.OS === 'web';
  const page = !!handoff && (web ? !splashing && !face : true);
  return (
    <>
      {page ? (
        <View accessibilityViewIsModal style={[StyleSheet.absoluteFill, { zIndex: 60 }]}>
          <Start handoff={handoff} />
          {face && <FaceId handoff={handoff} />}
        </View>
      ) : null}
      {handoff && face && web ? <FaceId handoff={handoff} /> : null}
      {splashing ? (
        <Splash
          wait={!opened && !handoff && !namedStart}
          onChoose={() => {
            setOpened(true);
            if (handoff) changeHandoff(handoff, null);
            router.push('/personas');
          }}
          onDone={() => {
            setOpened(true);
            if (handoff) advanceHandoff(handoff);
            else replayOpening();
          }}
        />
      ) : null}
    </>
  );
}

function Routes() {
  const pathname = usePathname();
  const { proof, personaId } = useWallet();
  const still = useReducedMotion();
  const sheet = still ? 'none' : 'slide_from_bottom';
  const result = still ? 'none' : 'fade';
  useEffect(() => {
    if (pathname !== '/present' && pathname !== '/check') clearShowing();
    if (pathname !== '/sealed-ask' && pathname !== '/sealed-code' && pathname !== '/sealed-check') clearAnswered();
  }, [pathname]);
  const asking = useFeature('verifySomeone');
  const proofs = useFeature('yourProofs');
  const sealing = useFeature('sealedFacts');
  const returnAlert = useFeature('returnAlert');
  const federal = useFeature('federalCards');
  const lifeEvents = useFeature('lifeEvents');
  const approving = useFeature('appApproval');
  return (
    <Stack screenOptions={{ headerShown: false, animation: still ? 'none' : 'default', contentStyle: { backgroundColor: C.denim } }}>
      <Stack.Screen name="(tabs)" options={{ title: 'Wallet' }} />
      <Stack.Screen name="personas" options={{ title: 'Choose a person', animation: sheet }} />
      <Stack.Protected guard={!proof}>
        <Stack.Screen name="alternative" options={{ title: 'Verify your identity' }} />
        <Stack.Protected guard={personaId === 'jordan'}>
          <Stack.Screen name="verify" options={{ title: 'Wallet', animation: 'none' }} />
          <Stack.Screen name="fields" options={{ title: 'Data fields' }} />
          <Stack.Screen name="vouch-check" options={{ title: 'Login.gov identity check' }} />
        </Stack.Protected>
        <Stack.Screen name="ways" options={{ title: 'Other ways to verify' }} />
        <Stack.Screen name="itin" options={{ title: 'Verify without an SSN', animation: sheet }} />
        <Stack.Screen name="itin-chip" options={{ title: 'Read your passport' }} />
        <Stack.Screen name="itin-check" options={{ title: 'IRS record check' }} />
        <Stack.Screen name="coverage" options={{ title: 'Mobile IDs by state' }} />
      </Stack.Protected>
      <Stack.Protected guard={!!proof}>
        <Stack.Screen name="record-list" options={{ title: 'Agencies' }} />
        <Stack.Screen name="record" options={{ title: 'Agency record' }} />
        <Stack.Screen name="compare" options={{ title: 'Compare records' }} />
        <Stack.Screen name="record-request" options={{ title: 'Record request', animation: sheet }} />
        <Stack.Screen name="income-request" options={{ title: 'Proof of income', animation: sheet }} />
        <Stack.Screen name="income" options={{ title: 'Income proof' }} />
        <Stack.Screen name="person" options={{ title: 'Verified person' }} />
        <Stack.Screen name="family" options={{ title: 'Family' }} />
        <Stack.Screen name="family-record" options={{ title: 'Child’s card' }} />
        <Stack.Screen name="refund" options={{ title: 'Tax refund' }} />
        <Stack.Screen name="veteran" options={{ title: 'Veteran status' }} />
        <Stack.Screen name="employee" options={{ title: 'Federal employee' }} />
        <Stack.Screen name="cac" options={{ title: 'Common Access Card' }} />
        <Stack.Screen name="passport" options={{ title: 'U.S. Passport' }} />
        <Stack.Screen name="license" options={{ title: 'Driver’s license' }} />
        <Stack.Screen name="parks" options={{ title: 'National parks pass' }} />
        <Stack.Screen name="taxid" options={{ title: 'Taxpayer ID' }} />
        <Stack.Screen name="itin-done" options={{ title: 'You are verified', animation: result }} />
        <Stack.Screen name="present" options={{ title: 'Show this code' }} />
        <Stack.Screen name="arrival" options={{ title: 'Coming home' }} />
        <Stack.Screen name="checkpoint" options={{ title: 'TSA checkpoint' }} />
        <Stack.Screen name="check" options={{ title: 'What they see' }} />
        <Stack.Screen name="phone-wallet" options={{ title: 'Your phone’s wallet' }} />
        <Stack.Screen name="delegates" options={{ title: 'Delegates' }} />
        <Stack.Screen name="claim" options={{ title: 'Claim a Trump Account', animation: sheet }} />
        <Stack.Screen name="ktn" options={{ title: 'Airline request', animation: sheet }} />
        <Stack.Screen name="tax" options={{ title: 'Share request', animation: sheet }} />
        <Stack.Screen name="rental" options={{ title: 'Rental request', animation: sheet }} />
        <Stack.Screen name="trip" options={{ title: 'Check-in request', animation: sheet }} />
        <Stack.Screen name="add" options={{ title: 'Add to your wallet', animation: sheet }} />
        <Stack.Screen name="sweep" options={{ title: 'Check for cards' }} />
        <Stack.Screen name="child" options={{ title: 'About your child' }} />
        <Stack.Screen name="child-check" options={{ title: 'Records check' }} />
        <Stack.Screen name="child-done" options={{ title: 'Added to Family', animation: result }} />
        <Stack.Screen name="address" options={{ title: 'New address', animation: sheet }} />
        <Stack.Screen name="delegate-new" options={{ title: 'Let someone act', animation: sheet }} />
        <Stack.Screen name="delegate-done" options={{ title: 'Delegate accepted', animation: result }} />
        <Stack.Screen name="arrange" options={{ title: 'Arrange cards' }} />
        <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
        <Stack.Screen name="notification" options={{ title: 'Notification' }} />
        <Stack.Screen name="notification-settings" options={{ title: 'Notification settings' }} />
        <Stack.Screen name="notification-report" options={{ title: 'Report a notification', animation: sheet }} />
        <Stack.Protected guard={personaId === 'jordan'}>
          <Stack.Screen name="vouch-done" options={{ title: 'You are verified', animation: result }} />
          <Stack.Screen name="marriage" options={{ title: 'Marriage' }} />
          <Stack.Screen name="tow" options={{ title: 'Release request', animation: sheet }} />
          <Stack.Screen name="renewal" options={{ title: 'Medicaid review', animation: sheet }} />
          <Stack.Screen name="renewal-change" options={{ title: 'What changed?', animation: sheet }} />
          <Stack.Screen name="renewal-check" options={{ title: 'Checking records' }} />
          <Stack.Screen name="renewal-ways" options={{ title: 'Other ways to complete your review', animation: sheet }} />
          <Stack.Screen name="renewal-declined" options={{ title: 'Nothing was shared', animation: result }} />
          <Stack.Screen name="medicaid" options={{ title: 'Utah Medicaid' }} />
          <Stack.Screen name="snap" options={{ title: 'SNAP review', animation: sheet }} />
        </Stack.Protected>
      <Stack.Protected guard={!!(proof && asking)}>
        <Stack.Screen name="verify-someone" options={{ title: 'Verify someone', animation: sheet }} />
      </Stack.Protected>
      <Stack.Protected guard={!!(proof && (asking || proofs))}>
        <Stack.Screen name="answer" options={{ title: 'Review questions', animation: sheet }} />
      </Stack.Protected>
      <Stack.Protected guard={!!(proof && proofs)}>
        <Stack.Screen name="proofs" options={{ title: 'Your proofs' }} />
        <Stack.Screen name="proof-source" options={{ title: 'Add a proof', animation: sheet }} />
        <Stack.Screen name="program" options={{ title: 'Program' }} />
        <Stack.Screen name="desk" options={{ title: 'Check a proof', animation: 'none' }} />
        <Stack.Screen name="need" options={{ title: 'What you need', animation: 'none' }} />
        <Stack.Screen name="checklist" options={{ title: 'Checklist' }} />
        <Stack.Screen name="agency" options={{ title: 'Agency app', animation: sheet }} />
      </Stack.Protected>
      <Stack.Protected guard={!!(proof && sealing)}>
        <Stack.Screen name="seal" options={{ title: 'Add to Login.gov', animation: sheet }} />
        <Stack.Screen name="sealed-fact" options={{ title: 'Sealed proof' }} />
        <Stack.Screen name="sealed-ask" options={{ title: 'Answer a question', animation: sheet }} />
        <Stack.Screen name="sealed-code" options={{ title: 'Show this code' }} />
        <Stack.Screen name="sealed-check" options={{ title: 'What they see' }} />
        <Stack.Screen name="verifier" options={{ title: 'Check an answer', animation: sheet }} />
      </Stack.Protected>
      <Stack.Protected guard={!!(proof && returnAlert)}>
        <Stack.Screen name="return-filed" options={{ title: 'Tax return', animation: sheet }} />
        <Stack.Screen name="return-stop" options={{ title: 'Stop this return?', animation: sheet }} />
      </Stack.Protected>
      <Stack.Protected guard={!!(proof && federal)}>
        <Stack.Screen name="federal-read" options={{ title: 'Add a federal ID card', animation: sheet }} />
        <Stack.Screen name="federal-pin" options={{ title: 'Enter the card’s PIN' }} />
      </Stack.Protected>
      <Stack.Protected guard={!!(proof && lifeEvents)}>
        <Stack.Screen name="benefits" options={{ title: 'Find benefits' }} />
        <Stack.Screen name="benefit-questions" options={{ title: 'Benefit questions' }} />
        <Stack.Screen name="benefit-results" options={{ title: 'Benefits' }} />
        <Stack.Screen name="benefit" options={{ title: 'Benefit' }} />
      </Stack.Protected>
      <Stack.Protected guard={approving}>
        <Stack.Screen name="idp-approve" options={{ title: 'Sign-in request', animation: sheet }} />
      </Stack.Protected>
      </Stack.Protected>
      <Stack.Screen name="chip" options={{ title: 'Read a passport chip' }} />
      <Stack.Screen name="mobile-id" options={{ title: 'Ask for a mobile ID' }} />
      <Stack.Screen name="nearby" options={{ title: 'Read an ID nearby' }} />
      <Stack.Screen name="piv" options={{ title: 'Read a federal ID card' }} />
      <Stack.Screen name="license-scan" options={{ title: 'Read a license barcode' }} />
      <Stack.Screen name="idp" options={{ title: 'Login.gov account', animation: sheet }} />
      <Stack.Screen name="idp-account" options={{ title: 'Your account' }} />
      <Stack.Screen name="account" options={{ title: 'Account', animation: sheet }} />
      <Stack.Screen name="+not-found" options={{ title: 'Not found' }} />
    </Stack>
  );
}

/** Beside the phone on a wide browser window: what this is, who made it, and a way back to the write-up. */
function About() {
  return (
    <View style={{ width: 300, gap: 14 }}>
      <Text accessibilityRole="header" aria-level={1} style={{ fontFamily: 'PublicSans_800ExtraBold', fontSize: 34, lineHeight: 38, letterSpacing: -0.8, color: '#FFFFFF' }}>
        The Login app
      </Text>
      <Text style={{ fontFamily: 'PublicSans_400Regular', fontSize: 16, lineHeight: 24, color: C.soft }}>
        A design concept by Sahil Lavingia that you can click through. It is not an official Login.gov or GSA product, and everything shown is sample data.
      </Text>
      <Text style={{ fontFamily: 'PublicSans_400Regular', fontSize: 14.5, lineHeight: 21, color: '#93A3C4' }}>Sign in at the IRS, then open the Login app. Use the round button in Login.gov to switch people, adjust sound or start over.</Text>
      <Tap
        accessibilityRole="link"
        accessibilityLabel="Read about the concept"
        highlight="rgba(190,212,255,0.12)"
        onPress={() => Linking.openURL('https://slavingia.github.io/gsa/')}
        style={{ alignSelf: 'flex-start', height: 44, paddingHorizontal: 20, borderRadius: 22, justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(190,212,255,0.35)', backgroundColor: 'rgba(190,212,255,0.08)', overflow: 'hidden', marginTop: 4 }}>
        <Text style={{ fontFamily: 'PublicSans_600SemiBold', fontSize: 15, color: '#FFFFFF' }}>Read about the concept</Text>
      </Tap>
    </View>
  );
}

/** Shown instead of a blank screen if a screen fails to draw. Uses plain system text, in case the failure involves the typeface. */
export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
  return (
    <View style={{ flex: 1, backgroundColor: C.navy, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 16 }}>
      <Text accessibilityRole="header" style={{ color: '#FFFFFF', fontSize: 22, fontWeight: '700', textAlign: 'center' }}>
        Something went wrong
      </Text>
      <Text style={{ color: C.soft, fontSize: 16, lineHeight: 22, textAlign: 'center' }}>We couldn’t open this screen. Please try again.</Text>
      <Tap accessibilityRole="button" accessibilityLabel="Try again" onPress={retry} style={{ height: 50, paddingHorizontal: 28, borderRadius: 25, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: '#FFFFFF', fontSize: 17, fontWeight: '600' }}>Try again</Text>
      </Tap>
    </View>
  );
}
