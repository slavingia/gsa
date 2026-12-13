import { Redirect, router, useLocalSearchParams } from 'expo-router';

import { Screen } from '../components/screen';
import { chevron, Heading, IconTile, Intro, Note, Row, Sheet } from '../components/ui';
import { isRecordId } from '../records/files';
import { choices, names } from '../records/routes';
import { useWallet } from '../store';

export default function SendRecord() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { files, copies } = useWallet();
  const file = isRecordId(id) && files[id];
  if (!file || file !== copies[id]) return <Redirect href="/records" />;
  const plans = choices(id, files);
  if (!plans.length) return <Redirect href="/records" />;
  return (
    <Screen title="Send a record" nav="back" lead="You choose the fields on the next screen.">
      <Intro>{`Who should receive information from your ${file.short} record?`}</Intro>
      <Heading>Choose a recipient</Heading>
      <Sheet>
        {plans.map((plan, i) => {
          const target = plan.to.join('-');
          return (
            <Row key={target} first={!i} minHeight={76} title={names(plan.to, files)}
              sub={plan.purpose} left={<IconTile name={plan.refusal ? 'id' : 'building'} />} right={chevron}
              onPress={() => router.replace({ pathname: '/review-record', params: { id, target } })} />
          );
        })}
      </Sheet>
      <Note>Agencies use different formats. Some connections would need a new law or an agreement.</Note>
    </Screen>
  );
}
