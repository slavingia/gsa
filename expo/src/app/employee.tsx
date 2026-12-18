import { router } from 'expo-router';
import { useEffect } from 'react';

import { CredentialCard } from '../components/credential';
import { DiscloseScreen, type Mode } from '../components/disclose';
import { Button } from '../components/glass';
import { Screen } from '../components/screen';
import { Intro, Note, Row, Sheet, Status } from '../components/ui';
import { closeFlow } from '../navigation';
import { removeFederal, show, useFederal } from '../store';
import { C } from '../theme';

const AGENCY = 'Internal Revenue Service';

/** The credential made from a PIV card: proof that you work for an agency, shown without handing a card over. */
export default function Employee() {
  const { federal } = useFederal();
  const level = federal?.level === 2 ? 'Card and PIN' : 'Card only';
  const on = federal?.on === 'today' ? 'today' : `on ${federal?.on ?? 'December 10'}`;
  useEffect(() => {
    if (!federal) closeFlow();
  }, [federal]);
  if (federal?.withdrawn) {
    const anyway = () => {
      show({ source: 'employee', signed: 'federal', disclose: ['holds_valid_card', 'federal_employee'], what: 'Federal employee', shown: 'Status', by: 'Login.gov', photo: false, facts: [['Federal employee', 'Yes']], kept: 'agency, name' });
      router.push('/present');
    };
    return (
      <Screen
        title="Federal employee"
        card={<CredentialCard id="employee" />}
        nav="back"
        backSound="cardIn"
        lead="A checker would now be told no."
        actions={
          <>
            <Button primary label="Remove this card" onPress={removeFederal} sound="end" />
            <Button label="Show a code anyway" onPress={anyway} />
          </>
        }>
        <Intro>Your agency revoked the PIV card this came from, so this card was withdrawn.</Intro>
        <Sheet mt={12}>
          <Row first minHeight={58} title="PIV card" sub="Revoked by its issuer today" right={<Status color={C.red}>Revoked</Status>} />
          <Row minHeight={58} title="This wallet card" sub="Withdrawn along with it" right={<Status color={C.red}>Withdrawn</Status>} />
        </Sheet>
        <Note>Only your agency can issue a new PIV card. Read the new one to add it here.</Note>
      </Screen>
    );
  }
  const status = { title: 'Federal employee', sub: `Your PIV card was read ${on}`, says: 'Yes' as const };
  const modes: Mode[] = [
    {
      label: 'Status',
      what: 'Federal employee',
      shown: 'Status',
      lead: 'Proof of employment. It won’t unlock a door.',
      rows: [status, { title: 'Your agency', sub: 'Stays in the wallet', says: 'Hidden' }, { title: 'Your name', sub: 'Stays in the wallet', says: 'Hidden' }],
      facts: () => [['Federal employee', 'Yes']],
      kept: 'agency, name, card numbers',
    },
    {
      label: 'Agency',
      what: 'Federal employee',
      shown: 'Status, agency',
      lead: 'Says where you work, not who you are.',
      rows: [status, { title: 'Your agency', sub: AGENCY, says: 'Shown' }, { title: 'Your name', sub: 'Stays in the wallet', says: 'Hidden' }],
      facts: () => [['Federal employee', 'Yes'], ['Agency', AGENCY]],
      kept: 'name, card numbers',
    },
    {
      label: 'Name',
      what: 'Federal employee',
      shown: 'Status, agency, name',
      lead: 'For when they need to know it is you.',
      rows: [status, { title: 'Your agency', sub: AGENCY, says: 'Shown' }, { title: 'Your name', sub: (person) => person.name, says: 'Shown' }, { title: 'How it was checked', sub: level, says: 'Shown' }],
      facts: (person) => [['Federal employee', 'Yes'], ['Agency', AGENCY], ['Name', person.name], ['Checked with', level]],
      kept: 'card numbers',
    },
  ];
  return <DiscloseScreen id="employee" title="Federal employee" by="Login.gov" modes={modes} signed="federal" photo={false} disclose={[['holds_valid_card', 'federal_employee'], ['holds_valid_card', 'federal_employee', 'agency'], ['holds_valid_card', 'federal_employee', 'agency', 'given_name', 'family_name', 'verification']]} />;
}
