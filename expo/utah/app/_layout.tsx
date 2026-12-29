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
    <AppFrame name="Utah DWS stand-in" about="Not a State of Utah page. It is here to show an unemployment claim and a Medicaid application that take an identity already checked on the phone.">
      <Stack screenOptions={{ headerShown: false, animation: still ? 'none' : 'default', contentStyle: { backgroundColor: '#FFFFFF' } }}>
        <Stack.Screen name="index" options={{ title: 'Workforce Services' }} />
        <Stack.Screen name="+not-found" options={{ title: 'Not found' }} />
      </Stack>
    </AppFrame>
  );
}
