import { useIsFocused } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Platform, View } from 'react-native';

import { Toggle } from '../../src/components/controls';
import { Button } from '../../src/components/glass';
import { RequestScreen } from '../../src/components/request';
import { Icon, Note, Seal, Txt } from '../../src/components/ui';
import { PERSONAS } from '../../src/data';
import { useShort } from '../../src/frame';
import { chooseAnswers, recordCheck, useWallet } from '../../src/store';
import { C, type } from '../../src/theme';
import { UNLOCK } from '../../src/unlock';
import { sampleMark } from '../../src/verifier/channel';
import { Code, useExpiry } from '../../src/verifier/code';
import { Approval } from '../../src/verifier/optics';
import { answer, seal } from '../../src/verifier/proof';
import { current } from '../../src/verifier/request';
import { fact } from '../../src/verifier/facts';
import { grant } from '../../src/verifier/questions';
import { agencyOf, changedLimit, held, matches, meaning, questionText, type Answer, type Request } from '../../src/verifier/questions';
import { AnswerLine, Ended, outcome, QuestionLine } from '../../src/verifier/receipt';
import { sampleRecords } from '../../src/verifier/samples';

type Result = { bytes: Uint8Array; answerCount: number } | 'failed' | 'expired';

type Preview = Answer & { state?: 'locked' | 'none' | 'absent' };

function disclosure(first: string, preview: Preview[], on: boolean[]) {
  const limited = preview.some((a) => a.state === 'locked');
  const negative = preview.filter((a) => a.result === false);
  const number = preview.find((a, i) => a.value !== undefined && on[i]);
  const missing = preview.some((a) => a.state === 'none' || a.state === 'absent');
  if (negative.length) {
    const facts = negative.map((a) => meaning(a.question)).join(' and ');
    if (negative.length > 1) return `Sharing every “No” tells ${first} ${facts}.`;
    const sent = on[preview.indexOf(negative[0])];
    const warning = `“No” ${sent ? 'tells' : 'would tell'} ${first} ${facts}.`;
    return limited ? `One limit per topic. ${warning}` : `${warning} The record stays private.`;
  }
  if (limited) return `${first} already asked about a different limit. Only one per topic is allowed.`;
  if (number) return `${first} sees the number ${number.value} itself, not only yes or no.`;
  if (missing) return `${first} sees “Not shared,” the same as a skipped question.`;
  return 'Only yes or no leaves your phone. The records stay private.';
}

function Review({ request, finish }: { request: Request; finish: (result: Result) => void }) {
  const { asker, purpose, questions } = request;
  const { first, name } = PERSONAS[asker];
  const short = useShort();
  const { incoming, log, scenario, personaId, facts } = useWallet();
  const records = useMemo(() => {
    try {
      return sampleRecords(personaId, scenario === 'answer-no');
    } catch {
      return null;
    }
  }, [personaId, scenario]);
  const history = log.flatMap((entry) => entry.check ?? []);
  const locked = questions.map((q) => changedLimit(history, asker, q));
  const preview: Preview[] = records ? questions.map((question, i) => {
    const attribute = held(records, question);
    if (!facts.includes(agencyOf(question))) return { question, result: null, state: 'absent' };
    if (!attribute) return { question, result: null, state: 'none' };
    if (locked[i]) return { question, result: null, state: 'locked' };
    const shown = fact(question.fact).shape === 'value' ? { value: attribute.value } : {};
    return { question, result: matches(question, attribute.value), ...shown };
  }) : [];
  const open = preview.some((a) => !a.state);
  const on = preview.map((a, i) => !a.state && (incoming?.choices?.[i] ?? a.result === true));
  const [nudge, setNudge] = useState(0);
  const [face, setFace] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const count = on.filter(Boolean).length;
  const prepare = (declined: boolean) => {
    if (!current(request)) return finish('expired');
    try {
      const payload = declined ? 'declined' : records && answer(request, records, on);
      if (!payload) return;
      const bytes = seal(request, payload);
      const result = declined ? 'declined' : preview.map((a, i): Answer => on[i] ? { question: a.question, result: a.result, ...(a.value === undefined ? {} : { value: a.value }) } : { question: a.question, result: null });
      recordCheck('answered', request, result);
      finish({ bytes, answerCount: declined ? 0 : count });
    } catch {
      finish('failed');
    }
  };
  const label = Platform.OS === 'android'
    ? count ? `Show ${count} ${count === 1 ? 'answer' : 'answers'}` : 'Show answers'
    : count ? `Show ${count} with ${UNLOCK}` : `Show with ${UNLOCK}`;
  const lead = cancelled ? 'Nothing shared. Try again or decline.' : count ? 'Choose which answers go in your code.'
    : !open ? 'Nothing here can be answered. You can decline.' : 'Turn on an answer or decline.';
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
      lead={records ? lead : 'Couldn’t confirm your records. Nothing shared.'}
      nudge={nudge}
      note={records ? <Note>{disclosure(first, preview, on)}</Note> : undefined}
      overlay={face ? <Approval onPassed={() => prepare(false)} onCancel={() => { setFace(false); setCancelled(true); }} /> : null}
      actions={!records || !open ? <Button label="Decline" onPress={() => prepare(true)} sound="back" /> : (
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Button primary label={label} busy={face} disabled={!count} onDisabledPress={() => setNudge(nudge + 1)} onPress={() => setFace(true)} sound="send" />
          </View>
          <View style={{ width: 106 }}>
            <Button label="Decline" disabled={face} onPress={() => prepare(true)} sound="back" />
          </View>
        </View>
      )}>
      {purpose ? (
        <View style={{ borderTopWidth: 1, borderColor: C.hair, paddingVertical: short ? 7 : 12 }}>
          <Txt style={type(14, 19, 500)}>{purpose === grant ? `${first} says it’s for the ${purpose}. The organization isn’t verified.` : `${first} says it’s for “${purpose}.” That isn’t verified.`}</Txt>
        </View>
      ) : null}
      {records ? preview.map((a, i) => (
        <AnswerLine key={a.question.fact} answer={a} muted={!on[i]} state={a.state}
          control={a.state === 'locked' ? <Icon name="lock" size={20} color={C.ink2} /> : a.state ? null
            : <Toggle label={`Share “${outcome(a.result, a.value)}” for “${questionText(a.question)}”`} disabled={face} value={on[i]} onChange={(value) => chooseAnswers(request, on.map((v, j) => j === i ? value : v))} />} />
      )) : questions.map((q) => <QuestionLine key={q.fact} question={q} />)}
    </RequestScreen>
  );
}

export default function AnswerRequest() {
  const { incoming } = useWallet();
  const [request] = useState(incoming?.request);
  const [result, setResult] = useState<Result>();
  const focused = useIsFocused();
  const expire = useCallback(() => setResult('expired'), []);
  useExpiry(request?.expires, expire);
  if (result === 'expired' || !request) return <Ended title="Request expired" message="Ask for a new request to try again." />;
  if (result === 'failed') return <Ended title="Couldn’t answer" message="Nothing was shared. You can try again or decline." retry={() => setResult(undefined)} />;
  if (result) return <Code request={request} {...result} />;
  if (request !== incoming?.request) return <Ended title="Request ended" message="Nothing was shared. Ask for a new request to try again." />;
  return focused ? <Review request={request} finish={setResult} /> : null;
}
