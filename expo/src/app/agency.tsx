import { Redirect, router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { Action, Body, gray, green, ink, Link, Page, Title } from '../components/portal/page';
import { Txt } from '../components/ui';
import { useFrame } from '../frame';
import { recordPrepared, returnFromAgency, useWallet } from '../store';
import { type } from '../theme';
import { checkProof, prepare } from '../verifier/bundle';
import { ClipCard } from '../verifier/clip';
import { Expiry } from '../verifier/code';
import { AGENCIES, attributeKey, fact, factByCode, type AgencyId } from '../verifier/facts';
import { answer } from '../verifier/handoff';
import { own, useRecords } from '../verifier/mine';
import { readNeed } from '../verifier/need';
import { Approval, Display } from '../verifier/optics';
import { agencySecret } from '../verifier/samples';
import { OFFICES, standing as stand } from '../verifier/programs';
import { modules } from '../verifier/qr';
import { held, topic } from '../verifier/questions';

const LOOK: Partial<Record<AgencyId, { bar: string; name: string }>> = {
  irs: { bar: '#00599C', name: 'IRS' },
  va: { bar: '#112E51', name: 'VA' },
  ssa: { bar: '#0B4778', name: 'Social Security' },
};

function Header({ agency, clip }: { agency: AgencyId; clip: boolean }) {
  const look = LOOK[agency]!;
  return (
    <View style={{ minHeight: 64, paddingHorizontal: 20, justifyContent: 'center', backgroundColor: look.bar }}>
      <Txt style={type(18, 23, 700, '#FFFFFF')}>{look.name}</Txt>
      <Txt style={type(12.5, 17, 500, '#DCE7F5')}>{`${clip ? 'App Clip · Stand-in' : 'Stand-in'} for the ${AGENCIES[agency].name} app · Concept, sample data`}</Txt>
    </View>
  );
}

function Rows({ rows }: { rows: [string, string][] }) {
  return (
    <View accessibilityRole="list" style={{ borderWidth: 1, borderColor: '#D6D7D9', borderRadius: 6 }}>
      {rows.map(([label, value], i) => (
        <View key={label} accessibilityRole="listitem" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderTopWidth: i ? 1 : 0, borderColor: '#D6D7D9' }}>
          <Txt style={[type(16, 21, 600, ink), { flex: 1 }]}>{label}</Txt>
          <Txt style={type(16, 21, 700, ink)}>{value}</Txt>
        </View>
      ))}
    </View>
  );
}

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

function Hand() {
  const { errand, apps } = useWallet();
  const records = useRecords();
  const [face, setFace] = useState(false);
  const [opened, setOpened] = useState(false);
  const ask = errand?.ask;
  if (!ask || !LOOK[ask.agency]) return <Redirect href="/checklist" />;
  const { agency } = ask;
  const a = AGENCIES[agency];
  const facts = ask.facts.map((code) => factByCode(code)!);
  const found = records ? facts.filter((f) => records.attributes[attributeKey(f)]) : [];
  const back = (status: 'facts' | 'declined') => {
    setFace(false);
    returnFromAgency(answer(ask, records, agencySecret(agency, 'transport'), status));
    router.back();
  };
  const clip = !apps.includes(agency);
  if (clip && !opened) {
    return (
      <Page title={`${a.name} App Clip`} background="#5B6472">
        <ClipCard agency={agency} does="Send proof to your Login.gov app" open={() => setOpened(true)} cancel={() => back('declined')} />
      </Page>
    );
  }
  return (
    <Page title={`${a.name} app`} header={<Header agency={agency} clip={clip} />}>
      {face ? <Approval onPassed={() => back('facts')} onCancel={() => setFace(false)} /> : null}
      <View style={{ padding: 20, gap: 14 }}>
        <Title>{found.length ? 'Send these to your Login.gov app?' : 'We have no record for you'}</Title>
        <Body>{found.length ? 'Your Login.gov app asked for them. They go to that app on this phone and nowhere else. It shows others a yes or no, not these values.'
          : `${a.full} has nothing on file for these facts. Your Login.gov app will be told that, and nothing else.`}</Body>
        {found.length ? <Rows rows={found.map((f) => [f.shape === 'value' ? 'Household size' : f.name, own(f, records!.attributes[attributeKey(f)].value)])} /> : null}
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: green }} />
          <Txt style={[type(13.5, 19, 500, gray), { flex: 1 }]}>{`Signed by ${a.name}. ${a.name} isn’t told where you use it.`}</Txt>
        </View>
        {clip ? <Body small>{`You are signed in to ${a.name} for this one answer. Nothing is kept on this phone by ${a.name} afterward.`}</Body> : null}
        <Action label={found.length ? 'Send with Face ID' : 'Tell Login.gov'} onPress={() => (found.length ? setFace(true) : back('facts'))} busy={face} />
        <Action outline label="Cancel" onPress={() => back('declined')} />
        <Link center label="Browser harness: return a forged answer" onPress={() => {
          returnFromAgency(answer(ask, records, agencySecret(agency === 'irs' ? 'ssa' : 'irs', 'transport')));
          router.back();
        }} />
      </View>
    </Page>
  );
}

export default function AgencyApp() {
  const { agency, direct } = useLocalSearchParams<{ agency?: AgencyId; direct?: string }>();
  if (direct && agency && LOOK[agency]) return <Direct agency={agency} />;
  return <Hand />;
}
