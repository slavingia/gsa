import { router, Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

import { AppFrame } from '../../src/apps/frame';
import { onAppLink } from '../../src/apps/phone';
import { RefundTransfer } from '../../src/components/refund-transfer';
import { Splash } from '../../src/components/splash';
import { Arrivals } from '../../src/notify/inbox';
import { RecordTransfer } from '../../src/records/transfer';
import { useClearShowing } from '../../src/screens/clear';
import { opensOnLink, replayOpening, resumingErrand, resumingIncome, useFeature, useWallet } from '../../src/store';
import { look } from '../../src/look';
import { openLink } from '../links';

export { AppError as ErrorBoundary } from '../../src/apps/frame';

export default function Layout() {
  return (
    <AppFrame name="America" about="America is where agencies reach you: messages, benefits, forms and records. The round button with initials changes who you are.">
      <Routes />
      <Arrivals />
      <Opening />
      <RefundTransfer />
      <RecordTransfer />
    </AppFrame>
  );
}

function Opening() {
  const [opened, setOpened] = useState(resumingIncome || resumingErrand || opensOnLink);
  useEffect(() => onAppLink(openLink), []);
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
  const asking = useFeature('verifySomeone');
  const proofs = useFeature('yourProofs');
  const sealing = useFeature('sealedFacts');
  const returnAlert = useFeature('returnAlert');
  useClearShowing();
  return (
    <Stack screenOptions={{ headerShown: false, animation: still ? 'none' : 'default', contentStyle: { backgroundColor: look().page } }}>
      <Stack.Screen name="(tabs)" options={{ title: 'America' }} />
      <Stack.Screen name="personas" options={{ title: 'Choose a person', animation: sheet }} />
      <Stack.Protected guard={!!proof}>
        <Stack.Screen name="record-list" options={{ title: 'Agencies' }} />
        <Stack.Screen name="record" options={{ title: 'Agency record' }} />
        <Stack.Screen name="compare" options={{ title: 'Compare records' }} />
        <Stack.Screen name="record-request" options={{ title: 'Record request', animation: sheet }} />
        <Stack.Screen name="income-request" options={{ title: 'Proof of income', animation: sheet }} />
        <Stack.Screen name="income" options={{ title: 'Income proof' }} />
        <Stack.Screen name="family" options={{ title: 'Family' }} />
        <Stack.Screen name="family-record" options={{ title: 'Child’s card' }} />
        <Stack.Screen name="refund" options={{ title: 'Tax refund' }} />
        <Stack.Screen name="parks" options={{ title: 'National parks pass' }} />
        <Stack.Screen name="present" options={{ title: 'Show this code' }} />
        <Stack.Screen name="check" options={{ title: 'What they see' }} />
        <Stack.Screen name="phone-wallet" options={{ title: 'Your phone’s wallet' }} />
        <Stack.Screen name="delegates" options={{ title: 'Delegates' }} />
        <Stack.Screen name="claim" options={{ title: 'Claim a Trump Account', animation: sheet }} />
        <Stack.Screen name="tax" options={{ title: 'Share request', animation: sheet }} />
        <Stack.Screen name="add" options={{ title: 'Add to your wallet', animation: sheet }} />
        <Stack.Screen name="sweep" options={{ title: 'Check for cards' }} />
        <Stack.Screen name="child" options={{ title: 'About your child' }} />
        <Stack.Screen name="child-check" options={{ title: 'Records check' }} />
        <Stack.Screen name="child-done" options={{ title: 'Added to Family', animation: result }} />
        <Stack.Screen name="delegate-new" options={{ title: 'Let someone act', animation: sheet }} />
        <Stack.Screen name="delegate-done" options={{ title: 'Delegate accepted', animation: result }} />
        <Stack.Screen name="arrange" options={{ title: 'Arrange cards' }} />
        <Stack.Screen name="notifications" options={{ title: 'Messages' }} />
        <Stack.Screen name="thread" options={{ title: 'Conversation' }} />
        <Stack.Screen name="form" options={{ title: 'Form', animation: sheet }} />
        <Stack.Screen name="notification" options={{ title: 'Notification' }} />
        <Stack.Screen name="notification-settings" options={{ title: 'Notification settings' }} />
        <Stack.Screen name="notification-report" options={{ title: 'Report a notification', animation: sheet }} />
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
          <Stack.Screen name="benefits" options={{ title: 'Find benefits' }} />
          <Stack.Screen name="benefit-questions" options={{ title: 'Benefit questions' }} />
          <Stack.Screen name="benefit-results" options={{ title: 'Benefits' }} />
          <Stack.Screen name="benefit" options={{ title: 'Benefit' }} />
        </Stack.Protected>
      </Stack.Protected>
      <Stack.Screen name="account" options={{ title: 'Account', animation: sheet }} />
      <Stack.Screen name="+not-found" options={{ title: 'Not found' }} />
    </Stack>
  );
}
