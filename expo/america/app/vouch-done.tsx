import { Redirect } from 'expo-router';

import { openApp } from '../../src/apps/phone';
import { FullCard } from '../../src/components/cards';
import { CardTile } from '../../src/components/faces/tile';
import { Button } from '../../src/components/glass';
import { Mark } from '../../src/components/marks';
import { Screen } from '../../src/components/screen';
import { chevron, Heading, Note, Row, Sheet, Status } from '../../src/components/ui';
import { leaveVerified } from '../../src/navigation';
import { usePersona, useWallet } from '../../src/store';

/**
 * Where the hand-off from the Trump Accounts app ends: verified on the check Treasury already ran, with the
 * account that came along. The verified account is the same one any agency signs in with.
 */
export default function VouchDone() {
  const { proof } = useWallet();
  const person = usePersona();
  if (proof !== 'treasury') return <Redirect href="/" />;
  const child = person.children.find((c) => c.trump === 'claim');
  return (
    <Screen
      title="You are verified"
      nav="close"
      lead="Treasury’s check counted. No second ID check."
      card={<FullCard design="person" stamp delay={120} arrive="drop" />}
      actions={<Button primary label="Open America" onPress={leaveVerified} sound="back" />}>
      <Heading mt={20}>Added to America</Heading>
      <Sheet>
        <Row first left={<CardTile id="account" />} title="Trump Account" sub={`${child?.name ?? 'Your child'} · you manage it`} right={<Status>Added</Status>} />
      </Sheet>
      <Heading>Where it signs you in</Heading>
      <Sheet>
        <Row first minHeight={60} left={<Mark name="irs" />} title="IRS" sub="Sign in now, with no ID check" right={chevron} onPress={() => openApp('irs')} />
        <Row minHeight={60} left={<Mark name="ssa" />} title="Social Security" sub="Benefits and your statement" />
        <Row minHeight={60} left={<Mark name="va" />} title="Veterans Affairs" sub="Health care, claims and records" />
        <Row minHeight={60} left={<Mark name="state" />} title="State Department" sub="Passport renewal" />
      </Sheet>
      <Note>Verified once. Any agency that offers Login with America can rely on it.</Note>
    </Screen>
  );
}
