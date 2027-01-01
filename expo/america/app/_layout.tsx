import { router, Stack, usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { AppFrame } from '../../src/apps/frame';
import { onAppLink } from '../../src/apps/phone';
import { FaceId } from '../../src/components/faceid';
import { Splash } from '../../src/components/splash';
import { useGreeting } from '../../src/screens/greeting';
import { Start } from '../../src/components/start';
import { PERSONAS } from '../../src/data';
import { on } from '../../src/flags';
import { Arrivals } from '../../src/notify/inbox';
import { RecordTransfer } from '../../src/records/transfer';
import { useClearShowing } from '../../src/screens/clear';
import { cameBack, changeHandoff, opensOnLink, replayOpening, resumingErrand, resumingIncome, useFeature, useWallet } from '../../src/store';
import { look } from '../../src/look';
import { openLink, resume } from '../links';

export { AppError as ErrorBoundary } from '../../src/apps/frame';

export default function Layout() {
  return (
    <AppFrame name="America" about="America checks your ID once, signs you in to government apps with Face ID, and keeps your messages, benefits, forms and records. The person button on Home changes who you are.">
      <Routes />
      <Arrivals />
      <Opening />
      <RecordTransfer />
    </AppFrame>
  );
}

/** Away from the app for this long, a person is welcomed back to it. */
const AWAY = 8000;
let left = 0;

/** The app went behind another, or came to the front again. */
function fronted(front: boolean) {
  if (!front) left = Date.now();
  else if (left && Date.now() - left >= AWAY) cameBack();
}

/** What is over the app’s own screens: its splash, or a sign-in that another app asked for. */
function Opening() {
  const { handoff, proof, surface, sender } = useWallet();
  const { lead, name } = useGreeting();
  const path = usePathname();
  const [opened, setOpened] = useState(resumingIncome || resumingErrand || opensOnLink);
  const [met, setMet] = useState(!!proof);
  useEffect(() => onAppLink(openLink, fronted), []);
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => fronted(state === 'active'));
    return () => listener.remove();
  }, []);
  // A link that arrived before anyone was verified opens once they are.
  useEffect(() => {
    if (proof) resume();
  }, [proof]);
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
  // Someone who has just been verified is greeted when they reach Home: the opening plays once more, and this time
  // its words become their name. Someone who opened the app already verified was greeted by the opening they saw.
  if (!met && proof && surface === 'wallet' && path === '/') {
    setMet(true);
    if (opened) setOpened(false);
  }
  if (opened) return null;
  return (
    <Splash
      settles={!!proof && surface === 'wallet' && path === '/'}
      welcomes={!proof && surface === 'start' && sender !== 'accounts' && path === '/'}
      greeting={[lead, name]}
      onChoose={() => {
        setOpened(true);
        router.push('/personas');
      }}
      onSettled={replayOpening}
      onDone={() => setOpened(true)}
    />
  );
}

