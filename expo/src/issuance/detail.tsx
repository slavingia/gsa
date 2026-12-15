import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';

import { CredentialCard } from '../components/credential';
import { Button } from '../components/glass';
import { Screen } from '../components/screen';
import { Heading, IconTile, Note, Row, Sheet, Status } from '../components/ui';
import { closeFlow } from '../navigation';
import { sawCard, useIssued } from '../store';
import { C } from '../theme';
import { facts, recheck, remote, say } from './engine';

const WHEN = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
const DAY = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

const COPY = {
  calid: {
    title: 'California ID card',
    issuer: 'California DMV',
    holds: 'Name, date of birth, photo, address, card number',
    kind: 'ISO mobile document',
    kindSub: 'The license document type, with no driving privileges',
    valid: 'California’s signed list says it is valid.',
    canceled: 'Utah issued yours, and California canceled this.',
  },
  sedi: {
    title: 'Utah digital identity',
    issuer: 'State of Utah',
    holds: 'Name, date of birth, photo, Utah address, age',
    kind: 'SD-JWT credential',
    kindSub: 'You can show one fact, such as age, without the rest',
    valid: 'Utah’s signed list says it is valid.',
    canceled: 'Utah’s signed list says it is canceled.',
  },
};

/** A state credential this wallet received over the issuance protocol, and what its issuer says about it now. */
export function IssuedDetail({ id }: { id: 'calid' | 'sedi' }) {
  const held = useIssued()[id];
  const [checking, setChecking] = useState(false);
  const [problem, setProblem] = useState('');
  useEffect(() => sawCard(id), [id]);
  if (!held) return <Redirect href="/states" />;
  const copy = COPY[id];
  const found = facts(id);
  const canceled = held.status === 'canceled';
  const check = () => {
    setChecking(true);
    setProblem('');
    recheck(id)
      .catch((error) => setProblem(say(error)))
      .finally(() => setChecking(false));
  };
  return (
    <Screen
      title={copy.title}
      nav="back"
      backSound="cardIn"
      card={<CredentialCard id={id} compact />}
      lead={problem || (canceled ? copy.canceled : copy.valid)}
      mark={remote ? 'Read from a running issuer' : undefined}
      actions={
        <>
          <Button primary label="Done" sound="cardIn" onPress={() => closeFlow('/states')} />
          <Button label="Check again" busy={checking} onPress={check} />
        </>
      }>
      <Heading mt={16}>Status</Heading>
      <Sheet>
        <Row
          first
          minHeight={62}
          left={<IconTile name={canceled ? 'info' : 'check'} />}
          title={canceled ? 'Canceled by its issuer' : 'Valid'}
          sub={`Checked at ${WHEN.format(held.checkedAt)} · ${canceled ? 'keep it for your records' : `this copy is good to ${DAY.format(held.expires)}`}`}
          right={<Status color={canceled ? C.ink2 : C.green}>{canceled ? 'Canceled' : 'Valid'}</Status>}
        />
      </Sheet>
      <Heading mt={16}>How it got here</Heading>
      <Sheet>
        <Row first minHeight={62} left={<IconTile name="building" />} title={`Issued by ${copy.issuer}`} sub={copy.holds} />
        <Row minHeight={62} left={<IconTile name="doc" />} title={copy.kind} sub={copy.kindSub} />
        <Row minHeight={62} left={<IconTile name="lock" />} title="Tied to a key on this device" sub={found ? `Signed by “${held.signer}”` : 'Signed by its issuer'} />
      </Sheet>
      <Note>
        {id === 'calid'
          ? 'When someone moves, the new state checks with the old one. Here two stand-in issuers do that directly. No state takes part.'
          : 'Utah’s law lets you choose a wallet that meets the state’s rules. This card came from a stand-in issuer. Utah does not take part.'}
      </Note>
    </Screen>
  );
}
