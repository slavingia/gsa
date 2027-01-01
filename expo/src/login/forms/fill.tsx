import { router } from 'expo-router';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { View } from 'react-native';

import { applying, feeOf, fillIn, localDay, problems, record, workedOut, type Answers, type Form, type Known } from '../../hosted/types';
import { feel } from '../../feel';
import { type } from '../../theme';
import { forget, leaveFor, open, send as post } from '../account';
import { Card, Frame, Note, Say } from '../benefits/parts';
import { closed } from '../doors';
import { initial, SIGN_OUT } from '../pages';
import { Pair, Quiet } from '../push/parts';
import { unlock, unlocks } from '../push/unlock';
import { Alert, Button, Screen } from '../ui';
import { ServerError } from '../wire';
import { fills, timed } from '../words';
import type { Published, Sent, Started } from './client';
import { away, comeBackTo, heldForm, holdForm, onHeld } from './held';
import { forms, kept } from './here';
import { Facts, Questions } from './questions';
import { factRow, knownFrom, readPublished, settle, unfinished } from './read';
import { fitsIn, keysFor, pack, type Parcel } from './seal';
import { deliver } from './send';
import { F } from './words';

/**
 * What someone is part-way through. It is in memory only. It outlives the screen for one reason: someone sent off to sign
 * in or to finish a step comes back to their answers. Leaving the form in any other way forgets it, and so does sending it.
 */
type Draft = { published: Published; form: Form; step: 'start' | 'ask' | 'review'; started: Started | null; /** Whose answers they are. */ who: string | null; known: Known; answers: Answers; /** The words in each box, as they were typed. */ texts: Answers; parcel: Parcel | null };
let draft: Draft | null = null;
const setDraft = (next: Draft | null) => {
  draft = next;
  return next;
};

/** The words a person signs, which go in the envelope as they read them. */
const wordsOf = (form: Form) => form.sign ?? F.review.plain;

const told = (words: { one: string; more: string }, n: number) => (n === 1 ? words.one : fills(words.more, n));

async function signOut() {
  const page = await open('/account');
  const out = page?.forms.find((form) => form.id === SIGN_OUT);
  if (page && out) await post(out, initial(page), out.submits[0]);
  forget();
}

