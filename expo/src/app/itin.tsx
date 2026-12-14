import { router } from 'expo-router';

import { Button } from '../components/glass';
import { Screen } from '../components/screen';
import { Heading, IconTile, Intro, Note, Row, Sheet, Status, Txt } from '../components/ui';
import { usePersona, useWallet } from '../store';
import { C, type } from '../theme';

/**
 * The first step of verifying someone who has no Social Security number. Today a check like this stops at the
 * number, because the number is how the records are looked up. Someone who files with an ITIN has a record too:
 * the IRS looked at their passport before it issued one. What that record lacks is a photo, and the chip in the
 * passport carries one that its country has signed. A phone can read that chip, which a web page cannot.
 *
 * A real version would ask for the number, the passport and a selfie. This prototype asks for nothing.
 */
export default function Itin() {
  const person = usePersona();
  const { verified } = useWallet();
  const itin = person.itin;
  const dots = <Txt style={[type(15, 20, 700, C.ink2), { letterSpacing: 1 }]}>{itin?.masked ?? ''}</Txt>;
  return (
    <Screen
      title="Verify without an SSN"
      nav="close"
      lead="Three checks. No Social Security number."
      actions={verified ? <Button label="You are already verified" icon="check" disabled /> : <Button primary label="Agree and start" onPress={() => router.replace('/itin-chip')} sound="send" />}>
      <Intro>The IRS checked your passport when it gave you an ITIN. The wallet builds on that record.</Intro>
      <Heading>What stands in for it</Heading>
      <Sheet>
        <Row first minHeight={62} left={<IconTile name="doc" />} title="Your passport’s chip" sub={`Signed by ${itin?.country ?? 'the country that issued it'}`} right={<Status color={C.ink2}>1</Status>} />
        <Row minHeight={62} left={<IconTile name="person" />} title="Your face" sub="Matched to the photo on the chip" right={<Status color={C.ink2}>2</Status>} />
        <Row minHeight={62} left={<IconTile name="calc" />} title="Your ITIN" sub="The IRS confirms it" right={dots} />
      </Sheet>
      <Note>A real version would ask for these. This prototype has nothing to type and takes no photo.</Note>
      <Heading>Not asked for</Heading>
      <Sheet>
        <Row first minHeight={58} title="A Social Security number" sub="You do not need one to be verified" right={<Status color={C.ink2}>No</Status>} />
        <Row minHeight={58} title="A U.S. credit or phone record" sub="Nothing is looked up about you there" right={<Status color={C.ink2}>No</Status>} />
      </Sheet>
    </Screen>
  );
}
