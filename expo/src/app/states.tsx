import { router } from 'expo-router';
import { useState } from 'react';

import { CardTile } from '../components/faces/tile';
import { Button } from '../components/glass';
import { Mark } from '../components/marks';
import { Screen } from '../components/screen';
import { chevron, Heading, Intro, Note, Row, Sheet, Status } from '../components/ui';
import { remote } from '../issuance/engine';
import { closeFlow } from '../navigation';
import { useIssued } from '../store';
import { C } from '../theme';

/**
 * Someone who moved from California to Utah. Each issuer puts its own credential in the wallet over the open
 * issuance protocol, and Utah asks to see the first two before it issues the third.
 */
export default function States() {
  const { calid, person, sedi } = useIssued();
  const [nudge, setNudge] = useState(0);
  const ready = calid?.status === 'valid' && !!person;
  const next = !calid ? 'ca' : !person ? 'login' : !sedi ? 'ut' : null;
  const lead = sedi ? 'Utah’s is valid. California’s is canceled.' : ready ? 'Utah can check both, then issue its own.' : 'Each issuer signs its own. One wallet holds them.';
  const label = next === 'ca' ? 'Get your California ID' : next === 'login' ? 'Get your verified person' : next === 'ut' ? 'Get your Utah identity' : 'Done';
  return (
    <Screen
      title="Moving to Utah"
      nav="close"
      lead={lead}
      nudge={nudge}
      mark={remote ? 'Speaking to a running issuer' : undefined}
      actions={<Button primary label={label} sound={next ? 'tap' : 'cardIn'} onPress={() => (next ? router.push(`/issue?from=${next}`) : closeFlow())} />}>
      <Intro>You had a California ID card. Now you live in Lehi. Each issuer sends its own card to this wallet.</Intro>
      <Heading mt={16}>Before the move</Heading>
      <Sheet>
        <Row
          first
          minHeight={66}
          left={<CardTile id="calid" />}
          title="California ID card"
          sub={calid ? (calid.status === 'canceled' ? 'Canceled when Utah issued yours' : 'From California DMV · not a license') : 'From California DMV · not a license'}
          right={calid ? <Status color={calid.status === 'canceled' ? C.ink2 : C.green}>{calid.status === 'canceled' ? 'Canceled' : 'In wallet'}</Status> : chevron}
          onPress={() => router.push(calid ? '/calid' : '/issue?from=ca')}
        />
        <Row
          minHeight={66}
          left={<Mark name="login" size={40} />}
          title="Verified person"
          sub="From Login.gov · your name and address"
          right={person ? <Status>In wallet</Status> : chevron}
          onPress={() => router.push(person ? '/person' : '/issue?from=login')}
        />
      </Sheet>
      <Heading mt={16}>After the move</Heading>
      <Sheet>
        <Row
          first
          minHeight={66}
          left={<CardTile id="sedi" />}
          title="Utah digital identity"
          sub={sedi ? 'From the State of Utah' : ready ? 'Utah checks the two above first' : 'Needs the two above'}
          right={sedi ? <Status>In wallet</Status> : chevron}
          onPress={() => (sedi ? router.push('/sedi') : ready ? router.push('/issue?from=ut') : setNudge((n) => n + 1))}
        />
      </Sheet>
      <Note>{remote ? 'These issuers are a reference server standing in for each agency. No state or agency takes part.' : 'The issuers are stand-ins built into this page. The messages between them and this wallet are the real protocol. No state or agency takes part.'}</Note>
    </Screen>
  );
}
