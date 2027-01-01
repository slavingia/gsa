import { Redirect } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';

import { openApp } from '../../src/apps/phone';
import { Connection } from '../../src/components/connect';
import { Chip, Segmented } from '../../src/components/controls';
import { FaceCheck } from '../../src/components/face-check';
import { useFaceGate } from '../../src/components/face-gate';
import { Attach, Find, Guarded, guarded, MANY, More, Remove, Typing } from '../../src/components/form-fields';
import { Choices, Line } from '../../src/components/form-parts';
import { Rise, Tap } from '../../src/components/motion';
import { Action, Body, box, edge, gray, ink, Link, Page, Title } from '../../src/components/portal/page';
import { Icon, Txt } from '../../src/components/ui';
import { useShort } from '../../src/frame';
import { formPDF } from '../../src/hosted/print';
import { factsNow, keepDraft, sendForm, usePosted } from '../../src/hosted/posted';
import { sayer, Saying, useSay } from '../../src/hosted/say';
import type { Files } from '../../src/hosted/state';
import { canSend, PLAIN_SIGN, type Signer } from '../../src/hosted/typed';
import { addItem, applying, dropItem, every, FACTS, feeOf, fillIn, fits, fromWallet, held, howMany, inLanguage, LANGUAGES, left, outline, partOf, problems, sections, setAll, shown, signers, thatsAll, workedOut, type Answers, type DocRef, type Fact, type Field, type Known, type Language, type Option, type Value } from '../../src/hosted/types';
import { look } from '../../src/look';
import { prepare } from '../../src/records/share';
import { closeFlow } from '../../src/navigation';
import { useWallet } from '../../src/store';
import { C, type } from '../../src/theme';
import { UNLOCK } from '../../src/unlock';

/** An agency's name at the start of a sentence. */
const starts = (name: string) => name[0].toUpperCase() + name.slice(1);

const harness = Platform.OS === 'web' ? 'Browser harness' : 'Demo';

type Posted = NonNullable<ReturnType<typeof usePosted>>;
/** One set of answers, which the chat and the whole form both read and change. */
/** `by` is whose part this is, when it isn't the person's own. */
type Filling = Posted & { by?: string; answers: Answers; files: Files; known: Known; change: (next: (a: Answers) => Answers) => void; attach: (field: Field, ref: DocRef, file: Files[string]) => void };

