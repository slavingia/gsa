import { useState } from 'react';
import { Platform, View } from 'react-native';

import { openApp } from '../../src/apps/phone';
import { Tap } from '../../src/components/motion';
import { Action, Link, Page } from '../../src/components/portal/daylight';
import { chevron, Icon, Txt } from '../../src/components/ui';
import { useShort } from '../../src/frame';
import { asked } from '../../src/hosted/form';
import { askPerson, decide, leaveDesk, pick, questionsFor, toLook, useDesk, type Item } from '../desk';
import { Harness } from './backup';
import { Card, green, Header, ink, line, sans } from './dws';

const amber = '#8A5A00';
const WHY = ['You weren’t available for work that week.', 'You turned down suitable work.', 'We need four job contacts a week.'];

function standing(item: Item): [string, string] {
  if (item.decision) return item.decision.allowed ? ['Allowed', green] : ['Not allowed', '#B50909'];
  if (item.question && !item.question.reply) return ['Waiting for a reply', '#5B6474'];
  if (item.question?.reply) return ['Replied', amber];
  const n = toLook(item.claim).length;
  return n ? [`${n} to look at`, amber] : ['Ready to decide', green];
}

function Queue() {
  const { items, failed } = useDesk();
  const short = useShort();
  const waiting = items.filter((i) => !i.decision).length;
  return <>
    <View style={{ gap: 4 }}>
      <Txt accessibilityRole="header" aria-level={1} style={sans(short ? 25 : 28, short ? 31 : 34, true, ink)}>Weekly claims</Txt>
      <Txt accessibilityLiveRegion="polite" style={sans(17, 24)}>{waiting === 1 ? '1 to decide' : `${waiting} to decide`}</Txt>
    </View>
    {failed ? <Txt accessibilityRole="alert" style={sans(15.5, 21, true, '#B50909')}>{`${failed === 1 ? 'One claim' : `${failed} claims`} didn’t open with our key.`}</Txt> : null}
    <View style={{ borderWidth: 1, borderColor: line, borderRadius: 10, backgroundColor: '#FFFFFF', overflow: 'hidden' }}>
      {items.map((item, i) => {
        const [words, color] = standing(item);
        const time = new Date(item.parcel.at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
        return (
          <Tap key={item.parcel.id} accessibilityRole="button" accessibilityLabel={`${item.claim.name}. ${words}. Sent ${time}`} onPress={() => pick(item.parcel.id)} scale={0.99} highlight="#E9EEF7"
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 68, paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderColor: line }}>
            <View style={{ flex: 1 }}>
              <Txt style={sans(17, 23, true, ink)}>{item.claim.name}</Txt>
              <Txt style={sans(15, 21)}>{`Sent ${time}`}</Txt>
            </View>
            <Txt style={sans(15, 21, true, color)}>{words}</Txt>
            {chevron}
          </Tap>
        );
      })}
    </View>
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <Icon name="lock" size={20} color="#5B6474" />
      <Txt style={[sans(15, 21), { flex: 1 }]}>Opened here with Utah’s key. Wage records and payments stay in our own systems.</Txt>
    </View>
  </>;
}

