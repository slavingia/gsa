import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Platform } from 'react-native';

import { feel } from '../../feel';
import { on } from '../../flags';
import { useShort } from '../../frame';
import { account } from '../account';
import { createPasskey, passkeys } from '../device';
import type { PasskeyOffer } from '../handoff';
import { arrival, finishing, server } from '../session';
import { Booklet, Button, Screen } from '../ui';

export default function Done() {
  const [finished] = useState(finishing);
  const [session] = useState(arrival);
  const short = useShort();
  const [saved, setSaved] = useState<'no' | 'busy' | 'yes'>('no');
  const [failed, setFailed] = useState<string | null>(null);
  const [offered, setOffered] = useState<PasskeyOffer | null>(null);
  const [onward] = useState(() => account().resume);
  const wanted = !onward && !!finished?.outcome.verified && on('passkey') && passkeys;
  useEffect(() => {
    if (!wanted || !finished || !server) return;
    let live = true;
    server.offer(finished.uuid).then((offer) => live && setOffered(offer));
    return () => {
      live = false;
    };
  }, [wanted, finished]);
  useEffect(() => {
    if (!finished) router.replace('/');
  }, [finished]);
  if (!finished) return null;
  const size = short ? 170 : 220;
  const outcome = finished.outcome;
  if (outcome.verified) {
    const offer = saved !== 'yes' ? offered : null;
    const save = async () => {
      if (!offer || !server) return;
      setSaved('busy');
      setFailed(null);
      try {
        const fresh = await server.offer(finished.uuid);
        const made = fresh && (await createPasskey(fresh));
        if (fresh && made && (await server.passkey(finished.uuid, fresh, made, Platform.OS === 'ios' ? 'iPhone' : Platform.OS === 'android' ? 'Android phone' : 'Browser harness'))) {
          setSaved('yes');
          feel('success', 'success');
          return;
        }
        if (made) setFailed('The passkey was not saved.');
      } catch {
        setFailed('The passkey was not saved.');
      }
      setSaved('no');
    };
    if (onward) {
      return (
        <Screen title="Document checked" line={finished.acted ? 'Acted. Nothing real was asked.' : 'Sent. Nothing is kept on this phone.'} action={<Button label="Continue" onPress={() => router.replace('/page')} />}>
          <Booklet width={size} progress={1} stamped />
        </Screen>
      );
    }
    const line = saved === 'yes' ? 'Passkey made. Confirm it in your browser.' : finished.partial ? 'The passport was read. Finish there.' : finished.acted ? 'Acted. Nothing real was asked.' : 'Sent. Nothing is kept on this phone.';
    return (
      <Screen title="Return to your browser" line={line} alert={failed} action={offer ? <Button outline label={Platform.OS === 'ios' ? 'Use Face ID next time' : 'Use a passkey next time'} disabled={saved === 'busy'} onPress={save} /> : null}>
        <Booklet width={size} progress={1} stamped />
      </Screen>
    );
  }
  const action = session ? <Button label="Scan your passport" onPress={() => router.replace('/passport')} /> : <Button label="Go to the website" onPress={() => server && Linking.openURL(server.origin)} />;
  return (
    <Screen title="Not accepted" alert={outcome.error} action={action}>
      <Booklet width={size} />
    </Screen>
  );
}
