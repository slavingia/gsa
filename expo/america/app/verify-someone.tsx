import { Redirect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { Chip, Toggle } from '../../src/components/controls';
import { Button } from '../../src/components/glass';
import { Tap } from '../../src/components/motion';
import { Screen } from '../../src/components/screen';
import { chevron, Heading, Icon, Intro, Note, Row, Sheet, Txt } from '../../src/components/ui';
import { useShort } from '../../src/frame';
import { scenario as scenarioRow } from '../../src/scenarios';
import { recordCheck, usePersona, useWallet } from '../../src/store';
import { C, type } from '../../src/theme';
import { available, sampleMark } from '../../src/verifier/channel';
import { Code, useExpiry } from '../../src/verifier/code';
import { AGENCIES, COMING, everyLine, FACTS, fact, factsFrom, lineChip, pickerOrder, type AgencyId, type Fact } from '../../src/verifier/facts';
import { ask } from '../../src/verifier/proof';
import { ask as line, CAP, heavy, LINES, PRESETS, relief, reliefQuestions, sameQuestion, source, topic, topicKey, type Answer, type Preset, type Question } from '../../src/verifier/questions';
import { AgencyMark, Ended, Receipt } from '../../src/verifier/receipt';
import { requestBytes } from '../../src/verifier/request';

type Attempt = ReturnType<typeof ask>;
type Result = Answer[] | 'declined' | 'expired' | 'failed';
type Pane = 'home' | 'add' | 'coming' | AgencyId;

function ShowRequest({ attempt, finish }: { attempt: Attempt; finish: (result: Result) => void }) {
  const { request } = attempt;
  const [bytes] = useState(() => requestBytes(request));
  const expire = useCallback(() => finish('expired'), [finish]);
  useExpiry(request.expires, expire);
  const accept = useCallback((bytes: Uint8Array) => {
    const result = attempt.open(bytes);
    if (!result) return false;
    recordCheck('asked', request, result);
    finish(result);
    return true;
  }, [attempt, finish, request]);
  return <Code request={request} bytes={bytes} accept={accept} />;
}

const RELIEF: Preset = { id: 'relief', title: relief, sub: 'Income under $44,221 · Veteran · Rating 10% or more', purpose: relief, questions: reliefQuestions };
const same = (a: Question[], b: Question[]) => a.length === b.length && a.every((q, i) => sameQuestion(q, b[i]));
const sorted = (questions: Question[]) => questions.slice().sort((a, b) => fact(a.fact).code - fact(b.fact).code);

function FactRow({ f, chosen, full, change, first }: { f: Fact; chosen: Question[]; full: boolean; change: (next: Question | null, f: Fact) => void; first: boolean }) {
  const short = useShort();
  const current = chosen.find((q) => q.fact === f.id);
  const weighty = heavy({ fact: f.id }) && chosen.filter(heavy).length >= LINES;
  const blocked = (full || weighty) && !chosen.some((q) => topicKey(q) === topicKey({ fact: f.id }));
  const box = { paddingVertical: short ? 8 : 11, borderColor: C.hair, borderTopWidth: first ? 0 : 1 };
  if (f.shape !== 'threshold') {
    return (
      <View style={[box, { flexDirection: 'row', alignItems: 'center', gap: 10 }]}>
        <View style={{ flex: 1, gap: 1 }}>
          <Txt style={type(16, 21, 600)}>{f.name}</Txt>
          <Txt style={type(13.5, 18, 400, C.ink2)}>{f.shape === 'value' ? 'They see the number itself' : 'Yes or no'}</Txt>
        </View>
        <Toggle label={`Ask: ${f.asks}`} value={!!current} disabled={blocked} onChange={(on) => change(on ? { fact: f.id } : null, f)} />
      </View>
    );
  }
  return (
    <View style={[box, { gap: 4 }]}>
      <Txt style={type(16, 21, 600)}>{f.name}</Txt>
      <View accessibilityRole="radiogroup" accessibilityLabel={f.name} style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 8 }}>
        {everyLine(f).map((l, i) => {
          const option = line(f.id, i);
          const on = !!current && sameQuestion(current, option);
          // A program’s own limit shows only while its check is the one chosen.
          if (i >= f.lines.length && !on) return null;
          return <Chip key={i} role="checkbox" label={lineChip(f, l)} name={topic(option)} selected={on} disabled={blocked} onPress={() => change(on ? null : option, f)} />;
        })}
      </View>
    </View>
  );
}