function Routes() {
  const { proof, personaId, posted } = useWallet();
  const still = useReducedMotion();
  const sheet = still ? 'none' : 'slide_from_bottom';
  const result = still ? 'none' : 'fade';
  const asking = useFeature('verifySomeone');
  const proofs = useFeature('yourProofs');
  const sealing = useFeature('sealedFacts');
  const returnAlert = useFeature('returnAlert');
  const federal = useFeature('federalCards');
  const elsewhere = useFeature('computerSignIn');
  const applying = useFeature('medicaidPassport');
  const claiming = useFeature('accountClaim');
  const between = useFeature('betweenJobs');
  const typed = useFeature('typedForms');
  useClearShowing();
  return (
    <Stack screenOptions={{ headerShown: false, animation: still ? 'none' : 'default', contentStyle: { backgroundColor: look().page } }}>
      <Stack.Screen name="(tabs)" options={{ title: 'America' }} />
      <Stack.Screen name="personas" options={{ title: 'Choose a person', animation: sheet }} />
      <Stack.Protected guard={!proof}>
        <Stack.Screen name="scan" options={{ title: 'Scan your passport', animation: sheet }} />
        <Stack.Screen name="alternative" options={{ title: 'Verify your identity' }} />
        <Stack.Protected guard={!!PERSONAS[personaId].walletId}>
          <Stack.Screen name="verify" options={{ title: 'Wallet', animation: 'none' }} />
        </Stack.Protected>
        <Stack.Protected guard={PERSONAS[personaId].walletId === 'state' || PERSONAS[personaId].walletId === 'license'}>
          <Stack.Screen name="fields" options={{ title: 'Data fields' }} />
        </Stack.Protected>
        <Stack.Protected guard={personaId === 'jordan'}>
          <Stack.Screen name="vouch-check" options={{ title: 'Treasury’s identity check' }} />
        </Stack.Protected>
        <Stack.Screen name="ways" options={{ title: 'Other ways to verify' }} />
        <Stack.Screen name="itin" options={{ title: 'Verify without an SSN', animation: sheet }} />
        <Stack.Screen name="itin-chip" options={{ title: 'Read your passport' }} />
        <Stack.Screen name="itin-check" options={{ title: 'IRS record check' }} />
        <Stack.Screen name="coverage" options={{ title: 'Mobile IDs by state' }} />
        <Stack.Protected guard={applying}>
          <Stack.Screen name="in-person" options={{ title: 'Check in person', animation: sheet }} />
        </Stack.Protected>
      </Stack.Protected>
      <Stack.Protected guard={!!proof}>
        <Stack.Screen name="ask" options={{ title: 'Ask America', animation: still ? 'none' : 'fade' }} />
        <Stack.Screen name="forms" options={{ title: 'Forms and requests' }} />
        <Stack.Screen name="records" options={{ title: 'Records' }} />
        <Stack.Screen name="show" options={{ title: 'Show an ID' }} />
        <Stack.Screen name="person" options={{ title: 'Verified person' }} />
        <Stack.Screen name="veteran" options={{ title: 'Veteran status' }} />
        <Stack.Screen name="employee" options={{ title: 'Federal employee' }} />
        <Stack.Screen name="cac" options={{ title: 'Common Access Card' }} />
        <Stack.Screen name="passport" options={{ title: 'U.S. Passport' }} />
        <Stack.Screen name="license" options={{ title: 'Driver’s license' }} />
        <Stack.Screen name="taxid" options={{ title: 'Taxpayer ID' }} />
        <Stack.Screen name="itin-done" options={{ title: 'You are verified', animation: result }} />
        <Stack.Screen name="arrival" options={{ title: 'Coming home' }} />
        <Stack.Screen name="checkpoint" options={{ title: 'TSA checkpoint' }} />
        <Stack.Screen name="ktn" options={{ title: 'Airline request', animation: sheet }} />
        <Stack.Screen name="rental" options={{ title: 'Rental request', animation: sheet }} />
        <Stack.Screen name="trip" options={{ title: 'Check-in request', animation: sheet }} />
        <Stack.Screen name="address" options={{ title: 'New address', animation: sheet }} />
        <Stack.Protected guard={personaId === 'jordan'}>
          <Stack.Screen name="vouch-done" options={{ title: 'You are verified', animation: result }} />
        </Stack.Protected>
        <Stack.Protected guard={!!(proof && federal)}>
          <Stack.Screen name="federal-read" options={{ title: 'Add a federal ID card', animation: sheet }} />
          <Stack.Screen name="federal-pin" options={{ title: 'Enter the card’s PIN' }} />
        </Stack.Protected>
        <Stack.Protected guard={!!(proof && elsewhere)}>
          <Stack.Screen name="approve" options={{ title: 'Sign-in on a computer', animation: sheet }} />
        </Stack.Protected>
        <Stack.Screen name="record-list" options={{ title: 'Agencies' }} />
        <Stack.Screen name="record" options={{ title: 'Agency record' }} />
        <Stack.Screen name="compare" options={{ title: 'Compare records' }} />
        <Stack.Screen name="record-request" options={{ title: 'Record request', animation: sheet }} />
        <Stack.Screen name="income-request" options={{ title: 'Proof of income', animation: sheet }} />
        <Stack.Screen name="income" options={{ title: 'Income proof' }} />
        <Stack.Screen name="family" options={{ title: 'Family' }} />
        <Stack.Screen name="family-record" options={{ title: 'Child’s card' }} />
        <Stack.Screen name="parks" options={{ title: 'National parks pass' }} />
        <Stack.Screen name="present" options={{ title: 'Show this code' }} />
        <Stack.Screen name="check" options={{ title: 'What they see' }} />
        <Stack.Screen name="phone-wallet" options={{ title: 'Your phone’s wallet' }} />
        <Stack.Screen name="delegates" options={{ title: 'Delegates' }} />
        <Stack.Protected guard={claiming}>
          <Stack.Screen name="claim" options={{ title: 'Claim a Trump Account', animation: sheet }} />
        </Stack.Protected>
        <Stack.Screen name="tax" options={{ title: 'Share request', animation: sheet }} />
        <Stack.Screen name="add" options={{ title: 'Add to your wallet', animation: sheet }} />
        <Stack.Screen name="sweep" options={{ title: 'Check for cards' }} />
        <Stack.Screen name="child" options={{ title: 'About your child' }} />
        <Stack.Screen name="child-check" options={{ title: 'Records check' }} />
        <Stack.Screen name="child-done" options={{ title: 'Added to Family', animation: result }} />
        <Stack.Screen name="delegate-new" options={{ title: 'Let someone act', animation: sheet }} />
        <Stack.Screen name="delegate-done" options={{ title: 'Delegate accepted', animation: result }} />
        <Stack.Screen name="arrange" options={{ title: 'Arrange cards' }} />
        <Stack.Screen name="activity" options={{ title: 'Activity' }} />
        <Stack.Screen name="thread" options={{ title: 'Conversation' }} />
        <Stack.Screen name="form" options={{ title: 'Form', animation: sheet }} />
        <Stack.Screen name="notification" options={{ title: 'Notification' }} />
        <Stack.Screen name="notification-settings" options={{ title: 'Notification settings' }} />
        <Stack.Screen name="notification-report" options={{ title: 'Report a notification', animation: sheet }} />
        <Stack.Screen name="notification-send" options={{ title: 'Send documents', animation: sheet }} />
        <Stack.Protected guard={personaId === 'jordan'}>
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
        <Stack.Protected guard={!!(proof && applying)}>
          <Stack.Screen name="medicaid-share" options={{ title: 'Share with Utah Medicaid', animation: sheet }} />
        </Stack.Protected>
        <Stack.Protected guard={!!(proof && between && on('hostedForms'))}>
          <Stack.Screen name="weekly" options={{ title: 'Utah weekly claim', animation: sheet }} />
        </Stack.Protected>
        <Stack.Protected guard={!!(proof && typed && posted)}>
          <Stack.Screen name="typed" options={{ title: 'An agency’s form', animation: sheet }} />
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
          <Stack.Screen name="seal" options={{ title: 'Add to your wallet', animation: sheet }} />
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
        <Stack.Protected guard={!!proof}>
          <Stack.Screen name="benefit-questions" options={{ title: 'Benefit questions' }} />
          <Stack.Screen name="benefit-results" options={{ title: 'Benefits' }} />
          <Stack.Screen name="benefit" options={{ title: 'Benefit' }} />
        </Stack.Protected>
      </Stack.Protected>
      <Stack.Screen name="chip" options={{ title: 'Read a passport chip' }} />
      <Stack.Screen name="mobile-id" options={{ title: 'Ask for a mobile ID' }} />
      <Stack.Screen name="nearby" options={{ title: 'Read an ID nearby' }} />
      <Stack.Screen name="piv" options={{ title: 'Read a federal ID card' }} />
      <Stack.Screen name="license-scan" options={{ title: 'Read a license barcode' }} />
      <Stack.Screen name="idp" options={{ title: 'Sign-in API', animation: sheet }} />
      <Stack.Screen name="idp-account" options={{ title: 'Your account' }} />
      <Stack.Screen name="account" options={proof ? { title: 'Profile' } : { title: 'Settings', animation: sheet }} />
      <Stack.Screen name="+not-found" options={{ title: 'Not found' }} />
    </Stack>
  );
}
