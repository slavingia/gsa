import { FullCard } from '../components/cards';
import { CardTile } from '../components/faces/tile';
import { Button } from '../components/glass';
import { Screen } from '../components/screen';
import { Heading, Row, Sheet, Status } from '../components/ui';
import { closeFlow } from '../navigation';

export default function ItinDone() {
  return (
    <Screen
      title="You are verified"
      nav="close"
      lead="Verified once. Any agency can rely on it."
      card={<FullCard design="person" stamp delay={120} arrive="drop" />}
      actions={<Button primary label="Return to the IRS" onPress={closeFlow} sound="back" />}>
      <Heading mt={20}>In your wallet now</Heading>
      <Sheet>
        <Row first left={<CardTile id="itin" />} title="Taxpayer ID" sub="ITIN · from the IRS" right={<Status>Added</Status>} />
      </Sheet>
    </Screen>
  );
}
