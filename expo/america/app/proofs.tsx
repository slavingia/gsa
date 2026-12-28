import { router } from 'expo-router';

import { Screen } from '../../src/components/screen';
import { chevron, Heading, Intro, Note, Row, Sheet, Status } from '../../src/components/ui';
import { useShort } from '../../src/frame';
import { useWallet } from '../../src/store';
import { C } from '../../src/theme';
import { sampleMark } from '../../src/verifier/channel';
import { AGENCIES, agencyOrder, attributeKey, type AgencyId } from '../../src/verifier/facts';
import { attributesFrom, useRecords, useStandings } from '../../src/verifier/mine';
import { readNeed } from '../../src/verifier/need';
import { OFFICES } from '../../src/verifier/programs';
import { AgencyMark } from '../../src/verifier/receipt';

const ORDER = { met: 0, missing: 1, unmet: 2 };

export default function Proofs() {
  const { facts, errand } = useWallet();
  const records = useRecords();
  const short = useShort();
  const asked = readNeed(errand?.need);
  const standings = useStandings().slice().sort((a, b) => ORDER[a.standing.state] - ORDER[b.standing.state]);
  const met = standings.filter((s) => s.standing.state === 'met').length;
  const source = (agency: AgencyId, first: boolean, tall?: boolean) => {
    const a = AGENCIES[agency];
    const added = facts.includes(agency);
    const count = records ? attributesFrom(agency).filter((f) => records.attributes[attributeKey(f)]).length : 0;
    const sub = !added ? a.holds : count ? `${count} facts · Expires ${a.expires}` : `${a.name} has no record for you`;
    return (
      <Row key={agency} first={first} minHeight={tall ? 76 : 64} left={<AgencyMark agency={agency} size={tall ? 44 : 38} />} title={a.title} sub={sub}
        label={`${a.title}. ${sub}. ${added ? 'Added' : 'Add'}`}
        right={added ? (count ? <Status>Added</Status> : <Status color={C.ink2}>No record</Status>) : <Status color={C.blue}>Add</Status>}
        onPress={() => router.push({ pathname: '/proof-source', params: { agency } })} />
    );
  };
  return (
    <Screen title="Your proofs" nav="back" mark={sampleMark} lead={met ? 'Open a program to show one code.' : 'Add proof of income to start.'}>
      <Intro>Facts agencies confirm about you. You show a yes or no, never the record.</Intro>
      {asked.ok && asked.program ? (
        <Sheet mt={short ? 10 : 16}>
          <Row first minHeight={62} title={`Continue: ${asked.program.name}`} sub={`What ${OFFICES[asked.need.office]} asked for`} right={chevron} onPress={() => router.push('/checklist')} />
        </Sheet>
      ) : null}
      <Sheet mt={short ? 10 : 16}>{source('irs', true, true)}</Sheet>
      <Sheet mt={10}>{agencyOrder.slice(1).map((agency, i) => source(agency, i === 0))}</Sheet>
      <Heading>{met ? `You may qualify · ${met}` : 'You may qualify'}</Heading>
      <Sheet>
        {standings.map(({ program, standing }, i) => (
          <Row key={program.id} first={i === 0} minHeight={62} title={program.name} sub={program.what}
            right={standing.state === 'met' ? <Status>Looks met</Status>
              : standing.state === 'missing' ? <Status color={C.blue}>{`Add ${standing.agencies.map((a) => AGENCIES[a as AgencyId].name).join(' or ')}`}</Status>
              : <Status color={C.ink2}>Not met</Status>}
            onPress={() => router.push({ pathname: '/program', params: { id: program.id } })} />
        ))}
      </Sheet>
      <Note>“Looks met” covers only what can be checked here. The office decides.</Note>
      <Sheet mt={12}>
        <Row first minHeight={60} title="Answer someone’s question" sub="Scan their request from your Wallet tab." right={chevron} onPress={() => router.navigate('/')} />
      </Sheet>
    </Screen>
  );
}
