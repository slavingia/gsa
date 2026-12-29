import { router, useFocusEffect, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';

import { inPhone } from '../../src/apps/phone';
import { Answers, useAnswers, type Source } from '../../src/components/checks';
import { Button } from '../../src/components/glass';
import { Mark } from '../../src/components/marks';
import { RequestScreen } from '../../src/components/request';
import { Screen } from '../../src/components/screen';
import { Intro, Note, Row, Sheet, Txt } from '../../src/components/ui';
import { feel } from '../../src/feel';
import { closeFlow } from '../../src/navigation';
import { askIrsApp } from '../../src/proof/income-app';
import { limitText, program, type IncomeProof, type Outcome } from '../../src/proof/income';
import { installedIssuer, openWebWallet, paired, switchForProof } from '../../src/proof/simulator';
import { openIssuer, saveIncome, takeIncomeReply, useWallet } from '../../src/store';
import { C, type } from '../../src/theme';

const checks: Source[] = [
  { title: 'IRS signature', sub: 'Checked on this device', left: <Mark name="irs" size={40} />, result: 'Verified' },
  { title: 'Your request', sub: 'Marshall White Center · 2025 · ' + limitText, icon: 'doc', result: 'Matches' },
];

function Verified({ proof }: { proof: IncomeProof }) {
  const focused = useIsFocused();
  const step = useAnswers(checks.length, {
    onLast() {
      if (focused) saveIncome(proof);
    },
    onDone() {
      if (!focused) return;
      feel('success', 'success');
      router.replace({ pathname: '/income', params: { added: '1' } });
    },
  });
  return (
    <Screen title="Checking proof" lead="The answer stays on this device.">
      <Answers sources={checks} step={step} />
    </Screen>
  );
}

const outcomes = {
  declined: ['Nothing shared', 'You declined the request. The center received nothing.'],
  offline: ['IRS app unavailable', 'We couldn’t open the IRS app on this device. No proof was added.'],
  unavailable: ['No proof available', 'The IRS app didn’t send an answer or a reason.'],
  mismatch: ['Different request', 'The signature is valid, but the answer was for a different request. No proof was added.'],
  invalid: ['Proof not accepted', 'We couldn’t verify this answer for your request. No proof was added.'],
  other: ['Another way', 'You can ask for the scholarship without using an app.'],
};

export default function IncomeRequest() {
  const { income, personaId } = useWallet();
  const { rejected } = useLocalSearchParams<{ rejected?: string }>();
  const [reply] = useState(takeIncomeReply);
  const [result, setResult] = useState<IncomeProof | Outcome | 'other' | 'waiting'>(reply ? 'waiting' : paired && rejected ? 'invalid' : 'back');
  const [busy, setBusy] = useState(false);
  const opening = useRef<AbortController | null>(null);
  const cancel = useCallback(() => {
    opening.current?.abort();
    opening.current = null;
  }, []);
  useFocusEffect(useCallback(() => cancel, [cancel]));
  useEffect(() => {
    if (!reply) return;
    let active = true;
    reply.then((answer) => {
      if (!active) return;
      if (answer === 'declined') saveIncome(answer);
      setResult(answer);
    });
    return () => { active = false; };
  }, [reply]);

  const ask = async () => {
    if (opening.current) return;
    const controller = new AbortController();
    opening.current = controller;
    setBusy(true);
    if (inPhone) {
      const result = await askIrsApp(controller.signal);
      if (opening.current !== controller) return;
      opening.current = null;
      setBusy(false);
      if (result === 'declined') saveIncome(result);
      setResult(result);
      return;
    }
    if (Platform.OS !== 'web') {
      const keys = await installedIssuer();
      if (opening.current !== controller) return;
      let result: IncomeProof | Outcome = 'offline';
      if (keys && personaId === 'jordan') {
        result = await switchForProof(keys, controller.signal);
      } else if (!keys) {
        const timer = setTimeout(() => controller.abort(), 4000);
        const opened = await openWebWallet(controller.signal);
        clearTimeout(timer);
        if (opened) result = 'back';
      }
      if (opening.current !== controller) return;
      opening.current = null;
      setBusy(false);
      if (result === 'declined') saveIncome(result);
      setResult(result);
      return;
    }
    const timer = setTimeout(() => controller.abort(), 4000);
    const opened = await openIssuer(controller.signal);
    clearTimeout(timer);
    if (!opened && opening.current === controller) {
      opening.current = null;
      setBusy(false);
      setResult('offline');
    }
  };

  if (typeof result === 'object') return <Verified proof={result} />;
  if (result === 'waiting') return <Screen title="Checking proof"><Answers sources={checks} step={0} /></Screen>;
  if (result !== 'back') {
    const [title, message] = outcomes[result];
    return (
      <Screen
        title={title}
        nav="close"
        lead={income ? 'Your earlier proof is unchanged.' : 'Your wallet sent nothing to the center.'}
        actions={
          <>
            <Button primary label="Done" onPress={closeFlow} sound="back" />
            <Button label="Review the request" onPress={() => setResult('back')} />
          </>
        }>
        <Intro>{message}</Intro>
        <Sheet mt={16}>
          <Row first title="At the front desk" sub="Bring the application to the Marshall White Center, 222 28th Street, Ogden, or email it." />
          <Row title="What to bring" sub="One proof of income, such as a W-2, a pay statement or a tax return, and one that you live in Ogden." />
        </Sheet>
        <Note>If you earn less now than in 2025, a recent pay statement is one of the papers they accept.</Note>
      </Screen>
    );
  }
  return (
    <RequestScreen
      title="Proof of income"
      name={program.purpose}
      ask="For a youth program in Ogden"
      mark={<Mark name="irs" size={48} />}
      accessLabel="Card valid for"
      access="30 days"
      lead="The proof stays on this device."
      note={<Note>{income ? 'A new proof will replace your current card only if you approve.' : 'The limit for a family of four. You choose if and when to show it.'}</Note>}
      actions={
        <>
          <Button primary label={busy ? 'Opening IRS app' : 'Open IRS app'} busy={busy} onPress={ask} />
          {busy && Platform.OS !== 'web'
            ? <Button label="Cancel request" onPress={() => { cancel(); setBusy(false); }} sound="back" />
            : <Button label="Prove it another way" disabled={busy} onPress={() => setResult('other')} />}
        </>
      }>
      <View style={{ borderTopWidth: 1, borderColor: C.hair, paddingVertical: 14, gap: 12 }}>
        <Txt style={type(21, 26, 700)}>{`Was your 2025 adjusted gross income ${limitText}?`}</Txt>
        <Txt style={type(15, 21, 400)}>The IRS app shows you the answer first. If you agree, it sends your wallet a signed yes or no, the tax year, return status and dates.</Txt>
        <Txt style={type(15, 21, 600, C.ink2)}>No income amount, transcript or pay stubs.</Txt>
      </View>
    </RequestScreen>
  );
}
