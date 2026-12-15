import { router } from 'expo-router';

import { Button } from '../components/glass';
import { Screen } from '../components/screen';
import { Intro } from '../components/ui';

export default function NotFound() {
  return (
    <Screen title="Not here" actions={<Button primary label="Back to the wallet" onPress={() => router.replace('/')} />}>
      <Intro>We couldn’t find that screen.</Intro>
    </Screen>
  );
}
