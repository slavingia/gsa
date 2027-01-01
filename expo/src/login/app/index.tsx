import { router, SplashScreen, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { AppState, Linking, Platform, StyleSheet, View } from 'react-native';
import Animated, { Easing, Extrapolation, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';


import { Txt } from '../../components/ui';
import { feel } from '../../feel';
import { on } from '../../flags';
import { useFrame } from '../../frame';
import { account, leaveFor } from '../account';
import { Consent } from '../consent';
import { look, type } from '../../theme';
import { here, passkeySignIn, present, ready, switchable, signWithPasskey, type Acting } from '../device';
import { closed, doors, EMAIL } from '../doors';
import { serverFailure } from '../failures';
import { localRoute, localSession } from '../local';
import { PARAM, reference, WalletError, type Outcome, type Readiness } from '../handoff';
import { Wordmark, WORDMARK } from '../marks';
import { arrive, finish, server, type Arrival } from '../session';
import { Tap } from '../../components/motion';
import { hold } from '../hold';
import { SampleHint, Samples } from '../samples';
import { Alert, Button } from '../ui';
import { WalletButton } from '../wallet-button';
import { ServerError } from '../wire';
import { enter as startFinder } from '../benefits/answers';
import { B, fill, W } from '../words';

// Login.gov's page about this app, so anyone can check that the app is Login.gov's (as the IRS does for its app).
export const ABOUT_URL = 'https://login.gov/login-with-america/';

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
  const rule = { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: look().line };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={rule} />
      <Txt style={type(14, 18, 500, look().quiet)}>or</Txt>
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
  const token = (sent: unknown) => (typeof sent === 'string' && /^[\w-]{6,200}$/.test(sent) ? sent : null);
  const confirm = token(params.confirm);
  const added = token(params.added);
  const [handoff, setHandoff] = useState<Arrival | { uuid: string; title: string; line: string } | null>(null);
  const current = handoff?.uuid === uuid ? handoff : null;
  const session = current && 'chip' in current ? current : null;
  const linkError = current && 'title' in current ? current : null;
  const checking = !!uuid && !!server && !current;
  const [failed, setFailed] = useState<string | null>(null);
  const [platform, setPlatform] = useState<'ios' | 'android'>('ios');
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<{ key: string; state: Readiness } | null>(null);
  const [acting, setActing] = useState<Acting>('id');
  const [note, setNote] = useState<string | null>(null);
  const [looked, setLooked] = useState(0);
  const [fly] = useState(() => !launched && !still);
  const [choosing, setChoosing] = useState(false);
  // In the browser harness a hold on any of these buttons opens the sample people; a tap is the store build's tap.
  const held = hold(switchable, () => {
    feel('select', 'medium');
    setChoosing(true);
  });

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
        setHandoff(next);
        if (localRoute() === 'passport') router.push('/passport');
      })
      .catch((error) => {
        if (!live) return;
        arrive(null);
        const failure = error instanceof ServerError ? error : new ServerError('network', W.ended.network);
        const { title } = serverFailure(failure);
        const line = !on('emailSignIn') ? W.welcome.website
          : failure.code === 'network' ? W.welcome.reconnect
          : failure.code === 'rate_limited' ? W.welcome.later
          : failure.code === 'unavailable' || failure.code === 'update' ? W.welcome.withoutScan
          : W.welcome.restart;
        setHandoff({ uuid, title, line });
      });
    return () => {
      live = false;
    };
  }, [uuid]);

  // As on the prototype's opening screen, P opens the sample people in the browser harness, for a keyboard.
  useEffect(() => {
    if (!switchable || Platform.OS !== 'web') return;
    const key = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'p' && !e.metaKey && !e.ctrlKey && !e.altKey && !(e.target instanceof HTMLInputElement)) setChoosing(true);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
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
    if (closed(path)) return setNote(W.welcome.closed);
    leaveFor(path);
    router.push('/page');
  };

  useEffect(() => {
    const told = localRoute();
    if (!uuid && told?.startsWith('/') && !closed(told)) {
      leaveFor(told);
      router.push('/page');
    }
  }, [uuid]);
  useEffect(() => {
    if (!confirm || !on('emailSignUp')) return;
    leaveFor(`/sign_up/email/confirm?confirmation_token=${confirm}`);
    router.replace('/page');
  }, [confirm]);
  useEffect(() => {
    if (!added || !on('digitalIdSignIn')) return;
    leaveFor(`/add/email/confirm?confirmation_token=${added}`);
    router.replace('/page');
  }, [added]);

  const benefits = () => {
    startFinder('/');
    router.push('/benefits');
  };
  const website = () => {
    if (server) Linking.openURL(server.origin);
  };
  const scan = () => {
    if (!session) return website();
    router.push('/passport');
  };
  const open = doors();
  const [coldState, setColdState] = useState<Readiness | null>(null);
  // What to do once the person has agreed: nothing is asked of a wallet or a chip, or of the server, before that.
  const [asking, setAsking] = useState<'digitalId' | 'passport' | null>(null);
  const ask = (way: 'digitalId' | 'passport') => {
    if (!server) return setNote(W.welcome.noServer);
    setNote(null);
    setFailed(null);
    setAsking(way);
  };
  const back = useCallback(() => setAsking(null), []);
  const begun = (outcome: Outcome, from: 'wallet' | 'passport', id: string) => {
    if (outcome.verified) feel('success', 'success');
    finish({ outcome, acted: wallet.acted, uuid: id, cold: true, ...(from === 'passport' ? { from } : {}) });
    router.push(outcome.verified && outcome.next === 'ssn' && on('digitalIal2') ? '/ssn' : '/done');
  };
  const cold = async () => {
    const id = await server!.start({ consent: true });
    if (!id) {
      setNote(W.welcome.digitalIdMissing);
      return null;
    }
    const asked = await server!.begin(id);
    const next = { uuid: id, cold: true, ...asked };
    arrive(next);
    return next;
  };
  const withServer = async (run: () => Promise<void>) => {
    if (!server) return setNote(W.welcome.noServer);
    if (busy) return;
    setBusy(true);
    setNote(null);
    setFailed(null);
    try {
      await run();
    } catch (error) {
      if (error instanceof WalletError && error.code === 'no_id') setColdState('no_id');
      else if (error instanceof WalletError) setNote(error.code === 'cancelled' ? W.welcome.nothingShared : fill(W.welcome.notShared, wallet.name));
      else setFailed(error instanceof ServerError ? error.message : W.welcome.tryAgain);
    }
    setBusy(false);
  };
  const passkey = () =>
    withServer(async () => {
      if (!passkeySignIn) return setNote(W.welcome.noPasskeyHere);
      const ask = await server!.passkeyAsk();
      if (!ask) return setNote(W.welcome.passkeyMissing);
      const used = await signWithPasskey(ask);
      if (!used) return setNote(W.welcome.noPasskey);
      const signed = await server!.passkeySignIn(ask, used);
      if (!signed.signedIn && !signed.next) return setFailed(W.welcome.passkeyRefused);
      if (signed.signedIn) feel('success', 'success');
      leaveFor(signed.next ?? null);
      router.push('/page');
    });
  const digitalId = () =>
    withServer(async () => {
      const next = await cold();
      if (!next) return;
      const state = on('walletId') ? await ready(wallet, next.wallets, acting) : 'not_offered';
      setColdState(state);
      if (state !== 'ready') {
        if (next.chip) router.push('/passport');
        else if (state !== 'no_id') setNote(W.welcome.digitalIdMissing);
        return;
      }
      const fresh = await server!.wallet(next.uuid);
      if (!fresh) throw new WalletError('failed');
      const presentation = await present(wallet, fresh.wallets, fresh.nonce, acting);
      begun(await server!.present(next.uuid, fresh.nonce, presentation), 'wallet', next.uuid);
    });
  const passportCold = () =>
    withServer(async () => {
      const next = await cold();
      if (!next) return;
      if (!next.chip) return setNote(W.welcome.digitalIdMissing);
      router.push('/passport');
    });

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
      else if (error instanceof WalletError) setNote(error.code === 'cancelled' ? W.welcome.nothingShared : fill(W.welcome.notShared, wallet.name));
      else setFailed(error instanceof ServerError ? error.message : W.welcome.tryAgain);
    }
    setBusy(false);
  };

  const mark = useAnimatedStyle(() => ({
    transform: [{ translateX: dx.value * progress.value }, { translateY: dy.value * progress.value }, { scale: interpolate(progress.value, [0, 1], [LAUNCH / REST, 1]) }],
  }));
  const first = usePart(content, 0);
  const second = usePart(content, 1);
  const third = usePart(content, 2);
  const last = usePart(content, 3);

  const [inPerson] = useState(() => account().inPerson);
  const off = !server || checking || busy;
  const said = !server ? W.welcome.noServer : linkError?.line ?? failed;
  const agree = () => {
    setAsking(null);
    if (asking === 'passport') passportCold();
    else digitalId();
  };
  if (asking) return <Consent onAgree={agree} onBack={back} />;
  const caption = !server || checking || linkError ? null : !session ? null : state === 'old' ? (wallet.id === 'apple' ? W.welcome.newerApple : W.welcome.newerAndroid) : session.hint ? fill(W.welcome.account, session.hint) : null;
  return (
    <View ref={root} testID="welcome" onLayout={(e) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })} style={{ flex: 1, backgroundColor: look().page }}>
      <Animated.View testID="launch-mark" style={[{ position: 'absolute', zIndex: 1, left: size.width / 2 - REST / 2, top: size.height / 2 - (REST * WORDMARK) / 2, pointerEvents: 'none' }, mark]}>
        <Wordmark width={REST} onLoad={() => requestAnimationFrame(() => SplashScreen.hide())} />
      </Animated.View>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: insets.top, paddingBottom: insets.bottom, paddingHorizontal: 24 }}>
        <View onLayout={settle} style={{ width: '100%', maxWidth: 345, gap: 18 }}>
          <View ref={slot} style={{ alignSelf: 'center', width: REST, height: REST * WORDMARK, marginBottom: 14 }} />
          {said ? (
            <Animated.View style={first}>
              <Alert title={linkError?.title}>{said}</Alert>
            </Animated.View>
          ) : null}
          {note && !said ? (
            <Animated.View style={first}>
              <Txt accessibilityLiveRegion="polite" style={[type(16, 22, 500, look().text), { textAlign: 'center' }]}>{note}</Txt>
            </Animated.View>
          ) : null}
          {!session ? (
            <>
              {open.includes('passkey') ? (
                <Animated.View testID="welcome-passkey" style={first}>
                  <Button label={W.welcome.passkey} description={{ id: 'passkey-hint', text: W.welcome.passkeyHint }} onPress={passkey} held={held} />
                </Animated.View>
              ) : null}
              {open.includes('digitalId') ? (
                <Animated.View testID="welcome-digital-id" style={[{ gap: 14 }, second]}>
                  {open.includes('passkey') ? <Or /> : null}
                  <Button outline={open.includes('passkey')} label={W.welcome.digitalId} description={{ id: 'digital-id-hint', text: wallet.id === 'apple' ? W.welcome.digitalIdApple : W.welcome.digitalIdGoogle }} onPress={() => ask('digitalId')} held={held} />
                  {on('passportChip') ? (
                    <View testID="welcome-passport">
                      <Button outline label={W.welcome.orPassport} onPress={() => ask('passport')} held={held} />
                    </View>
                  ) : null}
                  {coldState === 'no_id' ? <Button outline label={fill(W.welcome.addId, wallet.name)} onPress={() => Linking.openURL(wallet.help)} /> : null}
                  <Txt nativeID="digital-id-hint" style={[type(14, 19, 500, look().quiet), { textAlign: 'center' }]}>{W.welcome.explainer}</Txt>
                </Animated.View>
              ) : null}
              {open.includes('emailSignIn') ? (
                <Animated.View testID="welcome-sign-in" style={[{ gap: 18 }, first]}>
                  {open.length > 1 ? <Or /> : null}
                  <Button outline={open.length > 1} label={W.welcome.signIn} onPress={() => enter(EMAIL.signIn)} held={held} />
                </Animated.View>
              ) : null}
              {open.includes('emailSignUp') ? (
                <Animated.View testID="welcome-create" style={[{ gap: 18 }, second]}>
                  <Or />
                  <Button outline label={W.welcome.create} onPress={() => enter(EMAIL.signUp)} held={held} />
                </Animated.View>
              ) : null}
              {!open.length ? (
                <Animated.View testID="welcome-scan" style={second}>
                  <Button label={W.welcome.website} onPress={() => (server ? website() : setNote(W.welcome.noServer))} held={held} />
                </Animated.View>
              ) : null}
            </>
          ) : (
            <>
              {state === 'ready' ? (
                <Animated.View testID="welcome-actions" style={[{ gap: 18 }, first]}>
                  <WalletButton wallet={wallet} disabled={off} onPress={verify} held={held} />
                  {session.chip ? <Or /> : null}
                </Animated.View>
              ) : null}
              {session.chip ? (
                <Animated.View testID="welcome-scan" style={second}>
                  <Button outline={state === 'ready'} label={W.passport.scan} description={session.hint && caption ? { id: 'account-hint', text: caption } : undefined} disabled={off} onPress={scan} held={held} />
                </Animated.View>
              ) : null}
              {inPerson ? (
                <Animated.View testID="welcome-in-person" style={third}>
                  <Tap accessibilityRole="link" accessibilityLabel={W.welcome.inPerson} hitSlop={8} onPress={() => enter(inPerson)} style={{ alignSelf: 'center', paddingVertical: 6 }}>
                    <Txt style={[type(16, 22, 600, look().title), { textDecorationLine: 'underline' }]}>{W.welcome.inPerson}</Txt>
                  </Tap>
                </Animated.View>
              ) : null}
              {state === 'no_id' ? (
                <Animated.View testID="welcome-add" style={[{ gap: 18 }, second]}>
                  {session.chip ? <Or /> : null}
                  <Button outline label={fill(W.welcome.addId, wallet.name)} onPress={() => Linking.openURL(wallet.help)} />
                </Animated.View>
              ) : null}
            </>
          )}
          {!uuid && on('benefitFinder') ? (
            <Animated.View testID="welcome-benefits" style={third}>
              <Tap accessibilityRole="link" accessibilityLabel={`${B.entryLong}. ${B.noAccount}`} onPress={benefits}>
                <View style={{ minHeight: 64, borderRadius: 18, borderWidth: 1.5, borderColor: look().line, backgroundColor: look().sheet, boxShadow: `0px 0px 0px 1px ${look().rim}, ${look().lift}`, paddingHorizontal: 18, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Txt style={type(17, 22, 700, look().title)}>{B.entryLong}</Txt>
                    <Txt style={type(14, 19, 500, look().text)}>{B.noAccount}</Txt>
                  </View>
                  <Txt style={type(22, 26, 600, look().quiet)}>›</Txt>
                </View>
              </Tap>
            </Animated.View>
          ) : null}
        </View>
      </View>
      <Animated.View style={[{ position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', gap: 6, paddingHorizontal: 24, paddingBottom: Math.max(insets.bottom, 14) + 10 }, last]}>
        <View testID="welcome-provided" style={{ alignItems: 'center', gap: 2 }}>
          <Txt style={[type(12, 17, 500, look().quiet), { textAlign: 'center' }]}>{W.welcome.provided}</Txt>
          <Tap accessibilityRole="link" accessibilityLabel={W.welcome.about} hitSlop={8} onPress={() => Linking.openURL(ABOUT_URL)} style={{ minHeight: 32, justifyContent: 'center' }}>
            <Txt style={[type(12, 17, 600, look().title), { textDecorationLine: 'underline', textAlign: 'center' }]}>{W.welcome.about}</Txt>
          </Tap>
        </View>
        {switchable ? <SampleHint platform={platform} acting={acting} onPress={() => setChoosing(true)} /> : null}
        {caption ? <Txt nativeID="account-hint" style={[type(13, 18, 500, look().quiet), { textAlign: 'center' }]}>{caption}</Txt> : null}
      </Animated.View>
      {choosing ? (
        <Samples
          platform={platform}
          acting={acting}
          onClose={() => setChoosing(false)}
          onChoose={(sample) => {
            setPlatform(sample.platform);
            setActing(sample.acting);
            setColdState(null);
            setNote(null);
            setChoosing(false);
          }}
        />
      ) : null}
    </View>
  );
}
