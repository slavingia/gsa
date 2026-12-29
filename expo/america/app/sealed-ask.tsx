import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { Button } from '../../src/components/glass';
import { Mark } from '../../src/components/marks';
import { RequestScreen } from '../../src/components/request';
import { canScan, CodeScanner } from '../../src/components/scanner';
import { Screen } from '../../src/components/screen';
import { Heading, IconTile, Intro, Note, Row, Sheet, Txt } from '../../src/components/ui';
import { feel } from '../../src/feel';
import { useShort } from '../../src/frame';
import { closeFlow } from '../../src/navigation';
import { SOURCES } from '../../src/sealing';
import { answerSealed, declineSealed, heldSealed, useWallet } from '../../src/store';
import { C, type } from '../../src/theme';
import { ASK, askIsCurrent, canAnswer, inWords, isFact, newAsk, parseAsk, present, programFor, PROGRAMS } from '../../src/zk/sealed';

const problems = {
  invalid: ['Not a question', 'That code isn’t one this wallet reads. Nothing was shared.'],
  unknown: ['Not a listed question', 'This wallet answers only the questions below. Nothing was shared.'],
  expired: ['That question expired', 'Ask them to show a new code.'],
  cannot: ['Can’t answer that', 'This wallet holds nothing sealed for that question. Nothing was shared.'],
  blocked: ['The camera is off', 'Turn it on for this app to scan a code.'],
};

/**
 * A checker asks one question by showing a code. The wallet reads it, shows the person the question and the answer
 * it would give, and only then makes a proof. A question that is not on the list is refused before anything is made.
 */
export default function SealedAsk() {
  const short = useShort();
  const wallet = useWallet();
  const params = useLocalSearchParams<{ fact?: string }>();
  const fact = isFact(params.fact) ? params.fact : 'agi';
  const opened = heldSealed(wallet, fact);
  const [question, setQuestion] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [problem, setProblem] = useState<keyof typeof problems | null>(null);
  const [busy, setBusy] = useState(false);
  const working = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (working.current) clearTimeout(working.current);
  }, []);
  if (!opened) return <Redirect href="/" />;
  const sample = PROGRAMS.find((p) => p.fact === fact)!;
  const held = PROGRAMS.filter((p) => heldSealed(wallet, p.fact));

  // A scanned question is answered from whichever sealed fact it is about, if the wallet holds one.
  const read = (text: string) => {
    setScanning(false);
    const ask = parseAsk(text);
    const from = typeof ask === 'object' ? heldSealed(wallet, ask.fact) : null;
    const found = typeof ask !== 'object' ? ask : !askIsCurrent(ask) ? 'expired' : !from || !canAnswer(from, ask) ? 'cannot' : null;
    setProblem(found);
    if (found) return feel('end', 'warning');
    setQuestion(text);
    feel('tick', 'light');
  };
  const ask = question ? parseAsk(question) : null;

  const sealed = ask && typeof ask === 'object' ? heldSealed(wallet, ask.fact) : null;
  const program = ask && typeof ask === 'object' ? programFor(ask) : undefined;
  if (question && typeof ask === 'object' && ask && sealed && program) {
    const under = sealed.amount < ask.limit;
    const source = SOURCES[ask.fact];
    const says = inWords(program, under).startsWith('Yes') ? 'yes' : 'no';
    const answer = () => {
      if (busy) return;
      setBusy(true);
      // A moment for the button to show it is working: the proof takes the phone a few hundred milliseconds.
      working.current = setTimeout(() => {
        try {
          answerSealed(question, present(sealed, question), { under, limit: ask.limit, purpose: ask.purpose, fact: ask.fact, year: ask.year });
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
        title={ask.fact === 'agi' ? 'Income question' : 'One question'}
        name={ask.purpose}
        ask={'Asked by ' + ask.verifier}
        mark={source.mark ? <Mark name={source.mark} size={48} /> : <IconTile name="health" />}
        accessLabel="Uses"
        access={`1 of ${sealed.seals.length} answers`}
        lead={source.stays}
        note={<Note>Nothing is sent. They get the answer only by scanning the code you show next.</Note>}
        actions={
          <>
            <Button primary label={busy ? 'Making the proof' : 'Answer with a code'} busy={busy} onPress={answer} />
            <Button label="Don’t answer" disabled={busy} onPress={decline} sound="back" />
          </>
        }>
        <View style={{ borderTopWidth: 1, borderColor: C.hair, paddingVertical: 14, gap: 12 }}>
          <Txt style={type(21, 26, 700)}>{program.question}</Txt>
          <Txt style={type(15, 21, 400)}>{ask.fact === 'agi' ? `Your wallet answers ${says}, with the tax year, your return type and proof it’s true.` : `Your wallet answers ${says}, with proof it’s true.`}</Txt>
          <Txt style={type(15, 21, 600, C.ink2)}>{source.withheld}</Txt>
        </View>
      </RequestScreen>
    );
  }

  const lead = scanning ? 'Hold their code inside the frame.' : canScan ? 'Scan the code a checker shows you.' : 'No camera here, so a listed question stands in.';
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
            : <Button primary={!canScan} label={fact === 'agi' ? 'Use the center’s question' : 'Use a listed question'} onPress={() => read(newAsk(sample).text)} />}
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
            {held.map((listed, i) => (
              <Row key={listed.purpose} first={i === 0} left={<IconTile name="doc" />} title={listed.purpose} sub={listed.asked + ' Yes or no.'} />
            ))}
          </Sheet>
          <Note>{held.length === 1 && fact === 'agi' ? 'One question, with a fixed limit. A checker can’t move the limit about to work out your income.' : 'Each question has a fixed limit. A checker can’t move a limit about to work out a number.'}</Note>
        </>
      )}
    </Screen>
  );
}
