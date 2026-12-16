import { router } from 'expo-router';

import { Seals } from '../marks';
import { Button, Screen } from '../ui';

export default function NotFound() {
  return (
    <Screen title="Not here" action={<Button label="Back to the start" onPress={() => router.replace('/')} />}>
      <Seals />
    </Screen>
  );
}
