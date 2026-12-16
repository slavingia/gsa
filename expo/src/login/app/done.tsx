import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking } from 'react-native';

import { useShort } from '../../frame';
import { arrival, finishing, server } from '../session';
import { Booklet, Button, Screen } from '../ui';

export default function Done() {
  const [finished] = useState(finishing);
  const [session] = useState(arrival);
  const short = useShort();
  useEffect(() => {
    if (!finished) router.replace('/');
  }, [finished]);
  if (!finished) return null;
  const size = short ? 170 : 220;
  if (finished.outcome.verified) {
    return (
      <Screen title="Return to your browser" line={finished.acted ? 'Acted. No wallet was asked.' : 'Sent. Nothing was kept.'}>
        <Booklet width={size} progress={1} stamped />
      </Screen>
    );
  }
  const action = session ? <Button label="Scan your passport" onPress={() => router.replace('/passport')} /> : <Button label="Go to the website" onPress={() => server && Linking.openURL(server.origin)} />;
  return (
    <Screen title="Not accepted" alert={finished.outcome.error} action={action}>
      <Booklet width={size} />
    </Screen>
  );
}
