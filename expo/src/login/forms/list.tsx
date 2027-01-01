import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Platform, TextInput, View } from 'react-native';

import { feel } from '../../feel';
import { C, look, type } from '../../theme';
import { Card, Frame, Go, Note, Say } from '../benefits/parts';
import { Pair, Quiet, Sign } from '../push/parts';
import { unlock, unlocks } from '../push/unlock';
import { Alert, Button, Screen } from '../ui';
import { ServerError } from '../wire';
import { fills, timed } from '../words';
import type { AgencyKey, Sent } from './client';
import { comeBackTo, formIn, holdForm } from './held';
import { forms, kept } from './here';
import { Facts } from './questions';
import type { Kept } from './seal';
import { readThread, reply, type Said } from './send';
import { F } from './words';

const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));

const day = (iso: string) => {
  const at = new Date(iso);
  return Number.isNaN(at.getTime()) ? '' : at.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
};
const standing = ({ status, at, until }: Sent) => fills(F.list.status[status], day(status === 'expired' ? until : at));
const news = (n: number) => (n === 1 ? fills(F.entryNew.one, n) : fills(F.entryNew.more, n));
const why = (problem: unknown) => (problem instanceof ServerError ? (F.failed[problem.code] ?? F.failed.other) : F.failed.other);

function Box({ label, value, wrong, url, onChange, onSubmit }: { label: string; value: string; wrong: boolean; url?: boolean; onChange: (text: string) => void; onSubmit?: () => void }) {
  return (
    <View style={{ gap: 6 }}>
      <Say style={type(15, 20, 600, look().title)}>{label}</Say>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChange}
        onSubmitEditing={onSubmit}
        autoCapitalize={url ? 'none' : 'sentences'}
        autoCorrect={!url}
        keyboardType={url ? 'url' : 'default'}
        multiline={!url}
        maxFontSizeMultiplier={2}
        {...(Platform.OS === 'web' ? ({ dataSet: { cap: '2' } } as object) : null)}
        style={[type(17, 23, 500, C.ink), { minHeight: url ? 52 : 92, borderRadius: 12, borderWidth: 2, borderColor: wrong ? C.red : look().quiet, backgroundColor: look().sheet, paddingHorizontal: 12, paddingVertical: 10, textAlignVertical: url ? 'center' : 'top' }, Platform.OS === 'web' ? ({ outlineOffset: 2 } as object) : null]}
      />
    </View>
  );
}

/** What the person has sent, and a way in for a link. `hostedForms` guards the route. */
export default function List() {
  const [all, setAll] = useState<Sent[] | null>(null);
  const [out, setOut] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState('');
  const [bad, setBad] = useState(false);
  const [one, setOne] = useState<Sent | null>(null);

  const load = useCallback(async () => {
    if (!forms) return router.replace('/');
    setError(null);
    try {
      setAll(await forms.sent());
    } catch (problem) {
      if (problem instanceof ServerError && problem.code === 'unauthorized') setOut(true);
      else setError(F.list.failed);
    }
  }, []);
  useEffect(() => {
    const soon = setTimeout(load, 0);
    return () => clearTimeout(soon);
  }, [load]);

  const follow = () => {
    const id = formIn(link);
    if (!id) {
      feel('nope');
      return setBad(true);
    }
    holdForm(id);
    router.push('/form');
  };

  if (one) return <Thread sent={one} onBack={() => { setOne(null); load(); }} />;

  if (out) {
    const signIn = () => {
      comeBackTo('/forms');
      router.replace('/');
    };
    return <Screen title={F.list.out} action={<Pair><Button label={F.list.signIn} onPress={signIn} /><Quiet label={F.close} onPress={leave} /></Pair>} />;
  }
  if (!all) return <Screen title={error ? F.list.title : F.wait} alert={error} action={error ? <Pair><Button label={F.again} onPress={load} /><Quiet label={F.close} onPress={leave} /></Pair> : undefined} />;

  return (
    <Frame title={all.length ? F.list.title : F.list.none} line={all.length ? F.list.line : F.list.noneLine} back={F.close} onBack={leave} action={<Button label={F.list.go} onPress={follow} />}>
      {all.length ? (
        <Card label={F.list.title}>
          {all.map((sent, index) => (
            <Go key={sent.id} first={index === 0} title={sent.form.name} sub={`${sent.agency} · ${sent.waiting ? news(sent.waiting) : standing(sent)}`} onPress={() => setOne(sent)} />
          ))}
        </Card>
      ) : null}
      {bad ? <Alert>{F.list.notLink}</Alert> : null}
      <Box url label={F.list.link} value={link} wrong={bad} onSubmit={follow} onChange={(text) => { setLink(text); setBad(false); }} />
    </Frame>
  );
}

