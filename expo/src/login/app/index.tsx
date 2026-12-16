import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Tap } from '../../components/motion';
import { Txt } from '../../components/ui';
import { feel } from '../../feel';
import { on } from '../../flags';
import { type } from '../../theme';
import { here, present, ready, switchable } from '../device';
import { PARAM, reference } from '../handoff';
import { Seals, Wordmark } from '../marks';
import { arrive, carry, server, type Arrival } from '../session';
import { Alert, Button, Denim } from '../ui';
import { ServerError } from '../wire';

export default function Start() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();
  const uuid = reference(params[PARAM] as string | string[] | undefined);
  const [session, setSession] = useState<Arrival | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [checking, setChecking] = useState(!!uuid && !!server);
  const [platform, setPlatform] = useState<'ios' | 'android'>('ios');
  const [busy, setBusy] = useState(false);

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
    if (on('walletId') && (await ready(wallet, session.wallets))) {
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

  const off = !server || checking || busy;
  const said = !server ? 'This build has no server set.' : failed;
  return (
    <Denim>
      <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 28 }}>
        <View style={{ marginBottom: 40 }}>
          <Wordmark />
        </View>
        {said ? (
          <View style={{ marginTop: -22, marginBottom: 18 }}>
            <Alert>{said}</Alert>
          </View>
        ) : null}
        <View style={{ gap: 14 }}>
          <Button label={wallet.label} disabled={off} onPress={verify} />
          <Button stitched label="Scan your passport" disabled={off} onPress={scan} />
        </View>
        <View style={{ marginTop: 30 }}>
          <Seals />
        </View>
      </View>
      <View style={{ alignItems: 'center', gap: 8, paddingHorizontal: 28, paddingBottom: Math.max(insets.bottom, 14) + 14, minHeight: 46 }}>
        {server && !session && !checking ? <Txt style={type(13, 18, 500, 'rgba(255,255,255,0.78)')}>Start on the website</Txt> : null}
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
      </View>
    </Denim>
  );
}
