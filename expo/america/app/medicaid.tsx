import { Redirect, router } from 'expo-router';

import { CredentialCard } from '../../src/components/credential';
import { Button } from '../../src/components/glass';
import { Mark } from '../../src/components/marks';
import { Screen } from '../../src/components/screen';
import { chevron, Heading, Note, Row, Sheet, Status } from '../../src/components/ui';
import { INCOME_CHANGES } from '../../src/data';
import { closeFlow } from '../../src/navigation';
import { useReview } from '../../src/store';
import { C } from '../../src/theme';

export default function Medicaid() {
  const found = useReview();
  if (!found) return <Redirect href="/support" />;
  const { renewal, review } = found;
  if (renewal.status === 'due' || renewal.status === 'declined') return <Redirect href="/renewal" />;
  const renewed = renewal.status === 'renewed';
  const ask = renewal.change ? INCOME_CHANGES[renewal.change].ask : review.other.ask;
  return (
    <Screen
      title="Utah Medicaid"
      nav="back"
      backSound="cardIn"
      card={<CredentialCard id="medicaid" compact />}
      lead={renewed ? 'DWS can’t look again without asking you.' : `Send it by ${review.followUp.due}. Your children stay covered.`}
      actions={<Button primary label="Done" sound="cardIn" onPress={closeFlow} />}>
      {renewed ? null : (
        <>
          <Heading mt={16}>DWS needs one thing</Heading>
          <Sheet>
            <Row first minHeight={62} title={ask} sub={`Due ${review.followUp.due}`} right={<Status color={C.blue}>Needed</Status>} />
            <Row minHeight={62} title="How to send it" sub="Online, by phone, by mail or in person." right={chevron} onPress={() => router.push('/renewal-ways')} />
          </Sheet>
        </>
      )}
      <Heading mt={16}>{renewed ? 'Covered' : 'Covered while DWS checks'}</Heading>
      <Sheet>
        {renewal.covered.map((name, i) => (
          <Row
            key={name}
            first={i === 0}
            minHeight={58}
            title={name}
            sub={renewed ? `Medicaid · through ${review.through}` : `Medicaid · through ${review.followUp.covered}`}
            right={<Status>{renewed ? 'Renewed' : 'Active'}</Status>}
          />
        ))}
      </Sheet>
      {renewed ? (
        <>
          <Heading mt={16}>More from DWS</Heading>
          <Sheet>
            {renewal.snap ? (
              <Row first minHeight={62} left={<Mark name="dws" size={40} />} title="SNAP review" sub={`Complete · through ${review.snap.through}`} right={<Status>Done</Status>} />
            ) : (
              <Row first minHeight={62} left={<Mark name="dws" size={40} />} title="Use this for SNAP too" sub={`SNAP review due ${review.snap.due}.`} right={chevron} onPress={() => router.push('/snap')} />
            )}
          </Sheet>
        </>
      ) : null}
      <Heading mt={16}>Shared one time</Heading>
      <Sheet>
        <Row first minHeight={58} left={<Mark name="login" size={40} />} title="Your wallet to DWS" sub="Who you are, your household and address" />
        <Row minHeight={58} left={<Mark name="irs" size={40} />} title="IRS to DWS" sub="Wages paid to you in 2026" />
        <Row minHeight={58} left={<Mark name="dws" size={40} />} title="Utah wage records to DWS" sub="Employers and wages on file" />
      </Sheet>
      <Note>This share happened once, today. DWS keeps the facts it used and its decision.</Note>
    </Screen>
  );
}
