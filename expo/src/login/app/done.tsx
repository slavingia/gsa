import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Platform, View } from 'react-native';

import { feel } from '../../feel';
import { on } from '../../flags';
import { account, leaveFor } from '../account';
import { createPasskey, passkeys } from '../device';
import type { PasskeyOffer } from '../handoff';
import { arrival, finishing, server } from '../session';
import { Booklet } from '../book';
import { Button, Screen } from '../ui';
import { W } from '../words';

export default function Done() {
  const [finished] = useState(finishing);
  const [session] = useState(arrival);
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
  const outcome = finished.outcome;
  if (outcome.verified) {
    const offer = saved !== 'yes' ? offered : null;
    const save = async () => {
      if (!offer || !server || saved === 'busy') return;
      setSaved('busy');
      setFailed(null);
      try {
        const fresh = await server.offer(finished.uuid);
        const made = fresh && (await createPasskey(fresh));
        if (fresh && made && (await server.passkey(finished.uuid, fresh, made, Platform.OS === 'ios' ? W.done.iphone : Platform.OS === 'android' ? W.done.android : W.done.harness))) {
          setSaved('yes');
          feel('success', 'success');
          return;
        }
        if (made) setFailed(W.done.notSaved);
      } catch {
        setFailed(W.done.notSaved);
      }
      setSaved('no');
    };
    const passport = finished.from === 'passport';
    if (finished.cold) {
      const ahead = () => {
        leaveFor('/account');
        router.replace('/page');
      };
      const title = outcome.account === 'new' ? W.done.created : W.done.signedIn;
      const said = saved === 'yes' ? W.done.passkeySaved : offer ? W.done.coldPasskey : W.done.coldLine;
      return (
        <Screen
          harness={Platform.OS === 'web'}
          title={title}
          line={said}
          alert={failed}
          action={
            <View style={{ gap: 14 }}>
              {offer ? <Button label={Platform.OS === 'ios' ? W.done.faceId : W.done.passkey} onPress={save} /> : null}
              <Button outline={!!offer} label={W.done.continue} onPress={ahead} />
            </View>
          }
        >
          <Booklet stamped />
        </Screen>
      );
    }
    const harness = passport && Platform.OS === 'web';
    const booklet = <Booklet stamped />;
    if (onward) {
      return (
        <Screen harness={harness} title={W.done.checked} line={finished.acted ? W.done.acted : W.done.sent} action={<Button label={W.done.onward} onPress={() => router.replace('/page')} />}>
          {booklet}
        </Screen>
      );
    }
    const line = saved === 'yes' ? W.done.passkeyMade : finished.partial ? W.done.partial : finished.acted ? W.done.acted : W.done.sent;
    return (
      <Screen harness={harness} title={W.done.back} line={line} alert={failed} action={offer ? <Button outline label={Platform.OS === 'ios' ? W.done.faceId : W.done.passkey} disabled={saved === 'busy'} onPress={save} /> : null}>
        {booklet}
      </Screen>
    );
  }
  const action = session ? <Button label={W.passport.scan} onPress={() => router.replace('/passport')} /> : <Button label={W.next.website} onPress={() => server && Linking.openURL(server.origin)} />;
  return (
    <Screen title={W.passport.refused} alert={outcome.error} action={action}>
      <Booklet />
    </Screen>
  );
}
