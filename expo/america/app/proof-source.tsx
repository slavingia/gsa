import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Answers, useAnswers, type Source } from '../../src/components/checks';
import { Button } from '../../src/components/glass';
import { Screen } from '../../src/components/screen';
import { Heading, Note, Row, Sheet, Status, Txt } from '../../src/components/ui';
import { feel } from '../../src/feel';
import { useShort } from '../../src/frame';
import { closeFlow } from '../../src/navigation';
import { addFacts, useWallet } from '../../src/store';
import { C, type } from '../../src/theme';
import { UNLOCK } from '../../src/unlock';
import { sampleMark } from '../../src/verifier/channel';
import { AGENCIES, attributeKey, type AgencyId } from '../../src/verifier/facts';
import { attributesFrom, own, useRecords } from '../../src/verifier/mine';
import { Approval } from '../../src/verifier/optics';
import { AgencyMark } from '../../src/verifier/receipt';

export default function ProofSource() {
  const { agency } = useLocalSearchParams<{ agency: AgencyId }>();
  const { facts } = useWallet();
  const records = useRecords();
  const short = useShort();
  const [face, setFace] = useState(false);
  const [asking, setAsking] = useState(false);
  const a = AGENCIES[agency];
  const all = a ? attributesFrom(agency) : [];
  const found = records ? all.filter((f) => records.attributes[attributeKey(f)]) : [];
  const step = useAnswers(asking ? 3 : 0, {
    onLast: () => {
      addFacts(agency, found.length);
      feel(found.length ? 'success' : 'tick', found.length ? 'success' : 'light');
    },
    onDone: () => setAsking(false),
  });
  if (!a) return <Redirect href="/proofs" />;
  const added = facts.includes(agency);
  const head = (
    <Sheet mt={short ? 8 : 16} style={{ padding: 16, flexDirection: 'row', gap: 14, alignItems: 'center' }}>
      <AgencyMark agency={agency} size={48} />
      <View style={{ flex: 1, gap: 2 }}>
        <Txt style={type(18, 23, 700)}>{a.full}</Txt>
        <Txt style={type(14, 19, 400, C.ink2)}>{a.holds}</Txt>
      </View>
    </Sheet>
  );
  if (asking || (added && step > 0)) {
    const sources: Source[] = [
      { title: 'Login with America', sub: 'Confirms it’s you asking', left: <AgencyMark agency="login" size={40} />, result: 'Confirmed', tone: 'good' },
      { title: a.full, sub: 'Looks up your record', left: <AgencyMark agency={agency} size={40} />, result: found.length ? 'Found' : 'No record', tone: found.length ? 'good' : 'plain' },
      { title: 'This phone', sub: 'Keeps the signed facts', icon: 'lock', result: found.length ? 'Saved' : 'Nothing to save', tone: found.length ? 'new' : 'plain' },
    ];
    return (
      <Screen title={`Asking ${a.name}`} nav="close" mark={sampleMark} lead={step < 3 ? 'One request. Nothing is shared with anyone.' : found.length ? 'Added to your proofs.' : `${a.name} has no record for you.`}
        actions={<Button primary label="Done" busy={step < 3} onPress={() => closeFlow('/proofs')} sound="back" />}>
        {head}
        <View style={{ marginTop: 12 }}><Answers sources={sources} step={step} /></View>
      </Screen>
    );
  }
  if (!added) {
    return (
      <Screen title={a.title} nav="close" mark={sampleMark} lead={`One approval. ${a.name} isn’t told where you use it.`}
        overlay={face ? <Approval onPassed={() => { setFace(false); setAsking(true); }} onCancel={() => setFace(false)} /> : null}
        actions={<Button primary label={`Add with ${UNLOCK}`} busy={face} onPress={() => setFace(true)} sound="send" />}>
        {head}
        <Heading>What comes back</Heading>
        <Sheet>
          {all.map((f, i) => <Row key={f.id} first={i === 0} minHeight={48} title={f.shape === 'value' ? 'Household size' : f.name} />)}
        </Sheet>
        <Sheet mt={12}>
          <Row first minHeight={52} title="Kept on this phone" right={<Status color={C.ink2}>{a.term}</Status>} />
        </Sheet>
        {a.route ? <Note>{a.route}</Note> : null}
      </Screen>
    );
  }
  return (
    <Screen title={a.title} nav="back" mark={sampleMark} lead={found.length ? 'Only you see these values.' : 'Nothing was added.'}>
      {head}
      {found.length ? (
        <>
          <Heading>What you hold</Heading>
          <Sheet>
            {found.map((f, i) => (
              <Row key={f.id} first={i === 0} minHeight={50} title={f.shape === 'value' ? 'Household size' : f.name}
                right={<Txt style={type(15, 20, 600)}>{own(f, records!.attributes[attributeKey(f)].value)}</Txt>} />
            ))}
          </Sheet>
          <Sheet mt={12}>
            <Row first minHeight={50} title="Issued" right={<Status color={C.ink2}>{a.issued}</Status>} />
            <Row minHeight={50} title="Expires" right={<Status color={C.ink2}>{a.expires}</Status>} />
          </Sheet>
          <Note>Someone who asks gets yes or no. The figures stay here.</Note>
        </>
      ) : (
        <Sheet mt={12} style={{ padding: 16 }}>
          <Txt style={type(16, 22, 500)}>{`${a.full} has no record for you, so there is nothing to prove from it. A question about these facts shows as “Not shared,” the same as one you skip.`}</Txt>
        </Sheet>
      )}
    </Screen>
  );
}
