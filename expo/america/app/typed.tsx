import { Redirect } from 'expo-router';
import { useState } from 'react';
import { Platform, View } from 'react-native';

import { openApp } from '../../src/apps/phone';
import { Connection } from '../../src/components/connect';
import { Chip, Segmented } from '../../src/components/controls';
import { FaceCheck } from '../../src/components/face-check';
import { useFaceGate } from '../../src/components/face-gate';
import { Choices, Line } from '../../src/components/form-parts';
import { Rise, Tap } from '../../src/components/motion';
import { Action, Body, box, Close, edge, gray, ink, Link, Masthead, Page, Title } from '../../src/components/portal/page';
import { Icon, Txt } from '../../src/components/ui';
import { useShort } from '../../src/frame';
import { factsNow, sendForm, usePosted } from '../../src/hosted/posted';
import { PLAIN_SIGN } from '../../src/hosted/typed';
import { applying, FACTS, fillIn, left, shown, type Answers, type Fact, type Field, type Option, type Value } from '../../src/hosted/types';
import { look } from '../../src/look';
import { closeFlow } from '../../src/navigation';
import { useWallet } from '../../src/store';
import { C, type } from '../../src/theme';
import { UNLOCK } from '../../src/unlock';

type Posted = NonNullable<ReturnType<typeof usePosted>>;
const LEAVE_OUT = 'Leave it out';
const SAID: Record<Fact, string> = { FullName: 'name', BirthDate: 'date of birth', MailingAddress: 'mailing address' };

/** The choices a question offers, as words and what each one means. */
function choicesOf(field: Field, known: Answers): { label: string; value: Value }[] {
  const options: Option[] = field.kind === 'fact' ? [{ label: shown(field, known[field.path]), value: known[field.path] as string }] : 'options' in field ? field.options : [];
  return field.optional ? [...options, { label: LEAVE_OUT, value: null }] : options;
}
const given = (answers: Answers, path: string) => Object.hasOwn(answers, path);

/** The same answers, one question at a time: America asks, the person taps, and a tap on an answer changes it. */
function Chat({ form, who, answers, known, set, clear }: Posted & { answers: Answers; known: Answers; set: (field: Field, value: Value) => void; clear: (field: Field) => void }) {
  const [picked, setPicked] = useState<string[]>([]);
  const all = applying(form.fields, answers);
  const filled = all.filter((f) => f.kind === 'fact' && !f.optional);
  const asks = all.filter((f) => !filled.includes(f));
  const at = asks.findIndex((f) => !given(answers, f.path));
  const turns = at < 0 ? asks : asks.slice(0, at + 1);
  const says = (words: string) => <Txt style={type(17, 25, 400, ink)}>{words}</Txt>;
  return (
    <View accessibilityLiveRegion="polite" style={{ gap: 18 }}>
      {says(`${filled.length ? `I filled in your ${list(filled.flatMap((f) => (f.kind === 'fact' ? [SAID[f.fact]] : [])))}. ` : ''}${who.short} needs ${asks.length === 1 ? 'one more answer' : 'a few more answers'}.`)}
      {turns.map((f) => {
        const value = answers[f.path];
        const choices = choicesOf(f, known);
        const many = f.kind === 'many';
        return (
          <Rise key={f.path} from={8}>
            <View style={{ gap: 12 }}>
              {says(f.ask)}
              {given(answers, f.path) ? (
                <Tap accessibilityRole="button" accessibilityLabel={`${shown(f, value)}. Change this answer`} onPress={() => { setPicked(Array.isArray(value) ? value : []); clear(f); }} style={{ alignSelf: 'flex-end', minHeight: 44, maxWidth: '84%', justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 22, borderBottomRightRadius: 7, backgroundColor: C.seal }}>
                  <Txt style={type(16.5, 23, 400, '#FFFFFF')}>{shown(f, value)}</Txt>
                </Tap>
              ) : <>
                <View accessibilityLabel={f.ask} role="group" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {choices.map(({ label, value: v }) => many && typeof v === 'string'
                    ? <Chip key={label} role="checkbox" label={label} selected={picked.includes(v)} onPress={() => setPicked((p) => (p.includes(v) ? p.filter((x) => x !== v) : [...p, v]))} />
                    : <Chip key={label} label={label} selected={false} onPress={() => set(f, v)} />)}
                  {many ? <Chip label="Done choosing" selected={picked.length > 0} disabled={!picked.length} onPress={() => { set(f, f.options.map((o) => o.value as string).filter((v) => picked.includes(v))); setPicked([]); }} /> : null}
                </View>
              </>}
            </View>
          </Rise>
        );
      })}
      {at < 0 ? says('That’s everything. Look it over before it goes.') : null}
    </View>
  );
}

