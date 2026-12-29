import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { Button } from '../../src/components/glass';
import { RequestScreen } from '../../src/components/request';
import { Screen } from '../../src/components/screen';
import { chevron, Heading, IconTile, Intro, Row, Sheet, Status } from '../../src/components/ui';
import { closeFlow } from '../../src/navigation';
import { dismissRecordRequest, useRecordRequests } from '../../src/store';
import { C } from '../../src/theme';

export default function RecordRequest() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const requests = useRecordRequests();
  const [plan] = useState(() => requests.find((entry) => entry.id === id));
  if (!plan) return <Redirect href="/benefits" />;
  if (!plan.blocked) return <RequestScreen plan={plan} />;
  const dismiss = () => {
    dismissRecordRequest(plan.id);
    closeFlow('/forms');
  };
  return (
    <Screen title="Not allowed" nav="close" lead="No access granted. Nothing shared."
      actions={<Button primary label="Dismiss request" onPress={dismiss} sound="back" />}>
      <Intro>The IRS asked the Census Bureau for your household’s answers to check an address.</Intro>
      <Heading>Confidential household answers</Heading>
      <Sheet>
        <Row first left={<IconTile name="lock" />} title="IRS request" sub="Address check" right={<Status color={C.ink2}>Blocked</Status>} />
        <Row title="Why it’s blocked" sub={plan.note} />
      </Sheet>
      <Heading>What you can get</Heading>
      <Sheet>
        <Row first title="Your own age search" sub="You can get a limited transcript about yourself. It leaves out other household answers." right={chevron}
          onPress={() => router.push({ pathname: '/record', params: { id: 'census' } })} />
        <Row title="Your mailing address" sub="See the address on your Postal Service forwarding order." right={chevron}
          onPress={() => router.push({ pathname: '/record', params: { id: 'usps' } })} />
      </Sheet>
    </Screen>
  );
}
