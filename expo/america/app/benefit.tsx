import { Redirect, useLocalSearchParams } from 'expo-router';
import { Linking } from 'react-native';

import { useAnswers } from '../../src/benefits/answers';
import { benefit, host, meets, ruleLabel, standing } from '../../src/benefits/finder';
import { AgencyTile } from '../../src/benefits/parts';
import { Button } from '../../src/components/glass';
import { Screen } from '../../src/components/screen';
import { Heading, Icon, Intro, Note, Row, Sheet } from '../../src/components/ui';
import { C } from '../../src/theme';

const LEAD = { yes: 'You meet every requirement listed.', maybe: 'Nothing you answered rules this out.', no: 'One of your answers rules this out.' };

/** One benefit: what it is, each requirement beside your answer, and the agency's own page for applying. */
export default function BenefitDetail() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { answers, facts } = useAnswers();
  const b = benefit(id);
  if (!b) return <Redirect href="/benefits" />;
  const now = new Date();
  const where = host(b.link);
  return (
    <Screen
      title={b.title}
      nav="back"
      lead={LEAD[standing(b, answers, now).standing]}
      scrollLabel="Benefit"
      actions={<Button primary icon="export" label={`How to apply at ${where}`} onPress={() => void Linking.openURL(b.link)} />}>
      <Sheet mt={8}>
        <Row first minHeight={60} left={<AgencyTile agency={b.agency} />} title={b.agency} sub="Runs this benefit and decides who is eligible" />
      </Sheet>
      <Intro>{b.summary}</Intro>
      <Heading>Requirements</Heading>
      <Sheet>
        {b.rules.map((rule, i) => {
          const met = meets(rule, answers, now);
          const from = facts.find((f) => f.key === rule.key)?.from;
          return (
            <Row
              key={rule.key}
              first={i === 0}
              minHeight={56}
              left={<Icon name={met === true ? 'check' : met === false ? 'close' : 'info'} size={20} sw={2.4} color={met === true ? C.green : met === false ? C.red : '#718096'} />}
              title={ruleLabel(rule)}
              sub={met === true ? (from ? `Met. ${from} says so.` : 'Met, by your answer') : met === false ? 'Not met, by your answer' : 'Not answered yet'}
            />
          );
        })}
      </Sheet>
      <Note>{`Applying happens at ${where}, not here. This app sends the agency nothing unless you approve a request from it.`}</Note>
    </Screen>
  );
}