export default function VerifySomeone() {
  const { scenario } = useWallet();
  const person = usePersona();
  const short = useShort();
  const presets = scenario === 'ask' ? [RELIEF, ...PRESETS] : PRESETS;
  const [chosen, setChosen] = useState<Question[]>(() => presets.find((p) => p.id === (scenario && scenarioRow(scenario).preset))?.questions ?? []);
  const [view, setView] = useState<Pane>('home');
  const [attempt, setAttempt] = useState<Attempt>();
  const [result, setResult] = useState<Result>();
  const [nudge, setNudge] = useState(0);
  const finish = useCallback((value: Result) => {
    setAttempt(undefined);
    setResult(value);
  }, []);
  if (!available) return <Redirect href="/" />;
  if (attempt) return <ShowRequest attempt={attempt} finish={finish} />;
  if (result === 'declined') return <Ended title="Declined" message="No answers were shared." />;
  if (result === 'failed' || result === 'expired') return (
    <Ended title={result === 'expired' ? 'Request expired' : 'Couldn’t verify'} message="No answers were saved. You can ask again." retry={() => setResult(undefined)} />
  );
  if (result) return <Receipt answers={result} />;
  const preset = presets.find((p) => same(p.questions, chosen));
  const count = chosen.length;
  const full = count >= CAP;
  const change = (next: Question | null, f: Fact) => {
    const rest = chosen.filter((q) => topicKey(q) !== topicKey({ fact: f.id }));
    setChosen(sorted(next ? [...rest, next] : rest));
  };
  const send = () => {
    try {
      setAttempt(ask(person.id, chosen, preset?.purpose ?? null));
    } catch {
      finish('failed');
    }
  };
  const done = <Button primary label="Done" onPress={() => setView(view === 'coming' ? 'add' : 'home')} />;

  if (view === 'coming') return (
    <Screen title="Coming later" nav="close" mark={sampleMark} lead="These can’t be asked yet." actions={done}>
      {COMING.map((group) => (
        <View key={group.title}>
          <Heading>{group.title}</Heading>
          <Intro>{group.about}</Intro>
          <Sheet mt={8}>
            {group.facts.map((f, i) => <Row key={f.name} first={i === 0} minHeight={56} title={f.name} sub={`${f.source} · ${f.why}`} />)}
          </Sheet>
        </View>
      ))}
    </Screen>
  );

  if (view === 'add') return (
    <Screen title="Add a question" nav="close" mark={sampleMark} lead={full ? `${CAP} questions is the most one code holds.` : 'Each answer comes from the agency that holds it.'} actions={done}>
      <Sheet mt={short ? 8 : 16}>
        {pickerOrder.map((agency, i) => {
          const picked = chosen.filter((q) => fact(q.fact).agency === agency).length;
          const total = factsFrom(agency).length;
          return (
            <Row key={agency} first={i === 0} minHeight={62} left={<AgencyMark agency={agency} size={36} />} title={AGENCIES[agency].full}
              sub={`${total} facts${picked ? ` · ${picked} chosen` : ''}`} right={chevron} onPress={() => setView(agency)} />
          );
        })}
      </Sheet>
      <Sheet mt={12}>
        <Row first minHeight={62} title="Coming later" sub="Medicaid, SNAP, citizenship and 18 more" right={chevron} onPress={() => setView('coming')} />
      </Sheet>
    </Screen>
  );

  if (view !== 'home') {
    const facts = factsFrom(view);
    return (
      <Screen title={AGENCIES[view].name} nav="close" mark={sampleMark} lead={full ? `${CAP} questions is the most one code holds.` : `${count} of ${CAP} chosen. Two lines at most.`} actions={done}>
        <Sheet mt={short ? 8 : 16} style={{ paddingHorizontal: 16, paddingVertical: 4 }}>
          {facts.map((f, i) => <FactRow key={f.id} f={f} chosen={chosen} full={full} change={change} first={i === 0} />)}
        </Sheet>
        <Note>{`${AGENCIES[view].full} signs each fact. You get yes or no, never the record.`}</Note>
      </Screen>
    );
  }

  return (
    <Screen
      title="Verify someone"
      nav="close"
      mark={sampleMark}
      lead={count ? 'They see your name and can decline.' : 'Choose a check, or add a question.'}
      nudge={nudge}
      actions={<Button primary label={count === 0 ? 'Choose what to ask' : `Ask ${count} ${count === 1 ? 'question' : 'questions'}`} disabled={!count} onDisabledPress={() => setNudge(nudge + 1)} onPress={send} sound="send" />}>
      <Intro>Ask only what you need. You get yes or no from the agency that knows.</Intro>
      <Heading mt={short ? 10 : 16}>Common checks</Heading>
      <Sheet style={{ paddingHorizontal: 12, paddingVertical: 6 }}>
        <View accessibilityRole="radiogroup" accessibilityLabel="Common checks" style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 8 }}>
          {presets.map((p) => <Chip key={p.id} role="radio" label={p.title} name={`${p.title}: ${p.sub}`} selected={preset === p} onPress={() => setChosen(p.questions)} />)}
        </View>
      </Sheet>
      <Heading mt={short ? 10 : 16}>{count ? `You’ll ask · ${count} of ${CAP}` : 'You’ll ask'}</Heading>
      <Sheet>
        {chosen.map((q, i) => (
          <Row key={q.fact} first={i === 0} minHeight={58} left={<AgencyMark agency={fact(q.fact).agency} size={32} />} title={topic(q)}
            sub={fact(q.fact).shape === 'value' ? `${source(q)} · The number is shown` : `${source(q)} · Yes or no`}
            right={(
              <Tap accessibilityRole="button" accessibilityLabel={`Remove ${topic(q)}`} onPress={() => setChosen(chosen.filter((c) => c !== q))} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -10 }}>
                <Icon name="close" size={18} color={C.ink2} />
              </Tap>
            )} />
        ))}
        {full ? null : (
          <Row first={!count} minHeight={58} left={<View style={{ width: 32, alignItems: 'center' }}><Icon name="plus" size={20} color={C.blue} /></View>}
            title={count ? 'Add another question' : 'Add a question'} sub={`${FACTS.filter((f) => pickerOrder.includes(f.agency)).length} facts from ${pickerOrder.length} agencies`} right={chevron} onPress={() => setView('add')} />
        )}
      </Sheet>
      <Note>{preset ? `${person.name} asks for “${preset.purpose}.” The purpose isn’t verified.` : `Asking as ${person.name}. Two lines and ${CAP} questions at most.`}</Note>
    </Screen>
  );
}