function One({ item }: { item: Item }) {
  const short = useShort();
  const [asking, setAsking] = useState(false);
  const [refusing, setRefusing] = useState(false);
  const { claim, question, decision } = item;
  const look = toLook(claim).map((q) => q.id);
  const waiting = !!question && !question.reply;
  const choice = (label: string, onPress: () => void) => (
    <Tap key={label} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} scale={0.99} highlight="#E9EEF7" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 50, borderTopWidth: 1, borderColor: line, paddingVertical: 8 }}>
      <Txt style={[sans(16.5, 22, false, ink), { flex: 1 }]}>{label}</Txt>
      {chevron}
    </Tap>
  );
  return <>
    <Link label="‹ All claims" onPress={() => pick(null)} />
    <View style={{ gap: 4 }}>
      <Txt accessibilityRole="header" aria-level={1} style={sans(short ? 25 : 28, short ? 31 : 34, true, ink)}>{claim.name}</Txt>
      <Txt style={sans(17, 24)}>{claim.week}</Txt>
    </View>
    <View style={{ borderWidth: 1, borderColor: line, borderRadius: 10, backgroundColor: '#FFFFFF', paddingHorizontal: 16 }}>
      {asked(claim.answers).map((q, i) => (
        <View key={q.id} accessible accessibilityLabel={`${q.short}: ${claim.answers[q.id]}${look.includes(q.id) ? '. Look at this' : ''}`} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', minHeight: 44, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderColor: line }}>
          <Txt style={[sans(15.5, 21), { flex: 1 }]}>{q.short}</Txt>
          <Txt style={[sans(16, 22, true, look.includes(q.id) ? amber : ink), { textAlign: 'right' }]}>{claim.answers[q.id]}</Txt>
        </View>
      ))}
    </View>
    {question ? (
      <Card>
        <Txt style={sans(16, 22, true, ink)}>{question.ask}</Txt>
        <Txt accessibilityLiveRegion="polite" style={sans(16, 22)}>{question.reply ? `${claim.name.split(' ')[0]} replied: ${question.reply}` : 'Sent, sealed to their phone.'}</Txt>
      </Card>
    ) : null}
    {decision ? (
      <Card>
        <Txt accessibilityLiveRegion="polite" style={sans(17, 23, true, decision.allowed ? green : '#B50909')}>{decision.allowed ? 'You allowed this week' : 'You didn’t allow this week'}</Txt>
        <Txt style={sans(16, 22)}>{decision.allowed ? 'Your own system pays it.' : `${decision.why} They can appeal.`}</Txt>
      </Card>
    ) : asking ? (
      <Card>
        <Txt accessibilityRole="header" aria-level={2} style={sans(17, 22, true, ink)}>{`Ask ${claim.name.split(' ')[0]}`}</Txt>
        <View>{questionsFor(claim).map((q) => choice(q.ask, () => { setAsking(false); void askPerson(item, q); }))}</View>
        <Link label="Cancel" onPress={() => setAsking(false)} />
      </Card>
    ) : refusing ? (
      <Card>
        <Txt accessibilityRole="header" aria-level={2} style={sans(17, 22, true, ink)}>Why not?</Txt>
        <View>{WHY.map((why) => choice(why, () => { setRefusing(false); void decide(item, false, why); }))}</View>
        <Link label="Cancel" onPress={() => setRefusing(false)} />
      </Card>
    ) : (
      <View style={{ gap: 10 }}>
        <Action label="Allow this week" disabled={waiting} onPress={() => void decide(item, true, null)} />
        {question ? null : <Action outline label="Ask a question" onPress={() => setAsking(true)} />}
        <Action outline danger label="Don’t allow it" disabled={waiting} onPress={() => setRefusing(true)} />
      </View>
    )}
  </>;
}

/**
 * The state's side of a hosted form: a queue where a claims worker reads what came in, asks and decides. It is drawn
 * here at a phone's width so one demo shows both sides. A state would run it on its own computers with its own sign-in.
 */
export function Desk() {
  const { items, open } = useDesk();
  const item = items.find((i) => i.parcel.id === open);
  return (
    <Page key={open} title="Claims desk" header={<Header section="Claims desk, for staff" />} enter={false} background="#F4F6FA">
      <View style={{ padding: 18, gap: 14 }}>
        {item ? <One item={item} /> : <Queue />}
        <Harness label="go back to Jordan’s phone" onPress={() => { leaveDesk(); openApp('america', 'weekly'); }} />
        {Platform.OS === 'web' ? <Txt style={[sans(14, 20), { textAlign: 'center' }]}>Casey’s and Maya’s claims are samples.</Txt> : null}
      </View>
    </Page>
  );
}
