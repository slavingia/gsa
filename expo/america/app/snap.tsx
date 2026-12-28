import { Redirect } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Answers, useAnswers, type Source } from '../../src/components/checks';
import { Button } from '../../src/components/glass';
import { Mark } from '../../src/components/marks';
import { AccessTerm } from '../../src/components/request';
import { Screen } from '../../src/components/screen';
import { Note, Row, Sheet, Status, Txt } from '../../src/components/ui';
import { feel } from '../../src/feel';
import { useShort } from '../../src/frame';
import { closeFlow } from '../../src/navigation';
import { approveSnap, useReview } from '../../src/store';
import { C, type } from '../../src/theme';

const SOURCES: Source[] = [
  { title: 'Your Medicaid review', sub: 'Identity, household, address, income', left: <Mark name="medicaid" size={40} />, result: 'Reused' },
  { title: 'Utah SNAP', sub: 'DWS Eligibility Services decides', left: <Mark name="dws" size={40} />, result: 'Complete' },
];

export default function Snap() {
  const found = useReview();
  const short = useShort();
  const [open] = useState(found?.renewal.status === 'renewed' && !found.renewal.snap);
  const [started, setStarted] = useState(false);
  const [done, setDone] = useState(false);
  const step = useAnswers(started ? SOURCES.length : 0, {
    onLast: approveSnap,
    onDone() {
      setDone(true);
      feel('success', 'success');
    },
  });
  if (!found) return <Redirect href="/support" />;
  if (!open) return <Redirect href="/medicaid" />;
  const { review } = found;
  return (
    <Screen
      title="SNAP review"
      nav="close"
      lead={done ? `SNAP continues through ${review.snap.through}.` : started ? 'Nothing new is collected.' : 'A one-time share. Using this app is optional.'}
      actions={<Button primary label={done ? 'Done' : started ? 'Asking DWS' : 'Approve for SNAP'} busy={started && !done} onPress={done ? closeFlow : () => setStarted(true)} sound={done ? 'back' : 'send'} />}>
      <Sheet mt={short ? 6 : 16} style={{ paddingHorizontal: 18, paddingTop: short ? 12 : 18, paddingBottom: started ? 14 : 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Mark name="dws" size={48} />
          <View style={{ flex: 1, gap: 2 }}>
            <Txt style={[type(20, 24, 700), { letterSpacing: -0.2 }]}>Utah SNAP review</Txt>
            <Txt style={type(14, 19, 400, C.ink2)}>Department of Workforce Services</Txt>
          </View>
        </View>
        <Txt style={[type(15, 21, 400, '#2A3447'), { paddingTop: short ? 8 : 12, paddingBottom: started ? 0 : short ? 10 : 14 }]}>
          Your SNAP review asks for the same facts you approved for Medicaid today. We can use them again, so you don’t prove them twice.
        </Txt>
        {started ? null : (
          <View style={{ flexDirection: 'row', gap: 12, borderTopWidth: 2, borderStyle: 'dashed', borderColor: '#C3C9D4', paddingVertical: short ? 8 : 14 }}>
            <AccessTerm label="Access" value="One time" />
            <AccessTerm label="Due" value={review.snap.due.split(',')[0]} />
            <AccessTerm label="Logged in" value="Activity" />
          </View>
        )}
      </Sheet>
      {started ? (
        <View style={{ marginTop: 14 }}>
          <Answers sources={SOURCES} step={step} />
        </View>
      ) : (
        <Sheet mt={14}>
          <Row first minHeight={58} title="Who you are, household and address" sub="From your wallet" right={<Status>Verified today</Status>} />
          <Row minHeight={58} title={review.pay} sub={`${review.employer} · IRS and Utah wage records`} right={<Status>Verified today</Status>} />
        </Sheet>
      )}
      <Note>{done ? 'If your yearly SNAP interview is due, DWS will call you to schedule it.' : 'Nothing new is collected. If you’d rather not, DWS still mails your SNAP review form.'}</Note>
    </Screen>
  );
}
