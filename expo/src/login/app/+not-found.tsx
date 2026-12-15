import { router } from 'expo-router';

import { Intro } from '../../components/ui';
import { Button, Page } from '../ui';

export default function NotFound() {
  return (
    <Page title="Not here" actions={<Button primary label="Back to the start" onPress={() => router.replace('/')} />}>
      <Intro>We couldn’t find that screen.</Intro>
    </Page>
  );
}
