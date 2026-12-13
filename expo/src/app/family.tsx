import { router, useFocusEffect } from 'expo-router';
import { Fragment, useCallback, useState } from 'react';
import { View } from 'react-native';

import { Button } from '../components/glass';
import { Flash, PopIn } from '../components/motion';
import { Screen } from '../components/screen';
import { Heading, IconTile, Intro, MiniCard, Row, Sheet, Status, Txt } from '../components/ui';
import type { Child } from '../data';
import { sawChild, useAnswer, usePersona, useWallet } from '../store';
import { C, onDenim, type } from '../theme';

const age = (n: number) => <Txt style={[type(13, 18, 400, C.soft), onDenim]}>Age {n}</Txt>;

/**
 * One card for all of a parent's children. Each child's own cards sit inside it: a Social Security card, and
 * for some a Trump Account to claim or manage.
 */
export default function Family() {
  const person = usePersona();
  const answer = useAnswer('claim');
  const claimed = answer === 'Shared';
  const { children, childAdded, childNew } = useWallet();
  // True only if the account was claimed while this screen was open, so the change can announce itself.
  const [before] = useState(claimed);
  const justClaimed = claimed && !before;
  // A child added since this card was last looked at is pointed out once, when the card comes back into view.
  const [fresh, setFresh] = useState<string | null>(null);
  const [nudge, setNudge] = useState(0);
  useFocusEffect(
    useCallback(() => {
      if (!childNew) return;
      setFresh(person.nextChild.name);
      sawChild();
    }, [childNew, person]),
  );

  const trump = (c: Child) => {
    if (c.trump === 'active') return <Row left={<MiniCard icon="bank" bg={C.gold} />} title="Trump Account" sub="Treasury · you manage it" right={<Status>Active</Status>} />;
    if (c.trump !== 'claim') return null;
    if (!claimed) return <Row left={<MiniCard icon="bank" bg={C.gold} />} title="Trump Account" sub={answer === 'Declined' ? 'You can still claim this account.' : 'Treasury · $1,000 seed'} right={<Status color={C.blue}>Claim</Status>} onPress={() => router.push('/claim')} />;
    return (
      <View>
        <Flash on={justClaimed} color="rgba(26,127,71,0.16)" />
        <Row
          left={<MiniCard icon="bank" bg={C.gold} />}
          title="Trump Account"
          sub="Treasury · you manage it"
          right={
            justClaimed ? (
              <PopIn delay={380}>
                <Status>Active</Status>
              </PopIn>
            ) : (
              <Status>Active</Status>
            )
          }
        />
      </View>
    );
  };

  return (
    <Screen
      title="Family"
      nav="back"
      backSound="cardIn"
      nudge={nudge}
      reveal={fresh ? 1 : 0}
      lead={childAdded ? 'That is every child in this sample family.' : 'At 18, each child’s cards move to their own wallet.'}
      actions={<Button label="Add a child" icon="plus" disabled={childAdded} onDisabledPress={() => setNudge((n) => n + 1)} onPress={() => router.push('/child')} />}>
      <Intro>One card for all your children. Each child’s own cards sit inside it.</Intro>
      {children.length === 0 ? (
        <Sheet mt={16}>
          <Row first left={<IconTile name="heart" />} title="No children yet" sub="Add a child and their cards appear here." />
        </Sheet>
      ) : null}
      {children.map((c) => (
        <Fragment key={c.name}>
          <Heading right={age(c.age)}>{c.name}</Heading>
          <Sheet>
            <Flash on={fresh === c.name} color="rgba(26,127,71,0.16)" />
            <Row first left={<MiniCard icon="doc" bg={C.ssa} fg="#1B3A6B" />} title="Social Security card" sub="From SSA" right={<Status>Added</Status>} />
            {trump(c)}
          </Sheet>
        </Fragment>
      ))}
    </Screen>
  );
}
