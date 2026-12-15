import { PublicSans_400Regular, PublicSans_500Medium, PublicSans_600SemiBold, PublicSans_700Bold, PublicSans_800ExtraBold, useFonts } from '@expo-google-fonts/public-sans';
import { router, SplashScreen, Stack, usePathname, type ErrorBoundaryProps, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Linking, Platform, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '../components/screen';
import { Splash } from '../components/splash';
import { loadSounds } from '../feel';
import { FrameContext } from '../frame';
import { replayOpening } from '../store';
import { C } from '../theme';

const STARTS: Record<string, Href> = { irs: '/sign-in' };
const startAt = Platform.OS === 'web' && typeof window !== 'undefined' ? STARTS[new URLSearchParams(window.location.search).get('start') ?? ''] : undefined;

// Keep the splash up until the typeface is ready, so the first frame is the real one.
SplashScreen.preventAutoHideAsync().catch(() => {});

export default function Layout() {
  const [ready] = useFonts({ PublicSans_400Regular, PublicSans_500Medium, PublicSans_600SemiBold, PublicSans_700Bold, PublicSans_800ExtraBold });
  const window = useWindowDimensions();
  const pathname = usePathname();
  const [opened, setOpened] = useState(!!startAt);
  const arrived = !startAt || pathname !== '/';
  const [landed, setLanded] = useState(false);
  if (arrived && !landed) setLanded(true);

  useEffect(() => {
    loadSounds();
  }, []);
  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);
  // An address can start somewhere other than the wallet, as ?start=irs does.
  useEffect(() => {
    if (ready && startAt) router.replace(startAt);
  }, [ready]);
  // A build can be told to open on one screen, for looking at it on a simulator where nothing can tap.
  useEffect(() => {
    const start = process.env.EXPO_PUBLIC_START_AT;
    if (!ready || !start) return;
    const timer = setTimeout(() => router.push(start as Href), 600);
    return () => clearTimeout(timer);
  }, [ready]);

  // On a wide browser window the app sits in a phone-sized frame. Everywhere else it fills the screen.
  const framed = Platform.OS === 'web' && window.width >= 560;
  const height = framed ? Math.min(window.height - 48, 880) : window.height;
  const width = framed ? 410 : window.width;

  if (!ready) return <View style={{ flex: 1, backgroundColor: C.navy }} />;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
    <SafeAreaProvider>
      <StatusBar style="light" />
      <View style={{ flex: 1, backgroundColor: C.stage, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 64 }}>
        {framed && window.width >= 980 ? <About /> : null}
        <View
          style={
            framed
              ? { width, height, borderRadius: 44, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(190,212,255,0.22)', boxShadow: '0 30px 80px rgba(0,0,0,0.6)' }
              : { flex: 1, alignSelf: 'stretch' }
          }>
          <FrameContext.Provider value={{ width, height, framed }}>
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.denim } }}>
              <Stack.Screen name="(tabs)" options={{ title: 'Wallet' }} />
              <Stack.Screen name="person" options={{ title: 'Verified person' }} />
              <Stack.Screen name="family" options={{ title: 'Family' }} />
              <Stack.Screen name="veteran" options={{ title: 'Veteran status' }} />
              <Stack.Screen name="employee" options={{ title: 'Federal employee' }} />
              <Stack.Screen name="cac" options={{ title: 'Common Access Card' }} />
              <Stack.Screen name="passport" options={{ title: 'U.S. Passport' }} />
              <Stack.Screen name="license" options={{ title: 'Driver’s license' }} />
              <Stack.Screen name="parks" options={{ title: 'National parks pass' }} />
              <Stack.Screen name="present" options={{ title: 'Show this code' }} />
              <Stack.Screen name="check" options={{ title: 'What they see' }} />
              <Stack.Screen name="phone-wallet" options={{ title: 'Your phone’s wallet' }} />
              <Stack.Screen name="delegates" options={{ title: 'Delegates' }} />
              <Stack.Screen name="claim" options={{ title: 'Claim a Trump Account', animation: 'slide_from_bottom' }} />
              <Stack.Screen name="ktn" options={{ title: 'Airline request', animation: 'slide_from_bottom' }} />
              <Stack.Screen name="tax" options={{ title: 'Share request', animation: 'slide_from_bottom' }} />
              <Stack.Screen name="rental" options={{ title: 'Rental request', animation: 'slide_from_bottom' }} />
              <Stack.Screen name="trip" options={{ title: 'Check-in request', animation: 'slide_from_bottom' }} />
              <Stack.Screen name="taxid" options={{ title: 'Taxpayer ID' }} />
              <Stack.Screen name="irs" options={{ title: 'Share request', animation: 'slide_from_bottom' }} />
              <Stack.Screen name="itin" options={{ title: 'Verify without an SSN', animation: 'slide_from_bottom' }} />
              <Stack.Screen name="itin-chip" options={{ title: 'Read your passport' }} />
              <Stack.Screen name="itin-check" options={{ title: 'IRS record check' }} />
              <Stack.Screen name="itin-done" options={{ title: 'You are verified', animation: 'fade' }} />
              <Stack.Screen name="chip" options={{ title: 'Read a passport chip' }} />
              <Stack.Screen name="mobile-id" options={{ title: 'Ask for a mobile ID' }} />
              <Stack.Screen name="add" options={{ title: 'Add to your wallet', animation: 'slide_from_bottom' }} />
              <Stack.Screen name="sweep" options={{ title: 'Check for cards' }} />
              <Stack.Screen name="child" options={{ title: 'About your child' }} />
              <Stack.Screen name="child-check" options={{ title: 'Records check' }} />
              <Stack.Screen name="child-done" options={{ title: 'Added to Family', animation: 'fade' }} />
              <Stack.Screen name="address" options={{ title: 'New address', animation: 'slide_from_bottom' }} />
              <Stack.Screen name="delegate-new" options={{ title: 'Let someone act', animation: 'slide_from_bottom' }} />
              <Stack.Screen name="delegate-done" options={{ title: 'Request sent', animation: 'fade' }} />
              <Stack.Screen name="sign-in" options={{ title: 'Sign in with Login.gov', animation: 'fade' }} />
              <Stack.Screen name="account" options={{ title: 'Account', animation: 'slide_from_bottom' }} />
              <Stack.Screen name="+not-found" options={{ title: 'Not found' }} />
            </Stack>
            <ToastHost />
            {startAt && !landed ? <View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: '#FFFFFF' }} /> : null}
            {opened ? null : (
              <Splash
                onDone={() => {
                  setOpened(true);
                  replayOpening();
                }}
              />
            )}
          </FrameContext.Provider>
        </View>
      </View>
    </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/** Beside the phone on a wide browser window: what this is, who made it, and a way back to the write-up. */
