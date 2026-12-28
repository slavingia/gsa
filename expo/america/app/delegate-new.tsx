import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Radio, Segmented, Toggle } from '../../src/components/controls';
import { Button } from '../../src/components/glass';
import { Screen } from '../../src/components/screen';
import { Heading, IconTile, Row, Sheet, Status, Txt } from '../../src/components/ui';
import { useShort } from '../../src/frame';
import { addDelegate, useDelegates, usePersona } from '../../src/store';
import { C, type } from '../../src/theme';

const TERMS = [
  { label: '90 days', until: 'until Mar 11, 2027' },
  { label: '1 year', until: 'until Dec 11, 2027' },
  { label: 'No end', until: 'until you end it' },
];

export default function DelegateNew() {
  const short = useShort();
  const { delegation } = usePersona();
  const delegates = useDelegates();
  const active = (name: string) => delegates.some((d) => d.name === name);
  const [who, setWho] = useState(() => delegation.people.findIndex((p) => !active(p.name)));
  const [can, setCan] = useState(() => delegation.can.map((_, i) => i < 2));
  const [term, setTerm] = useState(1);
  const [nudge, setNudge] = useState(0);
  const chosenPerson = delegation.people[who];
  if (!chosenPerson) return <Redirect href="/delegates" />;
  const first = chosenPerson.name.split(' ')[0];
  const chosen = delegation.can.filter((_, i) => can[i]);
  const send = () => {
    addDelegate({ name: chosenPerson.name, agency: delegation.agency, can: chosen, until: TERMS[term].until });
    router.replace('/delegate-done');
  };
  return (
    <Screen
      title="Let someone act"
      nav="close"
      nudge={nudge}
      lead={chosen.length ? `${delegation.agency} sees ${first} is acting for you.` : 'Choose at least one thing they can do.'}
      actions={<Button primary label={`Ask ${first} to accept`} disabled={!chosen.length} onDisabledPress={() => setNudge((n) => n + 1)} onPress={send} sound="send" />}>
      {short ? null : <Heading>Who</Heading>}
      <Sheet mt={short ? 6 : 0}>
        <View accessibilityRole="radiogroup" accessibilityLabel="Who can act for you">
          {delegation.people.map((p, i) => active(p.name) ? (
            <Row key={p.name} first={i === 0} minHeight={60} left={<IconTile name={p.icon} />} title={p.name} sub={`Already acts for you at ${delegation.agency}`} right={<Status>Active</Status>} />
          ) : (
            <Row key={p.name} first={i === 0} minHeight={60} left={<IconTile name={p.icon} />} title={p.name} sub={p.sub} checked={who === i} right={<Radio on={who === i} />} onPress={() => setWho(i)} sound="select" hap="select" />
          ))}
        </View>
      </Sheet>
      <Heading>{`At ${delegation.agency}, they can`}</Heading>
      <Sheet style={{ paddingHorizontal: 16 }}>
        {delegation.can.map((c, i) => (
          <View key={c} style={{ flexDirection: 'row', alignItems: 'center', minHeight: short ? 44 : 52, borderTopWidth: i ? 1 : 0, borderColor: C.hair }}>
            <Txt style={[type(16, 21, 500), { flex: 1 }]}>{c}</Txt>
            <Toggle label={c} value={can[i]} onChange={(v) => setCan(can.map((x, j) => (j === i ? v : x)))} />
          </View>
        ))}
      </Sheet>
      <Heading>For how long</Heading>
      <Segmented label="For how long" options={TERMS.map((t) => t.label)} index={term} onChange={setTerm} />
    </Screen>
  );
}
