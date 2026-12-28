import '../crypto-polyfill';
import { PublicSans_400Regular } from '@expo-google-fonts/public-sans/400Regular';
import { PublicSans_500Medium } from '@expo-google-fonts/public-sans/500Medium';
import { PublicSans_600SemiBold } from '@expo-google-fonts/public-sans/600SemiBold';
import { PublicSans_700Bold } from '@expo-google-fonts/public-sans/700Bold';
import { PublicSans_800ExtraBold } from '@expo-google-fonts/public-sans/800ExtraBold';
import { useFonts } from 'expo-font';
import { router, SplashScreen, type ErrorBoundaryProps, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, type ReactNode } from 'react';
import { Linking, Platform, Text, useWindowDimensions, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { agencyFonts } from '../agency-fonts';
import { Tap } from '../components/motion';
import { loadSounds } from '../feel';
import { FrameContext } from '../frame';
import { C } from '../theme';
import { inPhone } from './phone';

// Keep the splash up until the typeface is ready, so the first frame is the real one.
SplashScreen.preventAutoHideAsync().catch(() => {});

/** What every app in the prototype sits in: the typeface, the safe area and, in a wide browser window, a phone’s outline. */
export function AppFrame({ name, about, children }: { name: string; about: string; children: ReactNode }) {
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
  if (!ready && !error) return <View style={{ flex: 1, backgroundColor: C.navy }} />;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style="light" />
        <Outline name={name} about={about}>{children}</Outline>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function Outline({ name, about, children }: { name: string; about: string; children: ReactNode }) {
  const window = useWindowDimensions();
  // On a wide browser window the app sits in a phone-sized frame. Everywhere else it fills the screen.
  const framed = Platform.OS === 'web' && !inPhone && window.width >= 560;
  const height = framed ? Math.min(window.height - 48, 880) : window.height;
  const width = framed ? 410 : window.width;
  return (
    <View role="main" style={{ flex: 1, backgroundColor: C.stage, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 64 }}>
      {framed && window.width >= 980 ? <About name={name} about={about} /> : null}
      <View
        style={
          framed
            ? { width, height, borderRadius: 44, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(190,212,255,0.22)', boxShadow: '0 30px 80px rgba(0,0,0,0.6)' }
            : { flex: 1, alignSelf: 'stretch' }
        }>
        <FrameContext.Provider value={{ width, height, framed }}>
          {children}
        </FrameContext.Provider>
      </View>
    </View>
  );
}

/** Beside the phone on a wide browser window: what this is, who made it, and a way back to the write-up. */
function About({ name, about }: { name: string; about: string }) {
  return (
    <View style={{ width: 300, gap: 14 }}>
      <Text accessibilityRole="header" aria-level={1} style={{ fontFamily: 'PublicSans_800ExtraBold', fontSize: 34, lineHeight: 38, letterSpacing: -0.8, color: '#FFFFFF' }}>
        {name}
      </Text>
      <Text style={{ fontFamily: 'PublicSans_400Regular', fontSize: 16, lineHeight: 24, color: C.soft }}>
        A design concept by Sahil Lavingia that you can click through. It is not an official Login.gov or GSA product, and everything shown is sample data.
      </Text>
      <Text style={{ fontFamily: 'PublicSans_400Regular', fontSize: 14.5, lineHeight: 21, color: '#93A3C4' }}>{about}</Text>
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
export function AppError({ retry }: ErrorBoundaryProps) {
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
