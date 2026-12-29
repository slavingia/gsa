import { View } from 'react-native';

import { Action, Body, gray, green, ink, Title } from '../../src/components/portal/daylight';
import { Icon, Txt } from '../../src/components/ui';
import { type } from '../../src/theme';
import type { Checked } from '../../src/verifier/bundle';
import { AGENCIES } from '../../src/verifier/facts';
import { OFFICES } from '../../src/verifier/programs';
import { agencyOf, topic } from '../../src/verifier/questions';
import { AgencyMark } from '../../src/verifier/receipt';

export type Seen = { result: Checked; at: number };

const WHY = {
  expired: ['This code has expired', 'Ask them to show a new one. A code lasts five minutes and a link lasts a day.'],
  replayed: ['Already checked here', 'This page has seen this exact code before. Ask them to make a new one.'],
  'other-desk': ['Made for a different desk', 'Their code names another office, or another desk’s code. Ask them to make one for this desk.'],
  invalid: ['Not a proof this page can check', 'The code is damaged or changed. Nothing was accepted.'],
};

export const DESK = 1;

export function DeskHeader() {
  return (
    <View style={{ minHeight: 60, paddingHorizontal: 20, justifyContent: 'center', backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderColor: '#D6D7D9' }}>
      <Txt style={type(16, 21, 700, ink)}>{OFFICES[DESK]}</Txt>
      <Txt style={type(12.5, 17, 500, gray)}>Checker page · Concept, sample data</Txt>
    </View>
  );
}

function ago(ms: number) {
  const seconds = Math.max(0, Math.round(ms / 1000));
  const [count, unit] = seconds < 60 ? [seconds, 'second'] : seconds < 3600 ? [Math.round(seconds / 60), 'minute'] : [Math.round(seconds / 3600), 'hour'];
  return `${count} ${unit}${count === 1 ? '' : 's'} ago`;
}

/** What the desk learned from one code. `next` is the words on its one button. */
export function Result({ result, at, again, next = 'Check another' }: Seen & { again: () => void; next?: string }) {
  if (!result.ok) {
    const [title, body] = WHY[result.why];
    return (
      <View style={{ padding: 20, gap: 14 }}>
        <Title>{title}</Title>
        <Body>{body}</Body>
        <Action label={next} onPress={again} />
      </View>
    );
  }
  const { program, answers, fresh, link, minted, expires } = result;
  const agencies = new Set(answers.map((a) => agencyOf(a.question))).size;
  const route = program.routes[result.route].label;
  const when = link ? `Sent as a link, made ${ago(at - minted)}. Good until ${new Date(expires).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}.`
    : fresh ? `Made for this desk ${ago(at - minted)}.`
    : `Made ${ago(at - minted)}, not for this desk alone. Check a photo ID.`;
  return (
    <View style={{ padding: 20, gap: 14 }}>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: green, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="check" size={20} color="#FFFFFF" sw={2.6} />
        </View>
        <Txt style={type(14, 19, 700, green)}>{fresh ? 'Checked · fresh' : 'Checked'}</Txt>
      </View>
      <Title>{program.name}</Title>
      <Body>{`Meets the checked requirement: ${route.charAt(0).toLowerCase()}${route.slice(1)}.`}</Body>
      <View accessibilityRole="list" accessibilityLabel="Answers" style={{ borderWidth: 1, borderColor: '#D6D7D9', borderRadius: 6 }}>
        {answers.map(({ question, value }, i) => (
          <View key={question.fact} accessibilityRole="listitem" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderTopWidth: i ? 1 : 0, borderColor: '#D6D7D9' }}>
            <AgencyMark agency={agencyOf(question)} size={32} />
            <View style={{ flex: 1 }}>
              <Txt style={type(16, 21, 600, ink)}>{topic(question)}</Txt>
              <Txt style={type(13.5, 18, 500, gray)}>{`Signed by ${AGENCIES[agencyOf(question)].name} · Valid now`}</Txt>
            </View>
            <Txt style={type(16, 21, 700, green)}>{value === undefined ? 'Yes' : String(value)}</Txt>
          </View>
        ))}
      </View>
      <Body small>{when}</Body>
      {agencies > 1 ? <Body small>{`All ${answers.length} answers are proved to be about the same person.`}</Body> : null}
      <Body small>Nothing else was shared: no name, no amount, no record. Your office decides.</Body>
      <Action label={next} onPress={again} />
    </View>
  );
}
