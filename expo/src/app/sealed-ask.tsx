import { Redirect, router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { Button } from '../components/glass';
import { Mark } from '../components/marks';
import { RequestScreen } from '../components/request';
import { canScan, CodeScanner } from '../components/scanner';
import { Screen } from '../components/screen';
import { asked, dollars } from '../components/told';
import { Heading, IconTile, Intro, Note, Row, Sheet, Txt } from '../components/ui';
import { feel } from '../feel';
import { useShort } from '../frame';
import { closeFlow } from '../navigation';
import { answerSealed, declineSealed, useWallet } from '../store';
import { C, type } from '../theme';
import { ASK, askIsCurrent, canAnswer, newAsk, parseAsk, present, PROGRAMS } from '../zk/sealed';

const problems = {
  invalid: ['Not a question', 'That code isn’t one this wallet reads. Nothing was shared.'],
  unknown: ['Not a listed question', 'This wallet answers only the questions below. Nothing was shared.'],
  expired: ['That question expired', 'Ask them to show a new code.'],
  cannot: ['Can’t answer that', 'This card doesn’t cover that question. Nothing was shared.'],
  blocked: ['The camera is off', 'Turn it on for this app to scan a code.'],
};

/**
 * A checker asks one question by showing a code. The wallet reads it, shows the person the question and the answer
 * it would give, and only then makes a proof. A question that is not on the list is refused before anything is made.
 */
export default function SealedAsk() {
  const short = useShort();
  const { sealed } = useWallet();
  const [question, setQuestion] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [problem, setProblem] = useState<keyof typeof problems | null>(null);
  const [busy, setBusy] = useState(false);
  const working = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (working.current) clearTimeout(working.current);
  }, []);
  if (!sealed) return <Redirect href="/" />;

  const read = (text: string) => {
    setScanning(false);
    const ask = parseAsk(text);
    const found = typeof ask !== 'object' ? ask : !askIsCurrent(ask) ? 'expired' : !canAnswer(sealed, ask) ? 'cannot' : null;
    setProblem(found);
    if (found) return feel('end', 'warning');
    setQuestion(text);
    feel('tick', 'light');
  };
  const ask = question ? parseAsk(question) : null;

  if (question && typeof ask === 'object' && ask) {
    const under = sealed.amount < ask.limit;
    const answer = () => {
      if (busy) return;
      setBusy(true);
      // A moment for the button to show it is working: the proof takes the phone a few hundred milliseconds.
      working.current = setTimeout(() => {
        try {
          answerSealed(question, present(sealed, question), { under, limit: ask.limit, purpose: ask.purpose });
          router.replace('/sealed-code');
        } catch {
          setBusy(false);
          setQuestion(null);
          setProblem('cannot');
        }
      }, 60);
    };
    const decline = () => {
      declineSealed(ask.purpose);
      closeFlow();
    };
    return (
      <RequestScreen
        title="Income question"
        name={ask.purpose}
        ask={'Asked by ' + ask.verifier}
        mark={<Mark name="irs" size={48} />}
        accessLabel="Uses"
        access={`1 of ${sealed.seals.length} answers`}
        lead="The amount never leaves this device."
        note={<Note>Nothing is sent. They get the answer only by scanning the code you show next.</Note>}
        actions={
          <>
            <Button primary label={busy ? 'Making the proof' : 'Answer with a code'} busy={busy} onPress={answer} />
            <Button label="Don’t answer" disabled={busy} onPress={decline} sound="back" />
          </>
        }>
        <View style={{ borderTopWidth: 1, borderColor: C.hair, paddingVertical: 14, gap: 12 }}>
          <Txt style={type(21, 26, 700)}>{`Was your ${ask.year} adjusted gross income under ${dollars(ask.limit)}?`}</Txt>
          <Txt style={type(15, 21, 400)}>{`Your wallet answers ${under ? 'yes' : 'no'}, with the tax year, your return type and proof it’s true.`}</Txt>
          <Txt style={type(15, 21, 600, C.ink2)}>No income amount, transcript or pay stubs.</Txt>
        </View>
      </RequestScreen>
    );
  }

  const lead = scanning ? 'Hold their code inside the frame.' : canScan ? 'Scan the code a checker shows you.' : 'No camera here, so the pool’s question stands in.';
  return (
    <Screen
      title="Answer a question"
      nav="close"
      lead={lead}
      actions={
        <>
          {canScan && !scanning ? <Button primary label="Scan their code" onPress={() => { setProblem(null); setScanning(true); }} /> : null}
          {scanning
            ? <Button label="Stop scanning" onPress={() => setScanning(false)} sound="back" />
            : <Button primary={!canScan} label="Use the pool’s question" onPress={() => read(newAsk().text)} />}
        </>
      }>
      <Intro>A checker shows a code with one question. You see the question before your wallet answers.</Intro>
      {scanning ? (
        <Sheet mt={short ? 10 : 16} style={{ padding: 10 }}>
          <CodeScanner starts={ASK} height={short ? 210 : 290} onRead={read} onBlocked={() => { setScanning(false); setProblem('blocked'); }} />
        </Sheet>
      ) : null}
      {problem ? (
        <View accessibilityLiveRegion="polite">
          <Sheet mt={short ? 10 : 16}>
            <Row first left={<IconTile name="info" />} title={problems[problem][0]} sub={problems[problem][1]} />
          </Sheet>
        </View>
      ) : null}
      {scanning ? null : (
        <>
          <Heading>Questions this wallet answers</Heading>
          <Sheet>
            {PROGRAMS.map((program, i) => (
              <Row key={program.purpose} first={i === 0} left={<IconTile name="doc" />} title={program.purpose} sub={asked(program) + ' Yes or no.'} />
            ))}
          </Sheet>
          <Note>One question, with a fixed limit. A checker can’t move the limit about to work out your income.</Note>
        </>
      )}
    </Screen>
  );
}
