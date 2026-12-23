import { Redirect } from 'expo-router';

import { FullCard } from '../components/cards';
import { CardTile } from '../components/faces/tile';
import { Button } from '../components/glass';
import { Mark } from '../components/marks';
import { Screen } from '../components/screen';
import { chevron, Heading, Note, Row, Sheet, Status } from '../components/ui';
import { closeFlow } from '../navigation';
import { goToIRS, useFamily, useWallet } from '../store';

/**
 * Where the hand-off from the Trump Accounts app ends: verified on the check Treasury already ran, with the
 * account that came along. The verified account is the same one any agency signs in with, so the IRS row leads
 * to the IRS sign-in, where this person is now let in with no ID check.
 */
export default function VouchDone() {
  const { proof } = useWallet();
  const { children } = useFamily();
  if (proof !== 'treasury') return <Redirect href="/" />;
  const child = children.find((c) => c.trump === 'claim');
  const signIn = () => {
    goToIRS();
    closeFlow();
  };
  return (
    <Screen
      title="You are verified"
      nav="close"
      lead="Treasury’s check counted. No second ID check."
      card={<FullCard design="person" stamp delay={120} arrive="drop" />}
      actions={<Button primary label="Open your wallet" onPress={closeFlow} sound="back" />}>
      <Heading mt={20}>In your wallet now</Heading>
      <Sheet>
        <Row first left={<CardTile id="account" />} title="Trump Account" sub={`${child?.name ?? 'Your child'} · you manage it`} right={<Status>Added</Status>} />
      </Sheet>
      <Heading>Where it signs you in</Heading>
      <Sheet>
        <Row first minHeight={60} left={<Mark name="irs" />} title="IRS" sub="Sign in now, with no ID check" right={chevron} onPress={signIn} />
        <Row minHeight={60} left={<Mark name="ssa" />} title="Social Security" sub="Benefits and your statement" />
        <Row minHeight={60} left={<Mark name="va" />} title="Veterans Affairs" sub="Health care, claims and records" />
        <Row minHeight={60} left={<Mark name="state" />} title="State Department" sub="Passport renewal" />
      </Sheet>
      <Note>Verified once. Any agency that uses Login.gov can rely on it.</Note>
    </Screen>
  );
}
