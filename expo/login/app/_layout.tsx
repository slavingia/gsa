import { Stack, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { AppFrame } from '../../src/apps/frame';
import { onAppLink } from '../../src/apps/phone';
import { FaceId } from '../../src/components/faceid';
import { Splash } from '../../src/components/splash';
import { Start } from '../../src/components/start';
import { changeHandoff, opensOnLink, replayOpening, useFeature, useWallet } from '../../src/store';
import { useClearShowing } from '../../src/screens/clear';
import { C } from '../../src/theme';
import { openLink } from '../links';

export { AppError as ErrorBoundary } from '../../src/apps/frame';

export default function Layout() {
  return (
    <AppFrame name="Login" about="Login checks your ID once, then signs you in with a look at your phone. The round button with initials changes who you are.">
      <Routes />
      <Opening />
    </AppFrame>
  );
}

/** What is over the app’s own screens: its splash, or a sign-in that another app asked for. */
function Opening() {
  const { handoff } = useWallet();
  const [opened, setOpened] = useState(opensOnLink);
  useEffect(() => onAppLink(openLink), []);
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
  // A request from another app opens on its page at once, with no splash, and counts as the app opening.
  if (handoff && !opened) setOpened(true);
  if (handoff) {
    return (
      <View accessibilityViewIsModal style={[StyleSheet.absoluteFill, { zIndex: 60 }]}>
        <Start handoff={handoff} />
        {handoff.step === 'face' ? <FaceId handoff={handoff} /> : null}
      </View>
    );
  }
  if (opened) return null;
  return (
    <Splash
      onChoose={() => {
        setOpened(true);
        router.push('/personas');
      }}
      onDone={() => {
        setOpened(true);
        replayOpening();
      }}
    />
  );
}

function Routes() {
  const { proof, personaId } = useWallet();
  const still = useReducedMotion();
  const sheet = still ? 'none' : 'slide_from_bottom';
  const result = still ? 'none' : 'fade';
  const federal = useFeature('federalCards');
  const approving = useFeature('appApproval');
  const elsewhere = useFeature('computerSignIn');
  useClearShowing();
  return (
    <Stack screenOptions={{ headerShown: false, animation: still ? 'none' : 'default', contentStyle: { backgroundColor: C.denim } }}>
      <Stack.Screen name="(tabs)" options={{ title: 'Login' }} />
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
        <Stack.Screen name="person" options={{ title: 'Verified person' }} />
        <Stack.Screen name="veteran" options={{ title: 'Veteran status' }} />
        <Stack.Screen name="employee" options={{ title: 'Federal employee' }} />
        <Stack.Screen name="cac" options={{ title: 'Common Access Card' }} />
        <Stack.Screen name="passport" options={{ title: 'U.S. Passport' }} />
        <Stack.Screen name="license" options={{ title: 'Driver’s license' }} />
        <Stack.Screen name="taxid" options={{ title: 'Taxpayer ID' }} />
        <Stack.Screen name="itin-done" options={{ title: 'You are verified', animation: result }} />
        <Stack.Screen name="present" options={{ title: 'Show this code' }} />
        <Stack.Screen name="arrival" options={{ title: 'Coming home' }} />
        <Stack.Screen name="checkpoint" options={{ title: 'TSA checkpoint' }} />
        <Stack.Screen name="check" options={{ title: 'What they see' }} />
        <Stack.Screen name="phone-wallet" options={{ title: 'Your phone’s wallet' }} />
        <Stack.Screen name="ktn" options={{ title: 'Airline request', animation: sheet }} />
        <Stack.Screen name="rental" options={{ title: 'Rental request', animation: sheet }} />
        <Stack.Screen name="trip" options={{ title: 'Check-in request', animation: sheet }} />
        <Stack.Screen name="address" options={{ title: 'New address', animation: sheet }} />
        <Stack.Screen name="arrange" options={{ title: 'Arrange cards' }} />
        <Stack.Protected guard={personaId === 'jordan'}>
          <Stack.Screen name="vouch-done" options={{ title: 'You are verified', animation: result }} />
        </Stack.Protected>
        <Stack.Protected guard={!!(proof && federal)}>
          <Stack.Screen name="federal-read" options={{ title: 'Add a federal ID card', animation: sheet }} />
          <Stack.Screen name="federal-pin" options={{ title: 'Enter the card’s PIN' }} />
        </Stack.Protected>
        <Stack.Protected guard={approving}>
          <Stack.Screen name="idp-approve" options={{ title: 'Sign-in request', animation: sheet }} />
        </Stack.Protected>
        <Stack.Protected guard={elsewhere}>
          <Stack.Screen name="approve" options={{ title: 'Sign-in on a computer', animation: sheet }} />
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
