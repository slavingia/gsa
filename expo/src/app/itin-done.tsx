import { router } from 'expo-router';

import { FullCard } from '../components/cards';
import { Button } from '../components/glass';
import { Screen } from '../components/screen';
import { chevron, Heading, IconTile, MiniCard, Row, Sheet, Status } from '../components/ui';
import { CARDS } from '../data';
import { useAsks, usePersona } from '../store';
import { C } from '../theme';

/** Verified. The same card everyone else holds, and a taxpayer card from the IRS in the pocket. */
export default function ItinDone() {
  const person = usePersona();
  const ask = useAsks().find((a) => a.id === 'irs');
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  return (
    <Screen
      title="You are verified"
      nav="close"
      lead="Verified once. Any agency can rely on it."
      card={<FullCard stamp delay={120} arrive="drop" bg={C.cardWhite} ink stripe title="Verified person" label="Name" value={person.name} labelColor={C.ink2} fields={[['Assurance', 'IAL2'], ['Issued by', 'GSA'], ['Valid thru', '12 / 2031']]} />}
      actions={
        ask ? (
          <>
            <Button primary label="Answer the IRS" onPress={() => router.replace('/irs')} />
            <Button label="Done" onPress={close} sound="back" />
          </>
        ) : (
          <Button primary label="Done" onPress={close} sound="back" />
        )
      }>
      <Heading mt={20}>In your wallet now</Heading>
      <Sheet>
        <Row first left={<MiniCard icon="calc" bg={CARDS.itin.bg} />} title="Taxpayer ID" sub="ITIN · from the IRS" right={<Status>Added</Status>} />
        {ask ? <Row minHeight={62} left={<IconTile name={ask.icon} />} title={ask.title} sub="Waiting for your answer." right={chevron} onPress={() => router.replace('/irs')} /> : null}
      </Sheet>
    </Screen>
  );
}
