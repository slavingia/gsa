import { router } from 'expo-router';

import { useAnswers } from '../../src/benefits/answers';
import { benefitsFor, EVENT_IDS, EVENTS } from '../../src/benefits/finder';
import { Screen } from '../../src/components/screen';
import { chevron, Heading, Icon, IconTile, Intro, Note, Row, Sheet, type IconName } from '../../src/components/ui';
import { C } from '../../src/theme';

const ICONS: Record<string, IconName> = { 'death-of-a-loved-one': 'heart', disability: 'health', retirement: 'clock' };

/** The benefit finder starts where USA.gov's does: with what happened, not with an agency. */
export default function Benefits() {
  const { facts } = useAnswers();
  return (
    <Screen title="Find benefits" nav="back" lead="Your answers stay on this phone." scrollLabel="Life events">
      <Intro>What have you experienced? Answer once and see the federal benefits you may be eligible for, across agencies.</Intro>
      <Heading>Life events</Heading>
      <Sheet>
        {EVENT_IDS.map((id, i) => (
          <Row key={id} first={i === 0} minHeight={68} left={<IconTile name={ICONS[id]} />} title={EVENTS[id].title} sub={`${benefitsFor(id).length} benefits`} right={chevron} onPress={() => router.push(`/benefit-questions?event=${id}`)} />
        ))}
      </Sheet>
      <Heading>Already answered by your wallet</Heading>
      <Sheet>
        {facts.map((f, i) => (
          <Row key={f.key} first={i === 0} minHeight={56} left={<Icon name="check" size={20} sw={2.4} color={C.green} />} title={f.says} sub={f.from} />
        ))}
      </Sheet>
      <Note>The life events, questions and rules are the ones USA.gov’s benefit finder published. Each agency decides who is eligible. Nothing here is an application.</Note>
    </Screen>
  );
}