/** One form, from its link to its receipt. `hostedForms` guards the route. */
export default function Fill() {
  const id = useSyncExternalStore(onHeld, heldForm, heldForm);
  const [work, setWork] = useState<Draft | null>(() => (draft?.published.id === heldForm() ? draft : null));
  const [stopped, setStopped] = useState<{ code: string; link?: string } | null>(null);
  const [cannot, setCannot] = useState<string | null>(null);
  const [done, setDone] = useState<{ sent: Sent; proven: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [strict, setStrict] = useState(false);
  const [turn, setTurn] = useState(0);

  const move = (next: Partial<Draft>) => {
    setWork(setDraft(draft && { ...draft, ...next }));
  };
  const leave = (to?: '/forms') => {
    setDraft(null);
    holdForm(null);
    if (to) router.replace(to);
    else if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  /** Something that stops the form gets a screen of its own. Anything else is said where the person is. */
  const trouble = useCallback((problem: unknown) => {
    feel('nope');
    const code = problem instanceof ServerError ? problem.code : 'other';
    const link = problem instanceof ServerError ? problem.link : undefined;
    // The store build has no password page, and details that Login.gov verified can be locked behind one.
    if (code === 'password_needed' && closed(link ?? '/login/password')) setStopped({ code: 'password_closed' });
    else if (F.ended[code]) setStopped({ code, link });
    else setError(F.failed[code] ?? F.failed.other);
  }, []);

  const load = useCallback(async () => {
    const asked = heldForm();
    if (!forms || !asked) return;
    setStopped(null);
    setCannot(null);
    setDone(null);
    setError(null);
    try {
      const published = await forms.form(asked);
      if (heldForm() !== asked) return;
      const read = readPublished(published.definition);
      if ('cannot' in read) return setCannot(fills(read.cannot, published.agency));
      setWork(setDraft({ published, form: read.form, step: 'start', started: null, who: null, known: {}, answers: {}, texts: {}, parcel: null }));
    } catch (problem) {
      trouble(problem);
    }
  }, [trouble]);
  /** The form itself is a new one now, so nothing already answered can be carried over. */
  const renew = async () => {
    await load();
    setError(F.failed.version_changed);
  };

  useEffect(() => {
    if (!id || draft?.published.id === id) return;
    const soon = setTimeout(load, 0);
    return () => clearTimeout(soon);
  }, [id, load]);
  useEffect(() => {
    if (!forms || !heldForm()) router.replace('/');
    return () => {
      if (!away()) setDraft(null);
    };
  }, []);

  if (cannot) return <Screen title={F.cannot.title} line={cannot} action={<Button label={F.close} onPress={() => leave()} />} />;

  if (stopped) {
    const { title, line, go } = F.ended[stopped.code];
    const fix = async () => {
      if (stopped.code === 'already_sent') return leave('/forms');
      comeBackTo('/form');
      // Someone else could be the one who comes back, so nothing typed shows until it is known to be theirs.
      if (draft) setDraft({ ...draft, step: 'start', started: null, parcel: null });
      if (stopped.link) {
        leaveFor(stopped.link);
        return router.replace('/page');
      }
      if (stopped.code === 'sign_in_again') await signOut();
      // The welcome has every way in that this build offers.
      router.replace('/');
    };
    return <Screen title={title} line={fills(line, work?.published.agency ?? F.agency)} action={go ? <Pair><Button label={go} onPress={fix} /><Quiet label={F.close} onPress={() => leave()} /></Pair> : <Button label={F.close} onPress={() => leave()} />} />;
  }

  if (!work) return <Screen title={F.wait} alert={error} action={error ? <Pair><Button label={F.again} onPress={load} /><Quiet label={F.close} onPress={() => leave()} /></Pair> : undefined} />;

  const { published, form, step, started, who, known, answers, texts } = work;
  const { agency, prefill } = published;

  if (done) {
    const { sent, proven } = done;
    return (
      <Frame title={fills(F.sent.title, agency)} line={F.sent.line} back={F.close} onBack={() => leave()} action={<Pair><Button label={F.done} onPress={() => leave()} /><Quiet label={F.sent.all} onPress={() => leave('/forms')} /></Pair>}>
        {proven ? <Note center>{F.sent.proven}</Note> : <Alert>{fills(F.sent.unproven, agency)}</Alert>}
        <Facts rows={[{ key: 'id', label: F.sent.number, value: sent.id }, { key: 'at', label: F.sent.at, value: timed(sent.at) }, { key: 'until', label: F.sent.until, value: timed(sent.until, Date.parse(sent.until) + 864e5 * 2) }]} />
        <Note center>{fills(F.sent.keep, agency)}</Note>
      </Frame>
    );
  }

  if (step === 'start' || !started) {
    const begin = async () => {
      if (!forms || busy) return;
      if (started) return move({ step: 'ask' });
      setBusy(true);
      setError(null);
      try {
        const now = await forms.start(published, prefill);
        const facts = knownFrom(now.prefill, prefill);
        // What Login.gov says is always the newest. What was typed stays only for the person who typed it.
        const same = who === now.subject;
        move({ step: 'ask', started: now, who: now.subject, known: facts, answers: { ...(same ? answers : {}), ...fillIn(form, facts) }, texts: same ? texts : {}, parcel: null });
        setTurn((n) => n + 1);
      } catch (problem) {
        if (problem instanceof ServerError && problem.code === 'version_changed') await renew();
        else trouble(problem);
      }
      setBusy(false);
    };
    return (
      <Frame title={form.name} line={fills(F.start.line, agency)} back={F.close} onBack={() => leave()} action={<Button label={busy ? F.wait : started ? F.start.on : prefill.length ? F.start.agree : F.start.go} onPress={begin} />}>
        {error ? <Alert>{error}</Alert> : null}
        {prefill.length ? (
          <Card label={fills(F.start.gives, agency)}>
            <View style={{ padding: 16, gap: 8 }}>
              <Say accessibilityRole="header" aria-level={2} style={type(17, 23, 700)}>{fills(F.start.gives, agency)}</Say>
              {prefill.map((name) => <Say key={name} style={type(16, 22, 500)}>{F.shares[name] ?? name}</Say>)}
            </View>
          </Card>
        ) : null}
        {form.notice ? (
          <Card label={fills(F.start.notice, agency)}>
            <View style={{ padding: 16, gap: 8 }}>
              <Say accessibilityRole="header" aria-level={2} style={type(17, 23, 700)}>{fills(F.start.notice, agency)}</Say>
              <Say style={type(15, 21, 400)}>{form.notice}</Say>
            </View>
          </Card>
        ) : null}
        <Note center>{fills(F.start.sealed, agency, agency, published.days)}</Note>
      </Frame>
    );
  }

  if (step === 'ask') {
    const settled = settle(form.fields, answers);
    const todo = unfinished(form, settled, texts);
    const wrong = todo ? [] : problems(form, settled);
    const review = () => {
      if (todo || wrong.length) {
        feel('nope');
        return setStrict(true);
      }
      setStrict(false);
      setError(null);
      move({ answers: settled, step: 'review' });
      setTurn((n) => n + 1);
    };
    return (
      <Frame title={form.name} line={fills(F.ask.line, agency)} turn={turn} back={F.back} onBack={() => move({ step: 'start' })} action={<View style={{ gap: 10 }}>{strict && todo ? <Alert>{told(F.ask.left, todo)}</Alert> : null}<Button label={F.ask.review} onPress={review} /></View>}>
        {error ? <Alert>{error}</Alert> : null}
        <Questions form={form} answers={answers} texts={texts} known={known} agency={agency} strict={strict} change={(next, words) => move({ answers: next(answers), parcel: null, ...(words ? { texts: words(texts) } : {}) })} />
        {wrong.map(({ path, say }) => <Alert key={`${path}:${say}`}>{say}</Alert>)}
      </Frame>
    );
  }

  const final = workedOut(form, answers);
  const fee = feeOf(form, answers);
  const submit = async () => {
    if (!forms || busy) return;
    setBusy(true);
    setError(null);
    try {
      if (!(await unlock(F.review.reason))) {
        setError(F.review.locked);
        setBusy(false);
        return;
      }
      let now = started;
      let parcel = work.parcel;
      for (let tries = 0; ; tries += 1) {
        if (!parcel) {
          // One form keeps one set of keys. If an earlier try did arrive, these are the ones the agency writes back to.
          const keys = (await kept.find(now.id)) ?? (await keysFor(now));
          // `today` in a rule means the day on this phone, which goes along as the day it was signed.
          parcel = await pack({ started: now, kept: keys, record: record(form, answers, localDay()), words: wordsOf(form) });
          if (!fitsIn(parcel, published.most)) throw new ServerError('too_large', F.failed.too_large);
          await kept.keep(keys);
          move({ parcel });
        }
        const out = await deliver(forms, kept, published, now, parcel);
        if ('sent' in out) {
          setDraft(null);
          feel('success', 'success');
          setDone(out);
          break;
        }
        now = out.started;
        parcel = null;
        const facts = knownFrom(now.prefill, prefill);
        move({ started: now, known: facts, parcel: null, ...(out.same ? {} : { answers: { ...answers, ...fillIn(form, facts) }, step: 'ask' as const }) });
        if (!out.same || tries) {
          setError(out.same ? F.failed.other : F.ask.changed);
          setTurn((n) => n + 1);
          break;
        }
      }
    } catch (problem) {
      if (problem instanceof ServerError && problem.code === 'version_changed') await renew();
      else trouble(problem);
    }
    setBusy(false);
  };
  return (
    <Frame
      title={F.review.title}
      line={fills(F.review.line, agency)}
      turn={turn}
      back={F.back}
      onBack={() => move({ step: 'ask' })}
      action={<Pair><Button label={busy ? F.review.sending : form.sign ? F.review.sign : F.review.send} onPress={submit} /><Quiet label={F.review.change} onPress={() => move({ step: 'ask' })} /></Pair>}
    >
      {error ? <Alert>{error}</Alert> : null}
      <Facts rows={applying(form.fields, final).map((f) => factRow(f, final, known, agency))} />
      {fee === null || !form.fee ? null : <Note center>{fills(F.review.fee, form.fee.to, `$${fee.toLocaleString('en-US')}`)}</Note>}
      <Say style={[type(16, 23, 600), { textAlign: 'center' }]}>{wordsOf(form)}</Say>
      {unlocks ? null : <Note center>{F.review.harness}</Note>}
    </Frame>
  );
}
