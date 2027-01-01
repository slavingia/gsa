import { PublicSans_400Regular } from '@expo-google-fonts/public-sans/400Regular';
import { PublicSans_500Medium } from '@expo-google-fonts/public-sans/500Medium';
import { PublicSans_600SemiBold } from '@expo-google-fonts/public-sans/600SemiBold';
import { PublicSans_700Bold } from '@expo-google-fonts/public-sans/700Bold';
import { PublicSans_800ExtraBold } from '@expo-google-fonts/public-sans/800ExtraBold';
import { useFonts } from 'expo-font';
import { router, SplashScreen, Stack, type ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform, Text, useWindowDimensions, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Tap } from '../../components/motion';
import { loadSounds } from '../../feel';
import { on } from '../../flags';
import { FrameContext } from '../../frame';
import { look } from '../../theme';
import { dark } from '../appearance';
import { Cover } from '../cover';
import { listen } from '../push/arrive';
import { parse, pathOf } from '../push/contract';
import { Banner } from '../push/parts';
import { redirectSystemPath } from './+native-intent';

SplashScreen.preventAutoHideAsync().catch(() => {});

function openNotice(payload: unknown) {
  const notice = parse(payload);
  router.navigate(redirectSystemPath({ path: notice ? pathOf(notice) : '/', initial: false }));
}

export default function Layout() {
  const [ready, error] = useFonts({ PublicSans_400Regular, PublicSans_500Medium, PublicSans_600SemiBold, PublicSans_700Bold, PublicSans_800ExtraBold });
  const window = useWindowDimensions();
  useEffect(() => {
    loadSounds();
  }, []);
  useEffect(() => (on('accountAlerts') ? listen() : undefined), []);
  useEffect(() => {
    if (!ready && !error) return;
    const late = setTimeout(() => SplashScreen.hide(), 700);
    return () => clearTimeout(late);
  }, [ready, error]);
  if (!ready && !error) return <View style={{ flex: 1, backgroundColor: look().page }} />;
  const framed = Platform.OS === 'web' && window.width >= 560;
  const height = framed ? Math.min(window.height - 48, 880) : window.height;
  const width = framed ? 410 : window.width;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style={dark ? 'light' : 'dark'} />
        <View role="main" style={{ flex: 1, backgroundColor: look().stage, alignItems: 'center', justifyContent: 'center' }}>
          <FrameContext.Provider value={{ width, height, framed }}>
            <View style={framed ? { width, height, borderRadius: 44, overflow: 'hidden' } : { flex: 1, alignSelf: 'stretch' }}>
              <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: look().page } }}>
                {/* In-person verification by an agency's authorized employees: off in the store build (PRODUCTION_PENDING). */}
                <Stack.Protected guard={on('verifierAgent')}>
                  <Stack.Screen name="agent" />
                  <Stack.Screen name="in-person" />
                </Stack.Protected>
                {/* Agencies' own forms: off in the store build (PRODUCTION_PENDING), and then not in it at all. */}
                <Stack.Protected guard={on('hostedForms')}>
                  <Stack.Screen name="form" />
                  <Stack.Screen name="forms" />
                </Stack.Protected>
              </Stack>
              {on('accountAlerts') ? <Banner onOpen={openNotice} /> : null}
              <Cover />
            </View>
          </FrameContext.Provider>
        </View>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
  return (
    <View style={{ flex: 1, backgroundColor: look().page, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 16 }}>
      <Text accessibilityRole="header" style={{ color: look().title, fontSize: 22, fontWeight: '700', textAlign: 'center' }}>
        Something went wrong
      </Text>
      <Text style={{ color: look().text, fontSize: 16, lineHeight: 22, textAlign: 'center' }}>We couldn’t open this screen. Please try again.</Text>
      <Tap accessibilityRole="button" accessibilityLabel="Try again" onPress={retry} style={{ height: 50, paddingHorizontal: 28, borderRadius: 25, backgroundColor: look().fill, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: look().onFill, fontSize: 17, fontWeight: '600' }}>Try again</Text>
      </Tap>
    </View>
  );
}
