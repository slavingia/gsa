import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Fragment } from 'react';

import { useAnswers } from '../../src/benefits/answers';
import { EVENTS, isEvent, sorted } from '../../src/benefits/finder';
import { AgencyTile } from '../../src/benefits/parts';
import { Screen } from '../../src/components/screen';
import { chevron, Heading, IconTile, Note, Row, Sheet } from '../../src/components/ui';

/** One list across agencies: what fits, what is still open, and what an answer ruled out. */
export default function BenefitResults() {
  const { event } = useLocalSearchParams<{ event?: string }>();
  const { answers } = useAnswers();
  if (!isEvent(event)) return <Redirect href="/benefits" />;
  const lists = sorted(event, answers, new Date());
  const groups = [
    { title: 'You may be eligible', rows: lists.yes, sub: () => 'You meet every requirement listed' },
    { title: 'Answer more to find out', rows: lists.maybe, sub: (met: number, of: number) => `You meet ${met} of ${of} so far` },
    { title: 'Probably not for you', rows: lists.no, sub: () => 'One of your answers rules it out' },
  ];
  return (
    <Screen title="Benefits" nav="back" lead={EVENTS[event].title} scrollLabel="Benefits">
      {groups.map((g) => (
        <Fragment key={g.title}>
          <Heading>{`${g.title} · ${g.rows.length}`}</Heading>
          <Sheet>
            {g.rows.length === 0 ? <Row first minHeight={60} left={<IconTile name="check" />} title="None yet" sub="Your answers decide what appears here." /> : null}
            {g.rows.map((r, i) => (
              <Row
                key={r.benefit.id}
                first={i === 0}
                minHeight={64}
                left={<AgencyTile agency={r.benefit.agency} />}
                title={r.benefit.title}
                sub={`${r.benefit.agency} · ${g.sub(r.met, r.of)}`}
                right={chevron}
                onPress={() => router.push(`/benefit?id=${r.benefit.id}`)}
              />
            ))}
          </Sheet>
        </Fragment>
      ))}
      <Note>This is a guide, not a decision. The agency that runs a benefit decides who is eligible, and it may ask for more.</Note>
    </Screen>
  );
}
