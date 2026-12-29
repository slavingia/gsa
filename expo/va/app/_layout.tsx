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
    <AppFrame name="VA stand-in" about="Not the VA’s app. It is here so America has a second agency to sign in to and to ask, with the veteran’s say-so.">
      <Stack screenOptions={{ headerShown: false, animation: still ? 'none' : 'default', contentStyle: { backgroundColor: '#FFFFFF' } }}>
        <Stack.Screen name="index" options={{ title: 'VA' }} />
        <Stack.Screen name="share" options={{ title: 'Share with America' }} />
        <Stack.Screen name="+not-found" options={{ title: 'Not found' }} />
      </Stack>
    </AppFrame>
  );
}
