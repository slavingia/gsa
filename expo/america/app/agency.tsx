import { Redirect, router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { Hand, Header, LOOK, Rows } from '../../src/components/agency';
import { Action, Body, Page, Title } from '../../src/components/portal/daylight';
import { useFrame } from '../../src/frame';
import { recordPrepared, returnFromAgency, useWallet } from '../../src/store';
import { checkProof, prepare } from '../../src/verifier/bundle';
import { ClipCard } from '../../src/verifier/clip';
import { Expiry } from '../../src/verifier/code';
import { AGENCIES, fact, type AgencyId } from '../../src/verifier/facts';
import { useRecords } from '../../src/verifier/mine';
import { readNeed } from '../../src/verifier/need';
import { Approval, Display } from '../../src/verifier/optics';
import { OFFICES, standing as stand } from '../../src/verifier/programs';
import { modules } from '../../src/verifier/qr';
import { held, topic } from '../../src/verifier/questions';

function Direct({ agency }: { agency: AgencyId }) {
  const { errand, apps } = useWallet();
  const clip = !apps.includes(agency);
  const [card, setCard] = useState(clip);
  const records = useRecords();
  const focused = useIsFocused();
  const frame = useFrame();
  const [face, setFace] = useState(false);
  const [made, setMade] = useState<{ bytes: Uint8Array; expires: number }>();
  const read = readNeed(errand?.need);
  const matrix = useMemo(() => made && modules('proof', made.bytes), [made]);
  if (!read.ok || !read.program) return <Redirect href="/need" />;
  const { program, need } = read;
  const standing = stand(program, records, [agency]);
  const leave = () => router.replace('/need');
  const make = () => {
    setFace(false);
    if (!records || standing.state !== 'met') return;
    const bytes = prepare(records, { program, route: standing.route, office: need.office, link: false });
    const result = checkProof(bytes);
    if (!result.ok) return;
    recordPrepared(program.name, OFFICES[result.office], result.answers, false);
    setMade({ bytes, expires: result.expires });
  };
  const size = Math.min(frame.width - 40, 320);
  if (card) {
    return (
      <Page title={`${AGENCIES[agency].name} App Clip`} background="#5B6472">
        <ClipCard agency={agency} does={`Make a code for ${program.name}`} open={() => setCard(false)} cancel={leave} />
      </Page>
    );
  }
  return (
    <Page title={`${AGENCIES[agency].name} app`} header={<Header agency={agency} clip={clip} />}>
      {face ? <Approval onPassed={make} onCancel={() => setFace(false)} /> : null}
      <View style={{ padding: 20, gap: 14 }}>
        {made && matrix ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1 }}><Title>Show this code</Title></View>
              <Expiry expires={made.expires} />
            </View>
            <Body>{`${program.name} for ${OFFICES[need.office]}. It carries the answers below and no amount.`}</Body>
            <View accessible accessibilityRole="image" accessibilityLabel={`QR code for ${program.name}`} style={{ alignSelf: 'center', width: size, height: size, backgroundColor: '#FFFFFF' }}>
              {focused ? <Display matrix={matrix} size={size} /> : null}
            </View>
            <Action label="Done" onPress={leave} />
          </>
        ) : standing.state === 'met' ? (
          <>
            <Title>{program.name}</Title>
            <Body>{`${OFFICES[need.office]} asks for this. Everything it needs is in your ${AGENCIES[agency].name} record, so this app can make the code.`}</Body>
            <Rows rows={standing.questions.map((q) => [topic(q), fact(q.fact).shape === 'value' && records ? String(held(records, q)?.value) : 'Yes'])} />
            <Body small>The office sees these answers and the agency that signed them. It doesn’t see the amount.</Body>
            <Action label="Show code with Face ID" onPress={() => setFace(true)} busy={face} />
            <Action outline label="Not now" onPress={leave} />
          </>
        ) : (
          <>
            <Title>{program.name}</Title>
            <Body>{`Your ${AGENCIES[agency].name} record doesn’t meet this requirement, or there is no record. The office may count things a record doesn’t show, so you can still apply with paper.`}</Body>
            <Action label="Back" onPress={leave} />
          </>
        )}
      </View>
    </Page>
  );
}

/** An agency with no app of its own in this prototype is drawn here. The IRS has one, so its requests go there. */
function Ask() {
  const { errand, apps } = useWallet();
  const ask = errand?.ask;
  if (!ask || !LOOK[ask.agency]) return <Redirect href="/checklist" />;
  return <Hand ask={ask} clip={!apps.includes(ask.agency)} reply={(bytes) => { returnFromAgency(bytes); router.back(); }} />;
}

export default function AgencyApp() {
  const { agency, direct } = useLocalSearchParams<{ agency?: AgencyId; direct?: string }>();
  if (direct && agency && LOOK[agency]) return <Direct agency={agency} />;
  return <Ask />;
}
