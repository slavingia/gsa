import { router, SplashScreen, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { AppState, Linking, StyleSheet, View } from 'react-native';
import Animated, { Easing, Extrapolation, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';


import { Txt } from '../../components/ui';
import { feel } from '../../feel';
import { on } from '../../flags';
import { useFrame } from '../../frame';
import { account, leaveFor } from '../account';
import { C, type } from '../../theme';
import { here, present, ready, switchable, type Acting } from '../device';
import { localRoute, localSession } from '../local';
import { PARAM, reference, WalletError, type Readiness } from '../handoff';
import { Seals, Wordmark, WORDMARK } from '../marks';
import { arrive, finish, server, type Arrival } from '../session';
import { Tap } from '../../components/motion';
import { Alert, Button, Denim, Pick } from '../ui';
import { WalletButton } from '../wallet-button';
import { ServerError } from '../wire';

const LAUNCH = 240;
const REST = 220;
const HOLD = 120;
const FLIGHT = 640;
const ARRIVE = 380;
const STEP = 70;
const PARTS = 4;

let launched = false;

function usePart(content: SharedValue<number>, index: number) {
  return useAnimatedStyle(() => {
    const total = ARRIVE + STEP * (PARTS - 1);
    const at = interpolate(content.value * total, [index * STEP, index * STEP + ARRIVE], [0, 1], Extrapolation.CLAMP);
    return { opacity: at, transform: [{ translateY: (1 - at) * 8 }] };
  });
}

function Or() {
  const rule = { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.28)' };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={rule} />
      <Txt style={type(14, 18, 500, 'rgba(255,255,255,0.8)')}>or</Txt>
      <View style={rule} />
    </View>
  );
}

export default function Start() {
  const insets = useSafeAreaInsets();
  const frame = useFrame();
  const still = useReducedMotion();
  const params = useLocalSearchParams();
  const uuid = reference((params[PARAM] as string | string[] | undefined) ?? localSession());
  const sent = params.confirm;
  const confirm = typeof sent === 'string' && /^[\w-]{6,200}$/.test(sent) ? sent : null;
  const [session, setSession] = useState<Arrival | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [checking, setChecking] = useState(!!uuid && !!server);
  const [platform, setPlatform] = useState<'ios' | 'android'>('ios');
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<{ key: string; state: Readiness } | null>(null);
  const [acting, setActing] = useState<Acting>('id');
  const [note, setNote] = useState<string | null>(null);
  const [looked, setLooked] = useState(0);
  const [fly] = useState(() => !launched && !still);

  const root = useRef<ComponentRef<typeof View>>(null);
  const slot = useRef<ComponentRef<typeof View>>(null);
  const [size, setSize] = useState({ width: frame.width, height: frame.height });
  const dx = useSharedValue(0);
  const dy = useSharedValue(0);
  const progress = useSharedValue(fly ? 0 : 1);
  const content = useSharedValue(fly ? 0 : 1);
  const started = useRef(false);

  const settle = useCallback(() => {
    requestAnimationFrame(() => {
      root.current?.measureInWindow((rx, ry, rw, rh) => {
        slot.current?.measureInWindow((x, y, w, h) => {
          dx.set(x - rx + w / 2 - rw / 2);
          dy.set(y - ry + h / 2 - rh / 2);
          if (started.current) return;
          started.current = true;
          launched = true;
          if (!fly) return;
          progress.set(withDelay(HOLD, withTiming(1, { duration: FLIGHT, easing: Easing.bezier(0.2, 0.8, 0.2, 1) })));
          content.set(withDelay(HOLD + FLIGHT * 0.3, withTiming(1, { duration: ARRIVE + STEP * (PARTS - 1), easing: Easing.linear })));
        });
      });
    });
  }, [content, dx, dy, fly, progress]);

  useEffect(() => {
    if (!uuid || !server) return;
    let live = true;
    server
      .begin(uuid)
      .then((asked) => {
        if (!live) return;
        const next = { uuid, ...asked };
        arrive(next);
        setSession(next);
        setChecking(false);
        if (localRoute() === 'passport') router.push('/passport');
      })
      .catch((error) => {
        if (!live) return;
        setChecking(false);
        setFailed(error instanceof ServerError ? error.message : 'No connection. Open the link again.');
      });
    return () => {
      live = false;
    };
  }, [uuid]);

  useEffect(() => {
    const watching = AppState.addEventListener('change', (state) => {
      if (state === 'active') setLooked((n) => n + 1);
    });
    return () => watching.remove();
  }, []);

  const wallet = here(platform);
  const key = `${session?.nonce ?? ''}:${wallet.id}:${acting}:${looked}`;
  useEffect(() => {
    if (!session || !on('walletId')) return;
    let live = true;
    ready(wallet, session.wallets, acting).then((state) => live && setAnswer({ key, state }));
    return () => {
      live = false;
    };
  }, [session, wallet, acting, key]);
  const state: Readiness = session && answer ? answer.state : 'not_offered';

  const enter = (path: string) => {
    leaveFor(path);
    router.push('/page');
  };

  useEffect(() => {
    const told = localRoute();
    if (!uuid && told?.startsWith('/')) {
      leaveFor(told);
      router.push('/page');
    }
  }, [uuid]);
  useEffect(() => {
    if (!confirm || !on('createAccount')) return;
    leaveFor(`/sign_up/email/confirm?confirmation_token=${confirm}`);
    router.replace('/page');
  }, [confirm]);

  const website = () => {
    if (server) Linking.openURL(server.origin);
  };
  const scan = () => {
    if (!session) return website();
    router.push('/passport');
  };
  const verify = async () => {
    if (!session || !server) return website();
    setBusy(true);
    setNote(null);
    setFailed(null);
    try {
      const fresh = await server.wallet(session.uuid);
      if (!fresh) throw new WalletError('failed');
      const presentation = await present(wallet, fresh.wallets, fresh.nonce, acting);
      const outcome = await server.present(session.uuid, fresh.nonce, presentation);
      if (outcome.verified) feel('success', 'success');
      finish({ outcome, acted: wallet.acted, uuid: session.uuid });
      router.push('/done');
    } catch (error) {
      if (error instanceof WalletError && error.code === 'no_id') setAnswer({ key, state: 'no_id' });
      else if (error instanceof WalletError) setNote(error.code === 'cancelled' ? 'Nothing was shared.' : `${wallet.name} could not share an ID.`);
      else setFailed(error instanceof ServerError ? error.message : 'No connection. Try again.');
    }
    setBusy(false);
  };

  const material = useAnimatedStyle(() => ({ opacity: content.value }));
  const mark = useAnimatedStyle(() => ({
    transform: [{ translateX: dx.value * progress.value }, { translateY: dy.value * progress.value }, { scale: interpolate(progress.value, [0, 1], [LAUNCH / REST, 1]) }],
  }));
  const first = usePart(content, 0);
  const second = usePart(content, 1);
  const third = usePart(content, 2);
  const last = usePart(content, 3);

  const [inPerson] = useState(() => account().inPerson);
  const off = !server || checking || busy;
  const said = !server ? 'This build has no server set.' : failed;
  const caption = !server || checking ? null : !session ? (on('signIn') ? 'Passport chip, Digital ID in Apple Wallet, and more coming soon.' : null) : state === 'old' ? `A wallet ID needs a newer ${wallet.id === 'apple' ? 'iPhone or iOS' : 'Android phone'}.` : session.hint ? `For ${session.hint}` : null;
  return (
    <View ref={root} testID="welcome" onLayout={(e) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })} style={{ flex: 1, backgroundColor: C.navy }}>
      <Animated.View style={[StyleSheet.absoluteFill, material]}>
        <Denim />
      </Animated.View>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: insets.top, paddingBottom: insets.bottom, paddingHorizontal: 24 }}>
        <View onLayout={settle} style={{ width: '100%', maxWidth: 345, gap: 18 }}>
          <View ref={slot} style={{ alignSelf: 'center', width: REST, height: REST * WORDMARK, marginBottom: 14 }} />
          {said ? (
            <Animated.View style={first}>
              <Alert>{said}</Alert>
            </Animated.View>
          ) : null}
          {note && !said ? (
            <Animated.View style={first}>
              <Txt accessibilityLiveRegion="polite" style={[type(16, 22, 500, '#DCE5F6'), { textAlign: 'center' }]}>{note}</Txt>
            </Animated.View>
          ) : null}
          {!session ? (
            <>
              {on('signIn') ? (
                <Animated.View testID="welcome-sign-in" style={first}>
                  <Button label="Sign in" disabled={!server} onPress={() => enter('/')} />
                </Animated.View>
              ) : (
                <Animated.View testID="welcome-scan" style={second}>
                  <Button label="Start on the website" disabled={!server} onPress={website} />
                </Animated.View>
              )}
              {on('signIn') && on('createAccount') ? (
                <Animated.View testID="welcome-create" style={[{ gap: 18 }, second]}>
                  <Or />
                  <Button outline label="Create an account" disabled={!server} onPress={() => enter('/sign_up/enter_email')} />
                </Animated.View>
              ) : null}
            </>
          ) : (
            <>
              {state === 'ready' ? (
                <Animated.View testID="welcome-actions" style={[{ gap: 18 }, first]}>
                  <WalletButton wallet={wallet} disabled={off} onPress={verify} />
                  {session.chip ? <Or /> : null}
                </Animated.View>
              ) : null}
              {session.chip ? (
                <Animated.View testID="welcome-scan" style={second}>
                  <Button outline={state === 'ready'} label="Scan your passport" disabled={off} onPress={scan} />
                </Animated.View>
              ) : null}
              {inPerson ? (
                <Animated.View testID="welcome-in-person" style={third}>
                  <Tap accessibilityRole="link" accessibilityLabel="Verify in person instead" hitSlop={8} onPress={() => enter(inPerson)} style={{ alignSelf: 'center', paddingVertical: 6 }}>
                    <Txt style={[type(16, 22, 600, '#FFFFFF'), { textDecorationLine: 'underline' }]}>Verify in person instead</Txt>
                  </Tap>
                </Animated.View>
              ) : null}
              {state === 'no_id' ? (
                <Animated.View testID="welcome-add" style={[{ gap: 18 }, second]}>
                  {session.chip ? <Or /> : null}
                  <Button outline label={`Add an ID to ${wallet.name}`} onPress={() => Linking.openURL(wallet.help)} />
                </Animated.View>
              ) : null}
            </>
          )}
          <Animated.View style={[{ marginTop: 10 }, third]}>
            <Seals />
          </Animated.View>
        </View>
      </View>
      <Animated.View style={[{ position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', gap: 6, paddingHorizontal: 24, paddingBottom: Math.max(insets.bottom, 14) + 10 }, last]}>
        {caption ? <Txt style={[type(13, 18, 500, 'rgba(255,255,255,0.8)'), { textAlign: 'center' }]}>{caption}</Txt> : null}
        {switchable ? (
          <View accessibilityRole="radiogroup" accessibilityLabel="Browser harness: which phone and wallet to act" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center' }}>
            <Txt style={[type(12, 16, 500, 'rgba(255,255,255,0.6)'), { width: '100%', textAlign: 'center' }]}>Browser harness</Txt>
            {(['ios', 'android'] as const).map((value) => (
              <Pick key={value} label={value === 'ios' ? 'iPhone' : 'Android'} checked={platform === value} onPress={() => setPlatform(value)} />
            ))}
            {(['id', 'none', 'declines'] as const).map((value) => (
              <Pick key={value} label={value === 'id' ? 'Has ID' : value === 'none' ? 'No ID' : 'Declines'} checked={acting === value} onPress={() => setActing(value)} />
            ))}
          </View>
        ) : null}
      </Animated.View>
      <Animated.View testID="launch-mark" style={[{ position: 'absolute', left: size.width / 2 - REST / 2, top: size.height / 2 - (REST * WORDMARK) / 2, pointerEvents: 'none' }, mark]}>
        <Wordmark width={REST} onLoad={() => requestAnimationFrame(() => SplashScreen.hide())} />
      </Animated.View>
    </View>
  );
}