function About() {
  return (
    <View style={{ width: 300, gap: 14 }}>
      <Text accessibilityRole="header" style={{ fontFamily: 'PublicSans_800ExtraBold', fontSize: 34, lineHeight: 38, letterSpacing: -0.8, color: '#FFFFFF' }}>
        A wallet for Login.gov
      </Text>
      <Text style={{ fontFamily: 'PublicSans_400Regular', fontSize: 16, lineHeight: 24, color: C.soft }}>
        A design concept by Sahil Lavingia that you can click through. It is not an official Login.gov or GSA product, and everything shown is sample data.
      </Text>
      <Text style={{ fontFamily: 'PublicSans_400Regular', fontSize: 14.5, lineHeight: 21, color: '#93A3C4' }}>You can pick the cards up, move them and open every one. The round button at the top right switches the sample person, turns sound off and starts the wallet over.</Text>
      <Pressable
        accessibilityRole="link"
        onPress={() => Linking.openURL('https://slavingia.github.io/gsa/')}
        style={({ pressed }) => ({ alignSelf: 'flex-start', height: 44, paddingHorizontal: 20, borderRadius: 22, justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(190,212,255,0.35)', backgroundColor: pressed ? 'rgba(190,212,255,0.16)' : 'rgba(190,212,255,0.08)', marginTop: 4 })}>
        <Text style={{ fontFamily: 'PublicSans_600SemiBold', fontSize: 15, color: '#FFFFFF' }}>Read about the concept</Text>
      </Pressable>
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
      <Text style={{ color: C.soft, fontSize: 16, lineHeight: 22, textAlign: 'center' }}>The wallet could not draw this screen. Nothing was lost: this prototype keeps no data.</Text>
      <Pressable accessibilityRole="button" onPress={retry} style={{ height: 50, paddingHorizontal: 28, borderRadius: 25, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: '#FFFFFF', fontSize: 17, fontWeight: '600' }}>Try again</Text>
      </Pressable>
    </View>
  );
}
