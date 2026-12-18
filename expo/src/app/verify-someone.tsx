import { Redirect, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { Segmented, Toggle } from '../components/controls';
import { Button } from '../components/glass';
import { RequestScreen } from '../components/request';
import { Screen } from '../components/screen';
import { IconTile, Intro, Note, Seal, Sheet, Txt } from '../components/ui';
import { feel } from '../feel';
import { useShort } from '../frame';
import { closeFlow } from '../navigation';
import { recordCheck, usePersona, useWallet } from '../store';
import { C, type } from '../theme';
import { available, openOtherPhone, present, sampleMark } from '../verifier/channel';
import { ask } from '../verifier/proof';
import { ages, dollars, grant, incomes, type Answer, type Question } from '../verifier/questions';
import { Ended, QuestionLine, Receipt } from '../verifier/receipt';

type Attempt = ReturnType<typeof ask>;
type Result = Answer[] | 'declined' | 'expired' | 'failed';

function WaitingForAnswers({ attempt, finish }: { attempt: Attempt; finish: (result: Result) => void }) {
  const { request } = attempt;
  const [paired, setPaired] = useState(false);
  const person = usePersona();
  useFocusEffect(useCallback(() => present(attempt, () => setPaired(true), (result) => {
    if (result && result !== 'expired') recordCheck('asked', request, result);
    if (!Array.isArray(result)) feel('tick', 'light');
    finish(result ?? 'failed');
  }), [attempt, finish, request]));
  return (
    <RequestScreen
      followup
      screenMark={sampleMark}
      title={paired ? 'Questions sent' : 'Ask in person'}
      name={person.name}
      mark={<IconTile name="person" size={48} />}
      ask={request.purpose ?? 'Personal request'}
      access="Once"
      accessLabel="Asking"
      note={<Note>{paired ? 'They can skip any question or decline. Give them room to decide.' : 'Open the other phone in a second tab in this browser.'}</Note>}
      lead={paired ? 'Waiting for their decision.' : 'This request lasts five minutes.'}
      actions={paired
        ? <Button label="Cancel request" onPress={closeFlow} sound="back" />
        : <Button primary label="Open the other phone" onPress={() => openOtherPhone(request.asker)} />}>
      {request.questions.map((q) => <QuestionLine key={q.kind} question={q} />)}
    </RequestScreen>
  );
}

function Field({ title, from }: { title: string; from: string }) {
  return (
    <View style={{ gap: 1 }}>
      <Txt style={type(16, 21, 600)}>{title}</Txt>
      <Txt style={type(13.5, 18, 500, C.ink2)}>{from}</Txt>
    </View>
  );
}

export default function VerifySomeone() {
  const { scenario } = useWallet();
  const person = usePersona();
  const short = useShort();
  const [veteran, setVeteran] = useState(false);
  const [age, setAge] = useState(0);
  const [income, setIncome] = useState(0);
  const [attempt, setAttempt] = useState<Attempt>();
  const [result, setResult] = useState<Result>();
  const [nudge, setNudge] = useState(0);
  const finish = useCallback((value: Result) => {
    setAttempt(undefined);
    setResult(value);
  }, []);
  if (!available) return <Redirect href="/" />;
  if (attempt) return <WaitingForAnswers attempt={attempt} finish={finish} />;
  if (result === 'declined') return <Ended title="Declined" message="No answers were shared." />;
  if (result === 'failed' || result === 'expired') return (
    <Ended title={result === 'expired' ? 'Request expired' : 'Couldn’t verify'} message="No answers were saved. You can ask again." retry={() => setResult(undefined)} />
  );
  if (result) return <Receipt answers={result} />;
  const questions: Question[] = [];
  if (veteran) questions.push({ kind: 'veteran' });
  if (age) questions.push(ages[age - 1]);
  if (income) questions.push(incomes[income - 1]);
  const purpose = scenario === 'ask' ? grant : null;
  const count = questions.length;
  const send = () => {
    try {
      setAttempt(ask(person.id, questions, purpose));
    } catch {
      finish('failed');
    }
  };
  const row = { paddingVertical: short ? 8 : 14, gap: short ? 6 : 10, borderColor: C.hair, borderTopWidth: 1 };
  return (
    <Screen
      title="Verify someone"
      nav="close"
      mark={sampleMark}
      lead={count ? 'They see your name and can decline.' : 'Choose at least one question.'}
      nudge={nudge}
      actions={<Button primary label={count === 0 ? 'Ask in person' : `Ask ${count} ${count === 1 ? 'question' : 'questions'}`} disabled={!count} onDisabledPress={() => setNudge(nudge + 1)} onPress={send} sound="send" />}>
      <Intro>{purpose ? 'Veterans under 55. Income under $60,000.' : 'Ask only what you need. You’ll get yes or no.'}</Intro>
      <Sheet mt={short ? 10 : 18} style={{ paddingHorizontal: 16, paddingBottom: 2 }}>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: short ? 10 : 16 }}>
          <Seal size={38} />
          <View style={{ flex: 1, gap: 2 }}>
            <Txt style={type(18, 23, 700)}>{person.name}</Txt>
            <Txt style={type(14, 19, 400, C.ink2)}>{purpose ?? 'Asking as yourself'}</Txt>
          </View>
        </View>
        <View style={[row, { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}>
          <Field title="Veteran status" from="VA" />
          <Toggle label="Ask about veteran status" value={veteran} onChange={setVeteran} />
        </View>
        <View style={row}>
          <Field title="Age" from="State or passport" />
          <Segmented inset label="Age" options={['Skip', ...ages.map((q) => q.under ? `Under ${q.limit}` : `${q.limit}+`)]} index={age} onChange={setAge} />
        </View>
        <View style={row}>
          <Field title="2025 household income" from="IRS · Under this amount" />
          <Segmented inset label="2025 household income under" options={['Skip', ...incomes.map((q) => dollars(q.limit))]} index={income} onChange={setIncome} />
        </View>
      </Sheet>
      <Note>{purpose ? 'Ask only what you need. One limit per topic.' : 'One age limit and one income limit per person.'}</Note>
    </Screen>
  );
}
