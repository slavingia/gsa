import { router } from 'expo-router';

import { Button } from '../components/glass';
import { Screen } from '../components/screen';
import { Heading, IconTile, Intro, Note, Row, Sheet, Status, Txt } from '../components/ui';
import { usePersona, useWallet } from '../store';
import { C, type } from '../theme';

/**
 * The first step of adding a child. A real version would ask for the child's name, date of birth and the last four
 * digits of their Social Security number. This prototype asks for nothing: it shows a sample child instead.
 */
export default function Child() {
  const person = usePersona();
  const { childAdded } = useWallet();
  const child = person.nextChild;
  const dots = <Txt style={[type(17, 22, 700, C.ink2), { letterSpacing: 2 }]}>••••</Txt>;
  return (
    <Screen
      title="About your child"
      nav="close"
      lead="Three agencies are asked. Two must agree."
      actions={childAdded ? <Button label="See your family" onPress={() => router.replace('/family')} /> : <Button primary label="Agree and check records" onPress={() => router.replace('/child-check')} sound="send" />}>
      <Intro>The wallet checks agency records to confirm you are this child’s parent.</Intro>
      <Heading>Sample child</Heading>
      <Sheet>
        <Row first minHeight={60} left={<IconTile name="person" />} title={child.name} sub="Legal name" />
        <Row minHeight={60} left={<IconTile name="doc" />} title={child.born} sub="Date of birth" />
        <Row minHeight={60} left={<IconTile name="id" />} title="Social Security number" sub="Last four digits only" right={dots} />
      </Sheet>
      <Note>A real version would ask you for these. This prototype has nothing to type.</Note>
      <Heading>Your part</Heading>
      <Sheet>
        <Row first minHeight={60} title={person.name} sub="Verified person · asked as the parent" right={<Status>You</Status>} />
      </Sheet>
    </Screen>
  );
}
