import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { useAnswers } from '../../src/benefits/answers';
import { CRITERIA, EVENTS, isEvent, PERIODS, questions, sentence, sorted } from '../../src/benefits/finder';
import { Radio, Toggle } from '../../src/components/controls';
import { Button } from '../../src/components/glass';
import { Screen } from '../../src/components/screen';
import { Heading, Icon, Note, Row, Sheet, Txt } from '../../src/components/ui';
import { C, type } from '../../src/theme';

/** One question with a few answers. "Not sure" is an answer too: it leaves the question open and rules nothing out. */
function Choice({ label, options, value, onChange }: { label: string; options: { title: string; value: string }[]; value?: string; onChange: (v: string | undefined) => void }) {
  const all = [...options, { title: 'Not sure', value: undefined as string | undefined }];
  return (
    <Sheet mt={8}>
      <Txt style={[type(15, 20, 400, C.ink2), { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 }]}>{label}</Txt>
      <View accessibilityRole="radiogroup" accessibilityLabel={label}>
        {all.map((o) => (
          <Row key={o.title} minHeight={48} title={o.title} checked={value === o.value} tabStop={value === o.value} right={<Radio on={value === o.value} />} onPress={() => onChange(o.value)} sound="select" hap="select" />
        ))}
      </View>
    </Sheet>
  );
}

/** The questions for one life event. Each is asked once, and nothing is typed. */
export default function BenefitQuestions() {
  const { event } = useLocalSearchParams<{ event?: string }>();
  const { facts, answers, set } = useAnswers();
  if (!isEvent(event)) return <Redirect href="/benefits" />;
  const now = new Date();
  const lists = sorted(event, answers, now);
  const open = lists.yes.length + lists.maybe.length;
  const asked = new Set(questions(event).flatMap((g) => g.keys));
  const mine = facts.filter((f) => asked.has(f.key) || f.key === 'applicant_date_of_birth');
  return (
    <Screen
      title={EVENTS[event].title}
      nav="back"
      lead="Switch on what is true. Skip what you don’t know."
      scrollLabel="Questions"
      actions={<Button primary label={`See ${open} ${open === 1 ? 'benefit' : 'benefits'}`} onPress={() => router.push(`/benefit-results?event=${event}`)} />}>
      <Heading>From your wallet</Heading>
      <Sheet>
        {mine.map((f, i) => (
          <Row key={f.key} first={i === 0} minHeight={54} left={<Icon name="check" size={20} sw={2.4} color={C.green} />} title={f.says} sub={f.from} />
        ))}
      </Sheet>
      {questions(event).map((group) => {
        const keys = group.keys.filter((k) => !facts.some((f) => f.key === k));
        const boxes = keys.filter((k) => CRITERIA[k].type === 'boolean');
        const choices = keys.filter((k) => CRITERIA[k].type !== 'boolean');
        if (!keys.length) return null;
        return (
          <View key={group.label}>
            <Heading>{group.label.replace(' (the applicant)', '').replace(" (the applicant's)", '')}</Heading>
            {boxes.length ? (
              <Sheet>
                {boxes.map((k, i) => (
                  <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginLeft: 16, paddingRight: 16, paddingVertical: 11, borderTopWidth: i ? 1 : 0, borderColor: C.hair }}>
                    <Txt style={[type(15, 20, 400), { flex: 1 }]}>{CRITERIA[k].label}</Txt>
                    <Toggle label={CRITERIA[k].label} value={answers[k] === true} onChange={(on) => set(k, on ? true : undefined)} />
                  </View>
                ))}
              </Sheet>
            ) : null}
            {choices.map((k) => {
              const periods = PERIODS[k];
              const options = periods ? periods.map((p) => ({ title: p.title, value: p.date(now) })) : CRITERIA[k].values!.map((v) => ({ title: sentence(v), value: v }));
              return <Choice key={k} label={CRITERIA[k].label} options={options} value={answers[k] as string | undefined} onChange={(v) => set(k, v)} />;
            })}
          </View>
        );
      })}
      <Note>A switch left off is not a “no”. Only an answer you give can rule a benefit out.</Note>
    </Screen>
  );
}