const list = (words: string[]) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`);

function Filled({ fields, answers }: { fields: Field[]; answers: Answers }) {
  return (
    <View style={box}>
      {fields.map((f, i) => (
        <View key={f.path} accessible accessibilityLabel={`${f.short}: ${shown(f, answers[f.path])}`} style={{ paddingHorizontal: 16, paddingVertical: 11, borderTopWidth: i ? 1 : 0, borderColor: edge }}>
          <Txt style={type(14.5, 20, 400, gray)}>{f.worded ? f.ask : f.short}</Txt>
          <Txt style={type(16.5, 22, 600, ink)}>{shown(f, answers[f.path])}</Txt>
          {f.kind === 'fact' ? <Txt style={type(14, 19, 400, gray)}>{FACTS[f.fact]}</Txt> : null}
        </View>
      ))}
    </View>
  );
}

/** The same answers, as the whole form at once. */
function Whole({ form, answers, known, set, clear }: Posted & { answers: Answers; known: Answers; set: (field: Field, value: Value) => void; clear: (field: Field) => void }) {
  const all = applying(form.fields, answers);
  const filled = all.filter((f) => f.kind === 'fact' && !f.optional);
  return <>
    {filled.length ? <Filled fields={filled} answers={answers} /> : null}
    {all.filter((f) => !filled.includes(f)).map((f) => {
      const choices = choicesOf(f, known);
      const value = answers[f.path];
      const many = f.kind === 'many';
      const on = Array.isArray(value) ? value : value === undefined ? undefined : choices.find((c) => c.value === value)?.label;
      return (
        <Choices key={f.path} ask={f.ask} many={many} choices={choices.map((c) => c.label)} value={on} onChange={(label) => {
          const next = choices.find((c) => c.label === label)!.value;
          if (!many || next === null) return set(f, next);
          const had = Array.isArray(value) ? value : [];
          const now = f.options.map((o) => o.value as string).filter((v) => (v === next ? !had.includes(v) : had.includes(v)));
          if (now.length) set(f, now);
          else clear(f);
        }} />
      );
    })}
  </>;
}

/**
 * Any agency's form, made here from the type it published (Sahil, 2027-01-01: “Just give us types and that’s all that’s
 * needed to accept a form. Our agent does the rest”, “And the form can be filled by our ui etc”). The wallet fills in
 * what it knows, the rest is asked in chat or on the whole form, and both end at one review. Nothing goes before that.
 */
export default function Typed() {
  const posted = usePosted();
  // A different form starts with nothing answered.
  return posted ? <One key={`${posted.agency}:${posted.source}`} {...posted} /> : <Redirect href="/" />;
}

function One(posted: Posted) {
  const { form, who, agency, sent } = posted;
  const { address } = useWallet();
  const short = useShort();
  const face = useFaceGate();
  const [facts] = useState(() => factsNow(address.current));
  const [answers, setAnswers] = useState<Answers>(() => fillIn(form, facts));
  const [whole, setWhole] = useState(0);
  const [review, setReview] = useState(false);
  const [seen, setSeen] = useState(false);
  const known = Object.fromEntries(applying(form.fields, answers).flatMap((f) => (f.kind === 'fact' ? [[f.path, facts[f.fact]]] : [])));
  const set = (field: Field, value: Value) => setAnswers((a) => ({ ...a, [field.path]: value }));
  const clear = (field: Field) => setAnswers(({ [field.path]: _, ...rest }) => rest);
  const todo = left(form, answers).length;
  // The first question stands under the form’s name. From the first answer on, the newest one stays in view.
  const answered = applying(form.fields, answers).filter((f) => (f.kind !== 'fact' || f.optional) && given(answers, f.path)).length;
  const parcel = sent?.parcel;
  const fill = { ...posted, answers, known, set, clear };
  return (
    <>
      <Page key={sent ? 'sent' : review ? 'review' : 'fill'} title={form.name} follow={sent || review || whole ? 0 : answered} enter={!sent && !review} header={<Masthead right={<Close onPress={() => closeFlow()} />} />}>
        <View style={{ paddingHorizontal: 22, paddingTop: short ? 12 : 22, paddingBottom: 16, gap: short ? 12 : 16 }}>
          <View style={{ alignItems: 'center', gap: short ? 8 : 14 }}>
            {review && !sent ? null : <Connection from={agency} to="america" size={short ? 44 : 60} dark={look().night} label={`${who.full}’ form, in America`} />}
            <View style={{ gap: 4 }}>
              <Title center>{sent ? `Sent to ${who.short}` : review ? 'Look it over' : form.name}</Title>
              <Body center>{sent ? `${who.short} decides what happens next.` : review ? `Nothing has gone to ${who.short} yet.` : form.number ?? `${who.full} wrote the type. America made the form.`}</Body>
              {form.omb && !sent && !review ? <Body small center>{`OMB number ${form.omb}`}</Body> : null}
            </View>
          </View>

          {sent ? <>
            <View style={box}>
              <Line first done title="Sealed on this phone" sub={`Only ${who.short} has the key.`} />
              <Line done={!parcel} title={parcel ? `Waiting for ${who.short} to pick up` : `${who.short} has it`} sub={parcel ? 'America is carrying it and can’t read it.' : 'America kept no copy.'} />
            </View>
            {parcel ? <View style={{ gap: 8 }}>
              <Link center label={seen ? 'Hide what America sees' : 'See what America sees'} onPress={() => setSeen((s) => !s)} />
              {seen ? <View style={{ ...box, padding: 14 }}><Txt numberOfLines={4} style={type(13, 19, 400, gray)}>{parcel.envelope.ct}</Txt></View> : null}
            </View> : null}
            <Action outline label="Done" onPress={() => closeFlow()} />
            <Link center label={`${Platform.OS === 'web' ? 'Browser harness' : 'Demo'}: see ${who.short}’s side`} onPress={() => openApp(agency, 'form-sent', { parcel: JSON.stringify(parcel) })} />
          </> : review ? <>
            <Filled fields={applying(form.fields, answers)} answers={answers} />
            <View style={{ ...box, padding: 16, gap: 6 }}>
              <Txt accessibilityRole="header" aria-level={2} style={type(16.5, 22, 600, ink)}>{form.sign ? 'What you sign' : 'What you’re saying'}</Txt>
              <Txt style={type(15.5, 22, 400, ink)}>{form.sign ?? PLAIN_SIGN}</Txt>
            </View>
            {form.without ? <Body small>{`This covers part of the form. It leaves out: ${form.without}.`}</Body> : null}
            {face.note ? <Body small center>{face.note}</Body> : null}
            <Action label={`${form.sign ? 'Sign and send' : 'Send'} with ${UNLOCK}`} busy={face.asking} onPress={() => { if (!face.asking) face.ask(); }} />
            <Action outline label="Change something" onPress={() => setReview(false)} />
          </> : <>
            <Segmented inset label="How to fill it in" options={['Ask me', 'Whole form']} index={whole} onChange={setWhole} />
            {whole ? <Whole {...fill} /> : <Chat {...fill} />}
            {whole || !todo ? <Action label={todo ? `${todo} left to answer` : 'Review'} disabled={todo > 0} onPress={() => setReview(true)} /> : null}
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="lock" size={19} color={gray} />
              <Txt style={[type(15, 21, 400, gray), { flexShrink: 1 }]}>{`Only ${who.short} can open your answers.`}</Txt>
            </View>
          </>}
        </View>
      </Page>
      {face.asking ? <FaceCheck caption={form.sign ? 'Sign and send' : 'Send your answers'} onPassed={() => { face.passed(); void sendForm(answers); }} onCancel={face.cancel} /> : null}
    </>
  );
}
