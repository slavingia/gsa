import { FullCard } from '../../src/components/cards';
import { CardTile } from '../../src/components/faces/tile';
import { Button } from '../../src/components/glass';
import { Screen } from '../../src/components/screen';
import { Heading, Row, Sheet, Status } from '../../src/components/ui';
import { leaveVerified } from '../../src/navigation';
import { useSenderWords } from '../../src/components/portal/sender';

export default function ItinDone() {
  const sender = useSenderWords();
  return (
    <Screen
      title="You are verified"
      nav="close"
      lead="Verified once. Any agency can rely on it."
      card={<FullCard design="person" stamp delay={120} arrive="drop" />}
      actions={<Button primary label={sender.back} onPress={leaveVerified} sound="back" />}>
      <Heading mt={20}>In your wallet now</Heading>
      <Sheet>
        <Row first left={<CardTile id="itin" />} title="Taxpayer ID" sub="ITIN · from the IRS" right={<Status>Added</Status>} />
      </Sheet>
    </Screen>
  );
}
