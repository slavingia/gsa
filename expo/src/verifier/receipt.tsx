import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Stamp } from '../components/cards';
import { Button } from '../components/glass';
import { RequestScreen } from '../components/request';
import { Screen } from '../components/screen';
import { IconTile, Note, Sheet, Txt } from '../components/ui';
import { useShort } from '../frame';
import { closeFlow } from '../navigation';
import { C, type } from '../theme';
import { sampleMark } from './channel';
import { dollars, questionText, source, type Answer, type Question } from './questions';

export const outcome = (result: boolean | null) => result === null ? 'Not shared' : result ? 'Yes' : 'No';

export function topic(q: Question) {
  if (q.kind === 'veteran') return 'Veteran';
  if (q.kind === 'age') return q.under ? `Under ${q.limit}` : `${q.limit} or older`;
  return `2025 household income under ${dollars(q.limit)}`;
}

export function QuestionLine({ question }: { question: Question }) {
  const short = useShort();
  return (
    <View style={{ paddingVertical: short ? 8 : 14, borderTopWidth: 1, borderColor: C.hair, gap: 2 }}>
      <Txt style={type(16, 21, 600)}>{questionText(question)}</Txt>
      <Txt style={type(13.5, 18, 500, C.ink2)}>{source(question)}</Txt>
    </View>
  );
}

export function AnswerLine({ answer, control, muted }: { answer: Answer; control?: ReactNode; muted?: boolean }) {
  const short = useShort();
  const { question, result, issuer } = answer;
  const yes = result && !muted;
  const locked = !!control && result === null;
  const status = locked ? ' · Limit locked' : muted ? ' · Won’t send' : '';
  return (
    <View style={{ minHeight: short ? 54 : 74, paddingVertical: short ? 5 : 12, borderTopWidth: 1, borderColor: C.hair, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt style={type(16, 21, 600)}>{control ? questionText(question) : topic(question)}</Txt>
        <Txt style={type(13.5, 18, 500, C.ink2)}>{issuer ? source(question, issuer) + status : 'No proof sent'}</Txt>
      </View>
      {locked ? null : (
        <View style={{ minWidth: 44, alignItems: 'center', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, backgroundColor: yes ? '#E1F3E8' : '#EDF1F6' }}>
          <Txt style={type(result === null ? 13 : 15, 20, 700, yes ? C.green : muted || result === null ? C.ink2 : C.ink)}>{outcome(result)}</Txt>
        </View>
      )}
      {control}
    </View>
  );
}

const done = <Button primary label="Done" sound="back" onPress={closeFlow} />;

export function Receipt({ answers, to }: { answers: Answer[]; to?: string }) {
  const count = answers.filter((a) => a.result !== null).length;
  const countLabel = count === 1 ? '1 answer' : `${count} answers`;
  return (
    <RequestScreen
      followup
      title={to ? 'Answers sent' : 'Their answers'}
      screenMark={sampleMark}
      name={to ?? `${countLabel} verified`}
      ask={to ? `${countLabel} shared once` : 'Zero-knowledge proof checked here'}
      mark={to ? <IconTile name="person" size={48} /> : <Stamp size={48} fill={C.green} check="#FFFFFF" delay={200} />}
      accessLabel={to ? 'Sent' : 'Checked'}
      access="Just now"
      lead="Nothing else was shared."
      note={count < answers.length ? <Note>A skipped answer could be Yes or No.</Note> : undefined}
      actions={done}>
      {answers.map((answer) => <AnswerLine key={answer.question.kind} answer={answer} />)}
    </RequestScreen>
  );
}

export function Ended({ title, message, retry }: { title: string; message: string; retry?: () => void }) {
  return (
    <Screen title={title} followup mark={sampleMark} nav="close" actions={retry ? <Button primary label="Try again" onPress={retry} /> : done}>
      <Sheet mt={16} style={{ padding: 18, flexDirection: 'row', gap: 14, alignItems: 'center' }}>
        <IconTile name="lock" size={44} />
        <Txt accessibilityLiveRegion="polite" style={[type(16, 22, 500), { flex: 1 }]}>{message}</Txt>
      </Sheet>
    </Screen>
  );
}
