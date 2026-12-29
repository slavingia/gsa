import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Stamp } from '../components/cards';
import { Button } from '../components/glass';
import { Mark, StateTile } from '../components/marks';
import { RequestScreen } from '../components/request';
import { Screen } from '../components/screen';
import { IconTile, Note, Sheet, Txt } from '../components/ui';
import { useShort } from '../frame';
import { closeFlow } from '../navigation';
import { C, type } from '../theme';
import { sampleMark } from './channel';
import { AGENCIES, type AgencyId } from './facts';
import { agencyOf, questionText, source, topic, type Answer, type Question } from './questions';

export { topic } from './questions';

export const outcome = (result: boolean | null, value?: number) => result === null ? 'Not shared' : value !== undefined ? String(value) : result ? 'Yes' : 'No';

export function AgencyMark({ agency, size = 28 }: { agency: AgencyId; size?: number }) {
  if (agency === 'dod') return <IconTile name="id" size={size} />;
  // Utah has not published a mark for the credential, so it is the plain tile, never an agency's seal.
  if (agency === 'utah') return <StateTile size={size} />;
  return <Mark name={agency} size={size} />;
}

export function QuestionLine({ question, status }: { question: Question; status?: string }) {
  const short = useShort();
  return (
    <View style={{ paddingVertical: short ? 8 : 12, borderTopWidth: 1, borderColor: C.hair, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <AgencyMark agency={agencyOf(question)} />
      <View style={{ flex: 1, gap: 2 }}>
        <Txt style={type(16, 21, 600)}>{questionText(question)}</Txt>
        <Txt style={type(13.5, 18, 500, C.ink2)}>{status ?? source(question)}</Txt>
      </View>
    </View>
  );
}

type LineProps = { answer: Answer; control?: ReactNode; muted?: boolean; state?: 'locked' | 'none' | 'absent' };

export function AnswerLine({ answer, control, muted, state }: LineProps) {
  const short = useShort();
  const { question, result, value } = answer;
  const agency = agencyOf(question);
  const yes = result && !muted;
  const shown = value !== undefined;
  const status = state === 'locked' ? ' · Limit locked'
    : state === 'none' ? ' has no record for you'
    : state === 'absent' ? ' isn’t in your proofs yet'
    : muted ? ' · Not in code'
    : shown ? ' · The number is shown' : '';
  const reviewing = control !== undefined || state !== undefined || muted !== undefined;
  return (
    <View style={{ minHeight: short ? 52 : 66, paddingVertical: short ? 5 : 9, borderTopWidth: 1, borderColor: C.hair, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <AgencyMark agency={agency} />
      <View style={{ flex: 1, gap: 1 }}>
        <Txt style={type(15.5, 20, 600)}>{reviewing ? questionText(question) : topic(question)}</Txt>
        <Txt style={type(13.5, 18, 500, C.ink2)}>{result === null && !state ? 'No proof shared' : AGENCIES[agency].name + status}</Txt>
      </View>
      {state === 'locked' ? null : (
        <View style={{ minWidth: 44, alignItems: 'center', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, backgroundColor: yes ? '#E1F3E8' : '#EDF1F6' }}>
          <Txt style={type(result === null ? 13 : 15, 20, 700, yes ? C.green : muted || result === null ? C.ink2 : C.ink)}>{state ? 'Can’t answer' : outcome(result, value)}</Txt>
        </View>
      )}
      {control}
    </View>
  );
}

const done = <Button primary label="Done" sound="back" onPress={closeFlow} />;

export function Receipt({ answers }: { answers: Answer[] }) {
  const count = answers.filter((a) => a.result !== null).length;
  const countLabel = count === 1 ? '1 answer' : `${count} answers`;
  const agencies = new Set(answers.filter((a) => a.result !== null).map((a) => agencyOf(a.question))).size;
  return (
    <RequestScreen
      followup
      title="Their answers"
      screenMark={sampleMark}
      name={`${countLabel} verified`}
      ask={agencies > 1 ? `Proofs from ${agencies} agencies checked here` : 'Zero-knowledge proof checked here'}
      mark={<Stamp size={48} fill={C.green} check="#FFFFFF" delay={200} />}
      accessLabel="Checked"
      access="Just now"
      lead="Each is valid now. Nothing else was shared."
      note={count < answers.length ? <Note>“Not shared” can mean skipped, or no record. It is not a No.</Note> : undefined}
      actions={done}>
      {answers.map((answer) => <AnswerLine key={answer.question.fact} answer={answer} />)}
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
