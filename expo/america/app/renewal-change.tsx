import { Redirect } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Radio } from '../../src/components/controls';
import { Button } from '../../src/components/glass';
import { Screen } from '../../src/components/screen';
import { Heading, Intro, Note, Row, Sheet } from '../../src/components/ui';
import { INCOME_CHANGES, type IncomeChange } from '../../src/data';
import { closeFlow } from '../../src/navigation';
import { reportChange, useReview } from '../../src/store';

const KINDS = Object.keys(INCOME_CHANGES) as IncomeChange[];

export default function RenewalChange() {
  const found = useReview();
  const [choice, setChoice] = useState<IncomeChange | null>(found?.renewal.change ?? null);
  const [nudge, setNudge] = useState(0);
  if (!found || found.renewal.status === 'renewed' || found.renewal.status === 'follow') return <Redirect href="/benefits" />;
  const reported = found.renewal.change;
  const save = (change: IncomeChange | null) => {
    reportChange(change);
    closeFlow('/renewal');
  };
  return (
    <Screen
      title="What changed?"
      nav="close"
      nudge={nudge}
      lead={choice ? 'DWS asks one follow-up. Coverage continues.' : 'Choose what changed about your income.'}
      actions={
        <>
          <Button primary label="Add to my review" disabled={!choice} onDisabledPress={() => setNudge((n) => n + 1)} onPress={() => save(choice)} sound="select" />
          {reported ? <Button label="Nothing changed" onPress={() => save(null)} sound="back" /> : null}
        </>
      }>
      <Intro>{`DWS has ${found.review.pay} from ${found.review.employer}. Tell DWS what is different. There is nothing to type.`}</Intro>
      <Heading>Your income</Heading>
      <Sheet>
        <View accessibilityRole="radiogroup" accessibilityLabel="What changed">
          {KINDS.map((kind, i) => (
            <Row
              key={kind}
              first={i === 0}
              minHeight={62}
              title={INCOME_CHANGES[kind].title}
              sub={`DWS will ask for: ${INCOME_CHANGES[kind].ask.toLowerCase()}`}
              checked={choice === kind}
              tabStop={choice ? choice === kind : i === 0}
              right={<Radio on={choice === kind} />}
              onPress={() => setChoice(kind)}
              sound="select"
              hap="select"
            />
          ))}
        </View>
      </Sheet>
      <Note>{`After you approve, DWS asks you for that one thing by mail and in myCase. Your children stay covered through ${found.review.followUp.covered} while DWS checks it.`}</Note>
    </Screen>
  );
}