/** Said wherever the Fact Graph's figures are. */
const GRAPH = 'The IRS wrote these rules for its tax withholding estimator. America runs them on this phone. The IRS hasn’t reviewed this form.';
const LEAVE_OUT = 'Leave it out';
const SAID: Record<Fact, string> = {
  FullName: 'name', BirthDate: 'date of birth', MailingAddress: 'mailing address', SpouseName: 'spouse’s name', MarriageDate: 'marriage date',
  SocialSecurityNumber: 'Social Security number', ServiceBranch: 'service branch', DischargeType: 'discharge', ChildName: 'children’s names', ChildBirthDate: 'children’s birth dates',
};
const list = (words: string[], and = 'and') => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} ${and} ${words[words.length - 1]}`);

const put = (field: Field, value: Value) => (a: Answers): Answers => ({ ...a, [field.path]: value });
const without = (field: Field) => (a: Answers): Answers => {
  const { [field.path]: _, ...rest } = a;
  return rest;
};

/** The choices a question offers, as words and what each one means. Something typed or attached has only “leave it out”. */
function choicesOf(field: Field, known: Known): { label: string; value: Value }[] {
  const fact = held(field, known);
  const options: Option[] = fact !== undefined ? [{ label: shown(field, fact), value: fact }] : 'options' in field ? field.options : [];
  return field.optional ? [...options, { label: LEAVE_OUT, value: null }] : options;
}
/** The wallet answered it, so it is shown and not asked. */
const settled = (f: Field, answers: Answers, known: Known) => !f.optional && !f.compute && fromWallet(f, answers, known);
const given = (f: Field, answers: Answers) => (f.kind === 'list' ? thatsAll(f, answers) : Object.hasOwn(answers, f.path));
/** The sign-in service has to hold this one. America never asks anyone to type it. */
const missing = (f: Field, known: Known) => f.kind === 'fact' && f.fact === 'SocialSecurityNumber' && held(f, known) === undefined;
const typing = (f: Field, known: Known) => !missing(f, known) && !guarded(f) && (f.kind === 'typed' || (f.kind === 'fact' && held(f, known) === undefined));
const NoNumber = ({ who }: { who: string }) => <Body>{`America hasn’t verified a Social Security number for you, so this can’t go from here. Ask ${who} for another way to file.`}</Body>;
const worked = (f: Field, answers: Answers) => !!f.compute && answers[f.path] !== undefined && answers[f.path] !== null;

/** “Child 1”, with the name once there is one. */
function titleOf(title: string, fields: Field[], answers: Answers) {
  const name = fields.find((f) => f.kind === 'fact' || f.kind === 'typed');
  const said = name && answers[name.path];
  return typeof said === 'string' && said ? `${title}: ${shown(name, said)}` : title;
}

/** The same answers, one question at a time: America asks, the person answers, and a tap on an answer changes it. */
function Chat({ form, by, who, answers, files, known, change, attach }: Filling) {
  const [picked, setPicked] = useState<string[]>([]);
  const { say, locale } = useSay();
  const [asked] = useState(() => left(form, answers, by).length);
  const parts = sections(partOf(outline(form.fields, answers), by));
  const facts = [...new Set(applying(form.fields, answers).flatMap((f) => (f.by === by && f.kind === 'fact' && settled(f, answers, known) ? [say(SAID[f.fact])] : [])))];
  const says = (words: string) => <Txt style={type(17, 25, 400, ink)}>{words}</Txt>;
  // Everything up to the first question without an answer, under its headings.
  const turns: { heading: string | null; field: Field }[] = [];
  let open = true;
  for (const { title, fields, item } of parts) {
    let heading = title && item ? titleOf(title, fields, answers) : title;
    for (const field of fields) {
      if (!open || settled(field, answers, known) || (field.compute && !worked(field, answers))) continue;
      turns.push({ heading, field });
      heading = null;
      open = given(field, answers);
    }
  }
  return (
    <View accessibilityLiveRegion="polite" style={{ gap: 18 }}>
      {says(`${facts.length ? `${say('I filled in your {facts}.', { facts: list(facts, say('and')) })} ` : ''}${say(asked === 1 ? '{who} has one question for you.' : form.fields.length > 8 || asked > 8 ? '{who} has {n} questions for you, give or take.' : '{who} has {n} questions for you.', { who: starts(who.short), n: asked })}`)}
      {turns.map(({ heading, field: f }) => {
        const value = answers[f.path];
        const answer = (v: Value) => change(put(f, v));
        const many = f.kind === 'many';
        return (
          <Rise key={f.path} from={8}>
            <View style={{ gap: 12 }}>
              {heading ? <Txt accessibilityRole="header" aria-level={2} style={[type(15, 20, 600, gray), { marginTop: 4 }]}>{heading}</Txt> : null}
              {f.compute ? says(`${f.ask.replace(/^¿|[?:]$/g, '')}: ${shown(f, value, locale)}`) : says(f.ask)}
              {f.help && !given(f, answers) ? <Body small>{f.help}</Body> : null}
              {f.compute ? null : missing(f, known) ? <NoNumber who={who.short} /> : given(f, answers) ? (
                <Tap accessibilityRole="button" accessibilityLabel={say('{answer}. Change this answer', { answer: say(shown(f, value, locale)) })} onPress={() => { setPicked(Array.isArray(value) ? value : []); change(f.kind === 'list' ? (a) => setAll(f, a, false) : without(f)); }} style={{ alignSelf: 'flex-end', minHeight: 44, maxWidth: '84%', justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 22, borderBottomRightRadius: 7, backgroundColor: C.seal }}>
                  <Txt style={type(16.5, 23, 400, '#FFFFFF')}>{say(f.kind === 'list' ? (value ? 'That’s all' : 'None') : shown(f, value, locale))}</Txt>
                </Tap>
              ) : f.kind === 'list' ? (
                <More each={f.each} n={howMany(f, answers)} min={f.min} max={f.max} onAdd={() => change((a) => addItem(f, a))} onAll={() => change((a) => setAll(f, a, true))} />
              ) : <>
                {typing(f, known) ? <Typing field={f} onSend={answer} /> : null}
                {guarded(f) ? <Guarded field={f} who={who.short} onChange={answer} /> : null}
                {f.kind === 'one' && f.options.length > MANY ? <Find ask={f.ask} options={f.options} onPick={answer} /> : null}
                {f.kind === 'document' ? <Attach field={f} held={files} onChange={(ref, file) => attach(f, ref, file)} /> : null}
                <View accessibilityLabel={f.ask} role="group" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {choicesOf(f, known).filter(({ value: v }) => v === null || f.kind !== 'one' || f.options.length <= MANY).map(({ label: words, value: v }) => ({ label: v === null ? say(words) : words, value: v })).map(({ label, value: v }) => many && typeof v === 'string'
                    ? <Chip key={label} role="checkbox" label={label} selected={picked.includes(v)} onPress={() => setPicked((p) => (p.includes(v) ? p.filter((x) => x !== v) : [...p, v]))} />
                    : <Chip key={label} label={label} selected={false} onPress={() => answer(v)} />)}
                  {many ? <Chip label={say('Done choosing')} selected={picked.length > 0} disabled={!picked.length} onPress={() => { answer(f.options.map((o) => o.value as string).filter((v) => picked.includes(v))); setPicked([]); }} /> : null}
                </View>
              </>}
            </View>
          </Rise>
        );
      })}
      {open && !problems(form, answers).length ? says(say('That’s everything. Look it over before it goes.')) : null}
    </View>
  );
}

function Filled({ fields, answers, known }: { fields: Field[]; answers: Answers; known: Known }) {
  const { say, locale } = useSay();
  if (!fields.length) return null;
  return (
    <View style={box}>
      {fields.map((f, i) => {
        const label = f.kind === 'list' ? say('{each} listed', { each: f.short }) : f.worded ? f.ask : f.short;
        return (
          <View key={f.path} accessible accessibilityLabel={`${label}: ${say(shown(f, answers[f.path], locale))}`} style={{ paddingHorizontal: 16, paddingVertical: 11, borderTopWidth: i ? 1 : 0, borderColor: edge }}>
            <Txt style={type(14.5, 20, 400, gray)}>{label}</Txt>
            <Txt style={type(16.5, 22, 600, ink)}>{say(shown(f, answers[f.path], locale))}</Txt>
            {f.kind === 'fact' && f.fact !== 'SocialSecurityNumber' && fromWallet(f, answers, known) ? <Txt style={type(14, 19, 400, gray)}>{say(FACTS[f.fact].source)}</Txt> : null}
            {f.compute ? <Txt style={type(14, 19, 400, gray)}>{say('Worked out from your answers')}</Txt> : null}
          </View>
        );
      })}
    </View>
  );
}

const Heading = ({ children }: { children: string }) => <Txt accessibilityRole="header" aria-level={2} style={[type(20, 26, 700, ink), { marginTop: 6 }]}>{children}</Txt>;

/** The same answers, as the whole form at once. */
function Whole({ form, by, who, answers, files, known, change, attach }: Filling) {
  const { say } = useSay();
  return <>
    {sections(partOf(outline(form.fields, answers), by)).map(({ key, title, item, fields }) => (
      <View key={key} style={{ gap: 12 }}>
        {title ? <Heading>{item ? titleOf(title, fields, answers) : title}</Heading> : null}
        <Filled fields={fields.filter((f) => settled(f, answers, known))} answers={answers} known={known} />
        {fields.filter((f) => !settled(f, answers, known)).map((f) => {
          const value = answers[f.path];
          if (f.compute) return worked(f, answers) ? <Filled key={f.path} fields={[f]} answers={answers} known={known} /> : null;
          if (missing(f, known)) return <View key={f.path} style={{ ...box, padding: 16, gap: 10 }}><Txt style={type(17, 23, 600, ink)}>{f.ask}</Txt><NoNumber who={who.short} /></View>;
          const choices = choicesOf(f, known).map((c) => (c.value === null ? { ...c, label: say(c.label) } : c));
          const many = f.kind === 'many';
          const long = f.kind === 'one' && f.options.length > MANY;
          if (typing(f, known) || guarded(f) || long || f.kind === 'document' || f.kind === 'list') return (
            <View key={f.path} style={{ ...box, padding: 16, gap: 10 }}>
              <Txt style={type(17, 23, 600, ink)}>{f.ask}</Txt>
              {f.help || f.optional ? <Txt style={type(14, 20, 400, gray)}>{[f.optional ? say('Optional.') : null, f.help].filter(Boolean).join(' ')}</Txt> : null}
              {f.kind === 'list' ? <More each={f.each} n={howMany(f, answers)} min={f.min} max={f.max} onAdd={() => change((a) => addItem(f, a))} />
                : f.kind === 'document' ? <Attach field={f} value={value} held={files} onChange={(ref, file) => attach(f, ref, file)} />
                  : guarded(f) ? <Guarded field={f} value={value} who={who.short} onChange={(v) => change(put(f, v))} />
                  : long ? <>{value ? <Txt style={type(17, 23, 600, ink)}>{shown(f, value)}</Txt> : null}<Find key={`${value}`} ask={f.ask} options={f.options} onPick={(v) => change(put(f, v))} /></>
                  : <Typing field={f} value={value} onChange={(v) => change(v === undefined ? without(f) : put(f, v))} />}
            </View>
          );
          const on = Array.isArray(value) ? choices.filter((c) => value.includes(c.value as string)).map((c) => c.label) : value === undefined ? undefined : choices.find((c) => c.value === value)?.label;
          return (
            <Choices key={f.path} ask={f.ask} many={many} choices={choices.map((c) => c.label)} value={on} onChange={(label) => {
              const next = choices.find((c) => c.label === label)!.value;
              if (!many || next === null) return change(put(f, next));
              const had = Array.isArray(value) ? value : [];
              const now = f.options.map((o) => o.value as string).filter((v) => (v === next ? !had.includes(v) : had.includes(v)));
              change(now.length ? put(f, now) : without(f));
            }} />
          );
        })}
        {item ? <Remove what={title!.toLowerCase()} onPress={() => change((a) => dropItem(item.list, a, item.i))} /> : null}
      </View>
    ))}
  </>;
}

/** On the whole form an optional question left empty is left out, and a list is as long as it looks. */
function finished(fields: Field[], answers: Answers, by?: string): Answers {
  return applying(fields, answers).reduce((a, f) => (f.compute || f.by !== by ? a : f.kind === 'list' ? setAll(f, a, true) : f.optional && a[f.path] === undefined ? { ...a, [f.path]: null } : a), answers);
}

/**
 * Any agency's form, made here from the type it published (Sahil, 2027-01-01: “Just give us types and that’s all that’s
 * needed to accept a form. Our agent does the rest”, “And the form can be filled by our ui etc”, “Support more complex
 * forms to ensure it can support any form”). The wallet fills in what it knows, the rest is asked in chat or on the
 * whole form, and both end at one review. Nothing goes before that.
 */
export default function Typed() {
  const posted = usePosted();
  // A different form starts with nothing answered.
  return posted ? <One key={`${posted.agency}:${posted.source}`} {...posted} /> : <Redirect href="/" />;
}

function One(posted: Posted) {
  const { form: english, who, agency, sent, source, draft } = posted;
  const [language, setLanguage] = useState<Language | null>(draft?.language ?? null);
  const wallet = useWallet();
  const short = useShort();
  const face = useFaceGate();
  const [known] = useState(() => factsNow(wallet.address.current, wallet.files, wallet.children));
  const [answers, setAnswers] = useState<Answers>(() => draft?.answers ?? fillIn(english, known));
  const [files, setFiles] = useState<Files>(() => draft?.files ?? {});
  const [whole, setWhole] = useState(0);
  const [review, setReview] = useState(false);
  const [seen, setSeen] = useState(false);
  // A long form closed half way is still there when it is opened again in this visit.
  const latest = useRef({ answers, files, language });
  useEffect(() => { latest.current = { answers, files, language }; }, [answers, files, language]);
  useEffect(() => () => keepDraft(source, latest.current.answers, latest.current.files, latest.current.language), [source]);

  const attach = (field: Field, ref: DocRef, file: Files[string]) => {
    setFiles((all) => ({ ...all, [ref.sha256]: file }));
    setAnswers(put(field, ref));
  };
  const [signed, setSigned] = useState<string[]>([]);
  const others = signers(english, answers);
  const waiting = signed.length ? others[signed.length - 1] : undefined;
  // Someone else’s part is filled in on their own turn, by them. `turn` is on while one screen stands in for their phone.
  const theirs = !!waiting && every(english.fields).some((f) => f.by === waiting.who);
  const [turn, setTurn] = useState(false);
  const by = turn && waiting ? waiting.who : undefined;
  // The other person reads it in English until the form knows what they read.
  const form = inLanguage(english, by ? null : language);
  const say = sayer(by ? null : language);
  const locale = by || !language ? 'en-US' : language === 'es' ? 'es-US' : language;
  const called = waiting ? waiting.name || `The ${waiting.who.toLowerCase()}` : '';
  const applied = applying(form.fields, answers).filter((f) => f.by === by);
  const settledNow = whole ? finished(form.fields, answers, by) : answers;
  const todo = left(form, settledNow, by).length;
  const wrong = problems(form, settledNow);
  const shownNow = workedOut(form, settledNow);
  const fee = feeOf(form, settledNow);
  const [notice, setNotice] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const types = applied.some((f) => typing(f, known));
  // The first question stands under the form’s name. From the first answer on, the newest one stays in view.
  const answered = applied.filter((f) => !f.compute && !settled(f, answers, known) && given(f, answers) && fits(f, answers[f.path])).length + applied.filter((f) => f.kind === 'list').reduce((n, f) => n + howMany(f, answers), 0);
  const [began] = useState(answered);
  const parcel = sent?.parcel;
  const filling: Filling = { ...posted, form, by, answers: workedOut(form, answers), files, known, change: setAnswers, attach };
  const spoken = Object.keys(english.languages) as Language[];
  return (
    <Saying.Provider value={{ say, locale }}>
      <Page key={sent ? 'sent' : `${by ?? ''}${review ? 'review' : 'fill'}`} title={form.name} follow={sent || review || whole || answered === began ? 0 : answered} enter={!sent && !review}>
        <View style={{ paddingHorizontal: 22, paddingTop: short ? 12 : 22, paddingBottom: 16, gap: short ? 12 : 16 }}>
          <View style={{ alignItems: 'center', gap: short ? 8 : 14 }}>
            {review && !sent ? null : <Connection from={agency} to="america" size={short ? 44 : 60} dark={look().night} label={`${who.full}${who.full.endsWith('s') ? '’' : '’s'} form, in America`} />}
            <View style={{ gap: 4 }}>
              {by && !sent ? <Body small center>{`${harness}: this is ${called.replace(/^The /, 'the ')}’s own phone`}</Body> : null}
              <Title center>{waiting && !sent && !by ? (theirs ? `${called} is next` : `${called} signs too`) : sent ? say('Sent to {who}', { who: who.short }) : review ? say('Look it over') : form.name}</Title>
              <Body center>{sent ? say('{who} decides what happens next.', { who: starts(who.short) }) : review ? canSend(form) ? say('Nothing has gone to {who} yet.', { who: who.short }) : 'Nothing is sent from here.' : form.number ?? `${who.full} wrote the type. America made the form.`}</Body>
              {form.omb && !sent && !review ? <Body small center>{`OMB number ${form.omb}`}</Body> : null}
            </View>
          </View>

          {waiting && !sent && !by ? <>
            <View style={box}>
              <Line first done title="You signed" sub={`With ${UNLOCK}`} />
              <Line done={false} title={`Waiting for ${called.replace(/^The /, 'the ')}`} sub={`${theirs ? 'They fill in their own part and sign it. ' : waiting.name ? `${waiting.who}. ` : ''}Nothing has gone to ${who.short}.`} />
            </View>
            {face.note ? <Body small center>{face.note}</Body> : null}
            <Link center label={`${harness}: ${theirs ? 'fill in the next part as' : 'sign as'} ${called.replace(/^The /, 'the ')}`} onPress={() => { if (theirs) { setTurn(true); setReview(false); } else if (!face.asking) face.ask(); }} />
            <Action outline label="Change something" onPress={() => { setSigned([]); setTurn(false); setReview(false); }} />
            <Link center label="Not now" onPress={() => closeFlow()} />
          </> : sent ? <>
            <View style={box}>
              <Line first done title={say('Sealed on this phone')} sub={say('Only {who} has the key.', { who: who.short })} />
              <Line done={!parcel} title={parcel ? say('Waiting for {who} to pick up', { who: who.short }) : say('{who} has it', { who: starts(who.short) })} sub={say(parcel ? 'America is carrying it and can’t read it.' : 'America kept no copy.')} />
            </View>
            {parcel ? <View style={{ gap: 8 }}>
              <Link center label={say(seen ? 'Hide what America sees' : 'See what America sees')} onPress={() => setSeen((s) => !s)} />
              {seen ? <View style={{ ...box, padding: 14 }}><Txt numberOfLines={4} style={type(13, 19, 400, gray)}>{parcel.envelope.ct.slice(0, 400)}</Txt></View> : null}
            </View> : null}
            <Action outline label={say('Done')} onPress={() => closeFlow()} />
            <Link center label={`${harness}: see ${who.short}’s side`} onPress={() => openApp(agency, 'form-sent', { parcel: JSON.stringify(parcel) })} />
          </> : review ? <>
            {sections(partOf(outline(form.fields, shownNow), by)).map(({ key, title, item, fields }) => ({ key, title, item, fields: fields.filter((f) => !f.compute || worked(f, shownNow)) })).map(({ key, title, item, fields }) => (
              <View key={key} style={{ gap: 10 }}>
                {title ? <Heading>{item ? titleOf(title, fields, shownNow) : title}</Heading> : null}
                <Filled fields={fields} answers={shownNow} known={known} />
              </View>
            ))}
            {form.sign || canSend(form) ? <View style={{ ...box, padding: 16, gap: 6 }}>
              <Txt accessibilityRole="header" aria-level={2} style={type(16.5, 22, 600, ink)}>{form.sign ? say('What you sign') : 'What you’re saying'}</Txt>
              <Txt style={type(15.5, 22, 400, ink)}>{form.sign ?? PLAIN_SIGN}</Txt>
            </View> : null}
            {fee !== null && !by ? <View style={{ ...box, padding: 16, gap: 4 }}>
              <Txt style={type(16.5, 22, 600, ink)}>{`The fee is ${shown({ kind: 'typed', is: 'dollars' } as Field, fee)}`}</Txt>
              <Txt style={type(15.5, 22, 400, ink)}>{`${form.fee!.to} collects it. America doesn’t take payments.`}</Txt>
            </View> : null}
            {form.due ? <Body small>{form.due}</Body> : null}
            {form.notice ? <><Link label={notice ? 'Hide the privacy notice' : 'Read the privacy notice'} onPress={() => setNotice((n) => !n)} />{notice ? <Body small>{form.notice}</Body> : null}</> : null}
            {others.length && !by ? <Body small>{`${starts(list(others.map((o) => o.name || `the ${o.who.toLowerCase()}`)))} ${others.length === 1 ? 'has' : 'have'} to sign too, on ${others.length === 1 ? 'a phone of their own' : 'their own phones'}.`}</Body> : null}
            {form.without ? <Body small>{say('This covers part of the form. It leaves out: {without}.', { without: form.without })}</Body> : null}
            {face.note ? <Body small center>{face.note}</Body> : null}
            {form.facts ? <Body small>{GRAPH}</Body> : null}
            {canSend(form) ? null : <>
              <Body>{form.facts ? 'America doesn’t file returns. Save these figures and copy them onto your own return.' : form.finish === 'in-person' ? `This form is signed in person. Save it, print it and take it to ${who.short}.` : `This form needs ${form.finish === 'notary' ? 'a notary' : 'your signature in ink'}, so America can’t send it. Save it, print it, sign it${form.finish === 'notary' ? ' in front of the notary' : ''} and send it the way ${who.short} says.`}</Body>
              {saved ? <Body small>{saved}</Body> : null}
              <Action label="Save your answers" onPress={() => void formPDF(form, answers).then((content) => prepare({ name: `${form.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`, type: 'application/pdf', content }).run()).then(() => setSaved('Saved as a PDF.'), () => setSaved('That didn’t save. Try again.'))} />
            </>}
            {!canSend(form) ? null : <Action label={others.length > signed.length ? `Sign with ${UNLOCK}` : form.sign ? say('Sign and send with {unlock}', { unlock: UNLOCK }) : `Send with ${UNLOCK}`} busy={face.asking} onPress={() => { if (!face.asking) face.ask(); }} />}
            <Action outline label={say('Change something')} onPress={() => setReview(false)} />
          </> : <>
            {spoken.length && !by ? <View accessibilityRole="radiogroup" accessibilityLabel={say('Language')} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
              {[null, ...spoken].map((l) => <Chip key={l ?? 'en'} role="radio" label={l ? LANGUAGES[l] : 'English'} selected={language === l} onPress={() => setLanguage(l)} />)}
            </View> : null}
            <Segmented inset label={say('How to fill it in')} options={[say('Ask me'), say('Whole form')]} index={whole} onChange={setWhole} />
            {whole ? <Whole key={by} {...filling} /> : <Chat key={by} {...filling} />}
            {wrong.map(({ path, say }) => <View key={`${path}:${say}`} accessibilityRole="alert" style={{ ...box, flexDirection: 'row', gap: 10, padding: 16 }}><Icon name="info" size={20} color={ink} /><Txt style={[type(16, 22, 600, ink), { flex: 1 }]}>{say}</Txt></View>)}
            {whole || !todo ? <Action label={todo ? say('{n} left to answer', { n: todo }) : say(wrong.length ? 'Fix this first' : 'Review')} disabled={todo > 0 || wrong.length > 0} onPress={() => { setAnswers(settledNow); setReview(true); }} /> : null}
            {types ? <Body small center>{say('Sample answers only. Don’t type real details here.')}</Body> : null}
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="lock" size={19} color={gray} />
              <Txt style={[type(15, 21, 400, gray), { flexShrink: 1 }]}>{canSend(form) ? say('Only {who} can open your answers.', { who: who.short }) : 'Nothing here is sent.'}</Txt>
            </View>
            <Link center label={say('Not now')} onPress={() => closeFlow()} />
          </>}
        </View>
      </Page>
      {face.asking ? <FaceCheck caption={others.length && !waiting ? 'Sign' : waiting ? `Sign as ${called}` : form.sign ? 'Sign and send' : 'Send your answers'} onPassed={() => {
        face.passed();
        const now = [...signed, new Date().toISOString()];
        // The first is this person's own. Each one after it is the next person the form names.
        if (now.length <= others.length) { setTurn(false); return setSigned(now); }
        void sendForm(answers, files, others.map((o, i): Signer => ({ ...o, at: now[i + 1] })), language);
      }} onCancel={face.cancel} /> : null}
    </Saying.Provider>
  );
}
