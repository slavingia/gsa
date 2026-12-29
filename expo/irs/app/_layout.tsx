import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

import { AppFrame } from '../../src/apps/frame';
import { onAppLink } from '../../src/apps/phone';
import { openLink } from '../links';

export { AppError as ErrorBoundary } from '../../src/apps/frame';

export default function Layout() {
  useEffect(() => onAppLink(openLink), []);
  const still = useReducedMotion();
  return (
    <AppFrame name="IRS stand-in" about="Not the IRS’s app. It is here so America has a real app to sign in to and to talk to.">
      <Stack screenOptions={{ headerShown: false, animation: still ? 'none' : 'default', contentStyle: { backgroundColor: '#FFFFFF' } }}>
        <Stack.Screen name="index" options={{ title: 'IRS' }} />
        <Stack.Screen name="share" options={{ title: 'Share with America' }} />
        <Stack.Screen name="income" options={{ title: 'Income question' }} />
        <Stack.Screen name="refund-status" options={{ title: 'America asks about your refund' }} />
        <Stack.Screen name="+not-found" options={{ title: 'Not found' }} />
      </Stack>
    </AppFrame>
  );
}
