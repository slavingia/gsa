import { Redirect, router } from 'expo-router';

import { Button } from '../components/glass';
import { Screen } from '../components/screen';
import { chevron, Heading, IconTile, Intro, Row, Sheet, Status } from '../components/ui';
import { closeFlow } from '../navigation';
import { useWallet } from '../store';
import { C } from '../theme';

export default function CensusLimit() {
  if (!useWallet().copies.census) return <Redirect href="/records" />;
  return (
    <Screen title="Not allowed" nav="back" lead="Nothing was requested or shared."
      actions={<Button primary label="Done" onPress={closeFlow} sound="back" />}>
      <Intro>Could you let the IRS inspect your household’s census answers to verify an address?</Intro>
      <Heading>Confidential household answers</Heading>
      <Sheet>
        <Row first left={<IconTile name="lock" />} title="Census Bureau to IRS" sub="Address check" right={<Status color={C.ink2}>Blocked</Status>} />
        <Row title="Title 13, section 9" sub="The law bars this use of confidential census reports. Your approval can’t open them to an IRS check." />
      </Sheet>
      <Heading>What you can get</Heading>
      <Sheet><Row first title="Your own age search" sub="You can direct a limited transcript to an agency. That doesn’t give it access to your household’s answers." /></Sheet>
      <Sheet mt={12}>
        <Row first title="Use a mailing address instead" sub="Review your Postal Service record." right={chevron}
          onPress={() => router.replace({ pathname: '/record', params: { id: 'usps' } })} />
      </Sheet>
    </Screen>
  );
}
