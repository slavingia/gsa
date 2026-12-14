import { router } from 'expo-router';

import { Button } from '../components/glass';
import { RequestScreen } from '../components/request';
import { Screen } from '../components/screen';
import { Heading, IconTile, Intro, Note, Row, Sheet, Status } from '../components/ui';
import { shareIrs, useWallet } from '../store';
import { C } from '../theme';

/**
 * The IRS asks who is opening an online account. It needs a verified person, which is where someone with no
 * Social Security number has been turned away. Before verifying, this screen says what is missing and leads to
 * the way to get it. After, it is a request like any other, and no Social Security number is part of it.
 */
export default function Irs() {
  const { verified } = useWallet();
  if (!verified) {
    return (
      <Screen title="Share request" nav="close" lead="This is where a missing SSN used to end it." actions={<Button primary label="Verify without an SSN" onPress={() => router.replace('/itin')} />}>
        <Intro>IRS Online Account wants to know it is you before it opens your account.</Intro>
        <Heading>It asks for</Heading>
        <Sheet>
          <Row first minHeight={62} left={<IconTile name="id" />} title="Verified person" sub="You are signed in, not verified" right={<Status color={C.blue}>Missing</Status>} />
          <Row minHeight={62} left={<IconTile name="calc" />} title="Taxpayer ID" sub="The IRS has your ITIN on file" right={<Status color={C.ink2}>On file</Status>} />
        </Sheet>
        <Note>You can be verified with your passport and the ITIN record the IRS already holds.</Note>
      </Screen>
    );
  }
  return (
    <RequestScreen
      title="Share request"
      icon="calc"
      who="IRS Online Account"
      ask="Wants to know it is you before opening your account"
      items={[
        { title: 'Verified person', sub: 'From your wallet · IAL2', short: 'verified person' },
        { title: 'Taxpayer ID', sub: 'ITIN · from IRS', short: 'ITIN' },
        { title: 'Name and date of birth', sub: 'From your passport', short: 'name, birth date' },
        { title: 'Current address', sub: 'From your wallet · optional', short: 'address', optional: true, off: true },
      ]}
      foot={[
        ['Access', 'One time'],
        ['Logged as', 'REQ-20261212-03'],
      ]}
      lead="No Social Security number is asked for or sent."
      leadMissing="The IRS needs the first three to open your account."
      approve={(count) => `Approve ${count} items`}
      busyLabel="Asking the agencies"
      doneLead="Your IRS account is open. It is logged in Activity."
      onApproved={(shared) => shareIrs(shared.map((item) => item.short ?? item.title))}
    />
  );
}
