import { Redirect, useLocalSearchParams } from 'expo-router';

import { CredentialCard } from '../components/credential';
import { Button } from '../components/glass';
import { Screen } from '../components/screen';
import { Heading, Note, Row, Sheet, Status } from '../components/ui';
import { closeFlow } from '../navigation';
import { useAnswer, usePersona, useWallet } from '../store';
import { C } from '../theme';

export default function FamilyRecord() {
  const { child, record } = useLocalSearchParams<{ child?: string; record?: string }>();
  const { children } = useWallet();
  const parent = usePersona();
  const claimed = useAnswer('claim') === 'Shared';
  const holder = typeof child === 'string' && /^\d+$/.test(child) ? children[Number(child)] : undefined;
  const account = record === 'account';
  if (!holder || (!account && record !== 'card')) return <Redirect href="/family" />;
  const managed = holder.trump === 'active' || (holder.trump === 'claim' && claimed);
  if (account && !managed) return <Redirect href="/family" />;
  return (
    <Screen
      title={`${holder.first}’s ${account ? 'account' : 'card'}`}
      nav="back"
      backSound="cardIn"
      card={<CredentialCard id={account ? 'account' : 'ssn'} child={holder.name} />}
      lead="Opening this card shares nothing."
      actions={<Button primary label="Done" sound="cardIn" onPress={() => closeFlow('/family')} />}>
      <Heading>{account ? 'Who can manage it' : 'Who holds it'}</Heading>
      <Sheet>
        <Row first title={parent.name} sub={`${holder.first}’s parent · Family`} right={<Status>{account ? 'Active' : 'Verified'}</Status>} />
        {account ? (
          <Row title="Treasury" sub="Confirmed your authority to manage this account" />
        ) : (
          <Row title="Social Security number" sub="Held by Social Security" right={<Status color={C.ink2}>Hidden</Status>} />
        )}
      </Sheet>
      <Note>{account
        ? `This card shows you can act for ${holder.first}. The balance and account number stay private.`
        : `If an agency needs ${holder.first}’s number, you can review the request before Social Security shares it.`}</Note>
    </Screen>
  );
}
