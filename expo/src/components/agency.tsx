import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { useShort } from '../frame';
import { useFeature } from '../store';
import { type } from '../theme';
import { AGENCIES, attributeKey, factByCode, type AgencyId } from '../verifier/facts';
import { answer, type Ask } from '../verifier/handoff';
import { own, useRecords } from '../verifier/mine';
import { Approval } from '../verifier/optics';
import { agencySecret } from '../verifier/samples';
import { Connection, type End } from './connect';
import { Action, Body, gray, green, ink, Link, Page, Title } from './portal/daylight';
import { Txt } from './ui';

export const LOOK: Partial<Record<AgencyId, { bar: string; name: string }>> = {
  irs: { bar: '#00599C', name: 'IRS' },
  va: { bar: '#112E51', name: 'VA' },
  ssa: { bar: '#0B4778', name: 'Social Security' },
};
/** Each one's icon beside America's, where it asks the person before it answers America. */
const ENDS: Partial<Record<AgencyId, End>> = { irs: 'irs', va: 'va', ssa: 'ssa' };

export function Header({ agency }: { agency: AgencyId }) {
  const look = LOOK[agency]!;
  return (
    <View style={{ minHeight: 64, paddingHorizontal: 20, justifyContent: 'center', backgroundColor: look.bar }}>
      <Txt style={type(18, 23, 700, '#FFFFFF')}>{look.name}</Txt>
      <Txt style={type(12.5, 17, 500, '#DCE7F5')}>{`Stand-in for the ${AGENCIES[agency].name} app · Concept, sample data`}</Txt>
    </View>
  );
}

export function Rows({ rows }: { rows: [string, string][] }) {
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

/** An agency’s own app, asked for signed facts by America. It shows what it would send before anything goes. */
export function Hand({ ask, reply, header }: { ask: Ask; reply: (bytes: Uint8Array) => void; /** The app's own, where it has one. */ header?: ReactNode }) {
  // In front of an audience the forged answer is one tap from the real one, so the demonstration leaves it out.
  const demo = useFeature('betweenJobs');
  const records = useRecords();
  const [face, setFace] = useState(false);
  const short = useShort();
  const { agency } = ask;
  const a = AGENCIES[agency];
  const end = ENDS[agency];
  const facts = ask.facts.map((code) => factByCode(code)!);
  const found = records ? facts.filter((f) => records.attributes[attributeKey(f)]) : [];
  const back = (status: 'facts' | 'declined') => {
    setFace(false);
    reply(answer(ask, records, agencySecret(agency, 'transport'), status));
  };
  return (
    <Page title={`${a.name} app`} header={header ?? <Header agency={agency} />}>
      {face ? <Approval onPassed={() => back('facts')} onCancel={() => setFace(false)} /> : null}
      <View style={{ padding: 20, paddingTop: short ? 20 : 30, gap: 14 }}>
        <View style={{ alignItems: 'center', gap: short ? 12 : 18 }}>
          {end ? <Connection from="america" to={end} size={short ? 56 : 72} label={`America is asking ${a.name === 'SSA' ? 'Social Security' : `the ${a.name}`}`} /> : null}
          <Title center>{found.length ? `Send ${found.length === 1 ? 'this' : 'these'} to your America app?` : 'We have no record for you'}</Title>
          <Body center>{found.length ? (found.length === 1 ? 'Your America app asked for it. It goes to that app on this phone and nowhere else. It shows others a yes or no, not this value.' : 'Your America app asked for them. They go to that app on this phone and nowhere else. It shows others a yes or no, not these values.')
            : `${a.full} has nothing on file for these facts. Your America app will be told that, and nothing else.`}</Body>
        </View>
        {found.length ? <Rows rows={found.map((f) => [f.shape === 'value' ? 'Household size' : f.name, own(f, records!.attributes[attributeKey(f)].value)])} /> : null}
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: green }} />
          <Txt style={[type(13.5, 19, 500, gray), { flex: 1 }]}>{`Signed by ${a.name}. ${a.name} isn’t told where you use it.`}</Txt>
        </View>
        <Action label={found.length ? 'Send with Face ID' : 'Tell America'} onPress={() => (found.length ? setFace(true) : back('facts'))} busy={face} />
        <Action outline label="Cancel" onPress={() => back('declined')} />
        {demo ? null : <Link center label="Browser harness: return a forged answer" onPress={() => {
          reply(answer(ask, records, agencySecret(agency === 'irs' ? 'ssa' : 'irs', 'transport')));
              }} />}
      </View>
    </Page>
  );
}
