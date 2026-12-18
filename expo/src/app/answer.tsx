import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Toggle } from '../components/controls';
import { FaceCheck } from '../components/face-check';
import { Button } from '../components/glass';
import { RequestScreen } from '../components/request';
import { Icon, Note, Seal, Txt } from '../components/ui';
import { PERSONAS } from '../data';
import { useShort } from '../frame';
import { chooseAnswers, recordCheck, useWallet } from '../store';
import { C, type } from '../theme';
import { sampleMark, sampleRecords, sendReply } from '../verifier/channel';
import { answer, current, seal } from '../verifier/proof';
import { changedLimit, dollars, matches, questionText, type Answer, type Question, type Records, type Request } from '../verifier/questions';
import { AnswerLine, Ended, outcome, QuestionLine, Receipt } from '../verifier/receipt';

type Result = Answer[] | 'declined' | 'failed';

function meaning(question: Question) {
  if (question.kind === 'income') return `your household income was at least ${dollars(question.limit)}`;
  if (question.kind === 'age') return `you’re ${question.under ? 'at least' : 'under'} ${question.limit}`;
  return 'you aren’t a veteran';
}

function disclosure(first: string, preview: Answer[], on: boolean[]) {
  const limited = preview.some((a) => a.result === null);
  const negative = preview.filter((a) => a.result === false);
  if (!negative.length) return limited
    ? `${first} already asked about a different limit. Only one per topic is allowed.`
    : 'Your birth date, income amount, service record and ID number stay private.';
  const facts = negative.map((a) => meaning(a.question)).join(' and ');
  if (negative.length > 1) return `Sharing both “No” answers tells ${first} ${facts}.`;
  const sent = on[preview.indexOf(negative[0])];
  const warning = `“No” ${sent ? 'tells' : 'would tell'} ${first} ${facts}.`;
  return limited ? `One limit per topic. ${warning}` : `${warning} The record stays private.`;
}

function Review({ request, finish }: { request: Request; finish: (result: Result) => void }) {
  const { asker, purpose, questions } = request;
  const { first, name } = PERSONAS[asker];
  const short = useShort();
  const { incoming, log, scenario } = useWallet();
  const [records, setRecords] = useState<Records | null>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    sampleRecords(scenario, controller.signal).then(setRecords, () => {
      if (!controller.signal.aborted) setRecords(null);
    });
    return () => controller.abort();
  }, [scenario, attempt]);
  const retry = () => {
    setRecords(undefined);
    setAttempt(attempt + 1);
  };
  const history = log.flatMap((entry) => entry.check ?? []);
  const locked = questions.map((q) => changedLimit(history, asker, q));
  const preview = records ? questions.map((question, i) => {
    const { issuer, value } = records.attributes[question.kind];
    return { question, issuer, result: locked[i] ? null : matches(question, value) };
  }) : [];
  const on = preview.map((a, i) => !locked[i] && (incoming?.choices?.[i] ?? a.result === true));
  const [nudge, setNudge] = useState(0);
  const [face, setFace] = useState(false);
  const count = on.filter(Boolean).length;
  const send = (declined: boolean) => {
    if (!current(request)) return finish('failed');
    try {
      const payload = declined ? 'declined' : records && answer(request, records, on);
      if (!payload) return;
      sendReply(request, seal(request, payload));
      const result = declined ? 'declined' : preview.map((a, i) => on[i] ? a : { question: a.question, result: null });
      recordCheck('answered', request, result);
      finish(result);
    } catch {
      finish('failed');
    }
  };
  const lead = count ? 'Only answers left on will be sent.'
    : locked.every(Boolean) ? 'These limits are locked. You can decline.' : 'Turn on an answer or decline.';
  return (
    <RequestScreen
      followup
      title="Review answers"
      screenMark={sampleMark}
      mark={<Seal size={48} />}
      name={name}
      ask="Verified name · Personal request"
      accessLabel="Share"
      access="Once"
      lead={records ? lead : records === null ? 'Couldn’t confirm your records. Nothing sent.' : 'Checking your records on this phone.'}
      nudge={nudge}
      note={records ? <Note>{disclosure(first, preview, on)}</Note> : undefined}
      overlay={face ? <FaceCheck onPassed={() => send(false)} /> : null}
      actions={locked.every(Boolean) ? <Button label="Decline" onPress={() => send(true)} sound="back" /> : (
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            {records === null ? <Button primary label="Try again" onPress={retry} /> : (
              <Button primary label={count ? `Send ${count} with Face ID` : 'Send with Face ID'} busy={face} disabled={!count} onDisabledPress={() => setNudge(nudge + 1)} onPress={() => setFace(true)} sound="send" />
            )}
          </View>
          <View style={{ width: 106 }}>
            <Button label="Decline" disabled={face} onPress={() => send(true)} sound="back" />
          </View>
        </View>
      )}>
      {purpose ? (
        <View style={{ borderTopWidth: 1, borderColor: C.hair, paddingVertical: short ? 7 : 12 }}>
          <Txt style={type(14, 19, 500)}>{`${first} says it’s for the ${purpose}. The organization isn’t verified.`}</Txt>
        </View>
      ) : null}
      {records ? preview.map((a, i) => (
        <AnswerLine key={a.question.kind} answer={a} muted={!on[i]} control={locked[i]
          ? <Icon name="lock" size={20} color={C.ink2} />
          : <Toggle label={`Share “${outcome(a.result)}” for “${questionText(a.question)}”`} disabled={face} value={on[i]} onChange={(value) => chooseAnswers(request, on.map((v, j) => j === i ? value : v))} />} />
      )) : questions.map((q) => <QuestionLine key={q.kind} question={q} />)}
    </RequestScreen>
  );
}

export default function AnswerRequest() {
  const { incoming } = useWallet();
  const [request] = useState(incoming?.request);
  const [result, setResult] = useState<Result>();
  const focused = useIsFocused();
  if (request && result === 'declined') return <Ended title="You declined" message={`${PERSONAS[request.asker].name} sees only “Declined.” No answers were sent.`} />;
  if (request && Array.isArray(result)) return <Receipt answers={result} to={PERSONAS[request.asker].name} />;
  if (!request || request !== incoming?.request) return <Ended title="Request ended" message="Nothing was shared. Ask for a new request to try again." />;
  if (result === 'failed') return <Ended title="Couldn’t answer" message="Your answers weren’t sent. You can try again or decline." retry={() => setResult(undefined)} />;
  return focused ? <Review request={request} finish={setResult} /> : null;
}
