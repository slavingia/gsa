import { router, useFocusEffect } from 'expo-router';
import { Fragment, useCallback, useRef, useState } from 'react';

import { CredentialCard } from '../../src/components/credential';
import { FamilyRow } from '../../src/components/family-row';
import { Button } from '../../src/components/glass';
import { Flash } from '../../src/components/motion';
import { Screen } from '../../src/components/screen';
import { chevron, Heading, IconTile, Intro, Row, Sheet, Txt } from '../../src/components/ui';
import { closeFlow } from '../../src/navigation';
import { sawChild, useAnswer, useFamily } from '../../src/store';
import { C, onDenim, type } from '../../src/theme';

const age = (n: number) => <Txt style={[type(13, 18, 400, C.soft), onDenim]}>Age {n}</Txt>;

/**
 * One card for all of a parent's children. Each child's own cards sit inside it: a Social Security card, and
 * for some a Trump Account to claim or manage.
 */
export default function Family() {
  const { person, children, childAdded, childNew } = useFamily();
  const answer = useAnswer('claim');
  const claimed = answer === 'Shared';
  // True only if the account was claimed while this screen was open, so the change can announce itself.
  const before = useRef(claimed);
  const [justClaimed, setJustClaimed] = useState(false);
  useFocusEffect(useCallback(() => {
    setJustClaimed(claimed && !before.current);
    before.current = claimed;
  }, [claimed]));
  // A child added since this card was last looked at is pointed out once, when the card comes back into view.
  const [fresh, setFresh] = useState<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (!childNew) return;
      setFresh(person.nextChild.name);
      sawChild();
    }, [childNew, person]),
  );

  return (
    <Screen
      title="Family"
      nav="back"
      backSound="cardIn"
      card={<CredentialCard id="family" compact />}
      reveal={fresh ? 1 : 0}
      lead={childAdded ? 'Your family is up to date.' : 'At 18, they get their own wallet.'}
      actions={childAdded
        ? <Button primary label="Done" sound="cardIn" onPress={closeFlow} />
        : <Button label="Add a child" icon="plus" onPress={() => router.push('/child')} />}>
      <Intro>One card for all your children.</Intro>
      {children.length === 0 ? (
        <Sheet mt={16}>
          <Row first left={<IconTile name="heart" />} title="No children yet" sub="Add a child and their cards appear here." />
        </Sheet>
      ) : null}
      {children.map((c, index) => (
        <Fragment key={c.name}>
          <Heading right={age(c.age)}>{c.name}</Heading>
          <Sheet>
            <Flash on={fresh === c.name} color="rgba(26,127,71,0.16)" />
            <FamilyRow child={c} index={index} />
            {c.trump ? <FamilyRow child={c} index={index} account fresh={justClaimed && c.trump === 'claim'} /> : null}
          </Sheet>
        </Fragment>
      ))}
      {person.marriage ? (
        <>
          <Heading>Marriage</Heading>
          <Sheet>
            <Row first left={<IconTile name="spouse" />} title={`Married to ${person.marriage.spouse}`} sub={`${person.marriage.clerk} · signed record`} right={chevron} onPress={() => router.push('/marriage')} />
          </Sheet>
        </>
      ) : null}
    </Screen>
  );
}