const STATUS = { submitted: F.thread.waiting, acknowledged: F.thread.had, expired: F.thread.expired };

function Message({ said, agency }: { said: Said; agency: string }) {
  const { word } = said;
  const head = said.mine ? F.thread.you : fills(F.thread.from, agency);
  const lead = word?.kind === 'decision' ? (word.allowed ? F.thread.yes : F.thread.no) : null;
  const body = !word ? fills(F.thread.unopened, agency) : word.kind === 'note' || word.kind === 'reply' ? word.text : word.kind === 'question' ? word.ask : word.kind === 'decision' ? word.why : fills(F.thread.unknown, agency);
  return (
    <Card>
      <View accessible accessibilityLabel={[head, lead, body].filter(Boolean).join('. ')} style={{ padding: 16, gap: 6, backgroundColor: said.mine ? look().wash : undefined }}>
        <Say style={type(14, 19, 500, C.ink2)}>{`${head} · ${timed(said.at)}`}</Say>
        {lead ? <Say style={type(19, 25, 700)}>{lead}</Say> : null}
        {body ? <Say style={type(17, 24, 500, word ? undefined : C.red)}>{body}</Say> : null}
      </View>
    </Card>
  );
}

/** One form that was sent: where it is, and what the agency and the person have written since, read behind Face ID. */
function Thread({ sent, onBack }: { sent: Sent; onBack: () => void }) {
  const { agency } = sent;
  const [mine, setMine] = useState<Kept | null | undefined>();
  const [thread, setThread] = useState<{ said: Said[]; keys: AgencyKey[] } | null>(null);
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    kept.find(sent.id).then(setMine, () => setMine(null));
  }, [sent.id]);

  if (mine === undefined || !forms) return <Screen title={F.wait} />;
  const to = forms;

  const look = async () => {
    if (!mine || busy) return;
    setBusy(true);
    setError(null);
    try {
      if (await unlock(F.thread.reason)) setThread(await readThread(to, kept, mine));
    } catch (problem) {
      setError(why(problem));
    }
    setBusy(false);
  };
  const last = thread?.said.filter((s) => s.word?.kind === 'question').at(-1);
  const question = last?.word?.kind === 'question' && !thread!.said.some((s) => s.word?.kind === 'reply' && s.word.about === last.id) ? last : null;
  const say = async (text: string) => {
    if (!mine || !thread || !question || busy) return;
    if (!text.trim()) {
      feel('nope');
      return setError(F.thread.empty);
    }
    setBusy(true);
    setError(null);
    try {
      await reply(to, kept, mine, thread.keys, question.id, text.trim());
      setAnswer('');
      feel('success', 'success');
      setThread(await readThread(to, kept, mine));
      setNote(fills(F.thread.sent, agency));
    } catch (problem) {
      feel('nope');
      setError(why(problem));
    }
    setBusy(false);
  };
  const replies = question?.word?.kind === 'question' ? question.word.replies : [];
  // Locked until the person unlocks it, even when nothing waits: what was read before is here too.
  const locked = !!mine && !thread && sent.status !== 'expired';
  const action = locked ? <Button label={busy ? F.wait : F.thread.unlock} onPress={look} />
    : question && !replies.length ? <Button label={busy ? F.review.sending : F.thread.send} onPress={() => say(answer)} />
    : <Button label={F.done} onPress={onBack} />;

  return (
    <Frame title={sent.form.name} line={agency} back={F.back} onBack={onBack} action={action}>
      {error ? <Alert>{error}</Alert> : null}
      <Note center>{fills(STATUS[sent.status], agency)}</Note>
      {locked ? (
        <View style={{ alignItems: 'center', gap: 14, paddingVertical: 8 }}>
          <Sign kind="lock" />
          <Note center>{fills(F.thread.lockLine, agency)}</Note>
          {unlocks ? null : <Note center>{F.review.harness}</Note>}
        </View>
      ) : null}
      {!mine && sent.status !== 'expired' ? <Note center>{fills(F.thread.other, agency)}</Note> : null}
      {thread && !thread.said.length ? <Note center>{fills(F.thread.none, agency)}</Note> : null}
      {thread?.said.map((said) => <Message key={said.id} said={said} agency={agency} />)}
      {replies.map((text) => <Button key={text} outline label={text} onPress={() => say(text)} />)}
      {question && !replies.length ? <Box label={F.thread.answer} value={answer} wrong={!!error} onChange={(text) => { setAnswer(text); setError(null); }} /> : null}
      {note && thread?.said.at(-1)?.mine ? <Note center>{note}</Note> : null}
      <Facts rows={[{ key: 'id', label: F.sent.number, value: sent.id }, { key: 'at', label: F.sent.at, value: day(sent.at) }]} />
    </Frame>
  );
}
