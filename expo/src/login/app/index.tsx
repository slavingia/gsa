import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import Animated, { Easing, Extrapolation, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Tap } from '../../components/motion';
import { Txt } from '../../components/ui';
import { feel } from '../../feel';
import { on } from '../../flags';
import { useFrame } from '../../frame';
import { C, type } from '../../theme';
import { here, present, ready, switchable } from '../device';
import { PARAM, reference } from '../handoff';
import { Seals, Wordmark, WORDMARK } from '../marks';
import { arrive, carry, server, type Arrival } from '../session';
import { Alert, Button, Denim } from '../ui';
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

export default function Start() {
  const insets = useSafeAreaInsets();
  const frame = useFrame();
  const still = useReducedMotion();
  const params = useLocalSearchParams();
  const uuid = reference(params[PARAM] as string | string[] | undefined);
  const [session, setSession] = useState<Arrival | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [checking, setChecking] = useState(!!uuid && !!server);
  const [platform, setPlatform] = useState<'ios' | 'android'>('ios');
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<{ key: string; yes: boolean } | null>(null);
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

  const wallet = here(platform);
  const key = `${session?.nonce ?? ''}:${wallet.id}`;
  useEffect(() => {
    if (!session || !on('walletId')) return;
    let live = true;
    ready(wallet, session.wallets).then((yes) => live && setAnswer({ key, yes }));
    return () => {
      live = false;
    };
  }, [session, wallet, key]);
  const can = answer?.key === key && answer.yes;
  const offered = wallet.id === 'apple' ? can : true;

  const website = () => {
    if (server) Linking.openURL(server.origin);
  };
  const scan = () => {
    if (!session) return website();
    carry(null);
    router.push('/passport');
  };
  const verify = async () => {
    if (!session) return website();
    setBusy(true);
    if (can) {
      try {
        carry({ presentation: await present(wallet, session.wallets, session.nonce), added: wallet.added, acted: wallet.acted });
        feel('success', 'success');
      } catch {
        carry({ unavailable: 'Nothing was shared from your wallet.' });
      }
    } else {
      carry({ unavailable: `${wallet.name} isn’t available yet.` });
    }
    setBusy(false);
    router.push('/passport');
  };

  const material = useAnimatedStyle(() => ({ opacity: content.value }));
  const mark = useAnimatedStyle(() => ({
    transform: [{ translateX: dx.value * progress.value }, { translateY: dy.value * progress.value }, { scale: interpolate(progress.value, [0, 1], [LAUNCH / REST, 1]) }],
  }));
  const first = usePart(content, 0);
  const second = usePart(content, 1);
  const third = usePart(content, 2);
  const last = usePart(content, 3);

  const off = !server || checking || busy;
  const said = !server ? 'This build has no server set.' : failed;
  const rule = { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.28)' };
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
          {offered ? (
            <Animated.View testID="welcome-actions" style={[{ gap: 18 }, first]}>
              <WalletButton wallet={wallet} disabled={off} onPress={verify} />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={rule} />
                <Txt style={type(14, 18, 500, 'rgba(255,255,255,0.8)')}>or</Txt>
                <View style={rule} />
              </View>
            </Animated.View>
          ) : null}
          <Animated.View testID="welcome-scan" style={second}>
            <Button outline={offered} label="Scan your passport" disabled={off} onPress={scan} />
          </Animated.View>
          <Animated.View style={[{ marginTop: 10 }, third]}>
            <Seals />
          </Animated.View>
        </View>
      </View>
      <Animated.View style={[{ position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', gap: 6, paddingHorizontal: 24, paddingBottom: Math.max(insets.bottom, 14) + 10 }, last]}>
        {server && !session && !checking ? <Txt style={type(13, 18, 500, 'rgba(255,255,255,0.8)')}>Start on the website</Txt> : null}
        {switchable ? (
          <View accessibilityRole="radiogroup" accessibilityLabel="Browser harness: which phone to act" style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Txt style={type(12, 16, 500, 'rgba(255,255,255,0.6)')}>Browser harness</Txt>
            {(['ios', 'android'] as const).map((value) => (
              <Tap key={value} accessibilityRole="radio" accessibilityLabel={value === 'ios' ? 'iPhone' : 'Android'} accessibilityState={{ checked: platform === value }} onPress={() => setPlatform(value)} style={{ minHeight: 28, paddingHorizontal: 8, justifyContent: 'center' }}>
                <Txt style={[type(12, 16, 700, platform === value ? '#FFFFFF' : 'rgba(255,255,255,0.6)'), { textDecorationLine: platform === value ? 'underline' : 'none' }]}>{value === 'ios' ? 'iPhone' : 'Android'}</Txt>
              </Tap>
            ))}
          </View>
        ) : null}
      </Animated.View>
      <Animated.View testID="launch-mark" style={[{ position: 'absolute', left: size.width / 2 - REST / 2, top: size.height / 2 - (REST * WORDMARK) / 2, pointerEvents: 'none' }, mark]}>
        <Wordmark width={REST} />
      </Animated.View>
    </View>
  );
}
