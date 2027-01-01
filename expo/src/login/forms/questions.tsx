import { useState, type ReactNode } from 'react';
import { Platform, TextInput, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { addItem, dropItem, held, howMany, outline, sections, shown, understood, workedOut, type Answers, type Field, type Form, type Known, type Value } from '../../hosted/types';
import { Tap } from '../../components/motion';
import { C, look, type } from '../../theme';
import { Ask, Card, Group, Say } from '../benefits/parts';
import { Button } from '../ui';
import { fills } from '../words';
import { factRow, textOf, wrongWith } from './read';
import { F } from './words';

function Told({ children }: { children: string }) {
  return <Say accessibilityRole="alert" accessibilityLiveRegion="polite" style={type(14, 19, 600, C.red)}>{children}</Say>;
}

function Typed({ field, text, strict, onType }: { field: Field; text: string; strict: boolean; onType: (text: string) => void }) {
  const [left, setLeft] = useState(false);
  const is = field.kind === 'typed' ? field.is : field.kind === 'fact' && field.fact === 'BirthDate' ? 'date' : 'text';
  const wrong = strict && !text.trim() && !field.optional ? F.ask.missing : strict || left ? wrongWith(field, text) : null;
  return (
    <>
      <TextInput
        accessibilityLabel={field.ask}
        accessibilityHint={F.hint[is]}
        value={text}
        onChangeText={onType}
        onBlur={() => setLeft(true)}
        onFocus={() => setLeft(false)}
        placeholder={F.hint[is]}
        placeholderTextColor={look().quiet}
        keyboardType={is === 'email' ? 'email-address' : is === 'phone' ? 'phone-pad' : is === 'number' || is === 'dollars' ? 'decimal-pad' : is === 'year' ? 'number-pad' : is === 'text' || is === 'long' || is === 'time' ? 'default' : 'numbers-and-punctuation'}
        autoCapitalize={is === 'text' || is === 'long' ? 'sentences' : 'none'}
        autoCorrect={is === 'text' || is === 'long'}
        multiline={is === 'long'}
        maxFontSizeMultiplier={2}
        {...(Platform.OS === 'web' ? ({ dataSet: { cap: '2' } } as object) : null)}
        style={[type(18, 24, 600, C.ink), { minHeight: is === 'long' ? 120 : 52, borderRadius: 12, borderWidth: 2, borderColor: wrong ? C.red : look().quiet, paddingHorizontal: 12, paddingVertical: 10, textAlignVertical: is === 'long' ? 'top' : 'center' }, Platform.OS === 'web' ? ({ outlineOffset: 2 } as object) : null]}
      />
      {wrong ? <Told>{wrong}</Told> : null}
    </>
  );
}

function Ticks({ field, value, onChange }: { field: Field & { kind: 'many' }; value: Value | undefined; onChange: (value: Value | undefined) => void }) {
  const had = Array.isArray(value) ? value : [];
  return (
    <View role="group" aria-label={field.ask} accessibilityLabel={field.ask} style={{ marginBottom: -8 }}>
      {field.options.map(({ label, value: one }) => {
        const on = had.includes(one as string);
        return (
          <Tap key={label} accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked: on }} aria-checked={on} sound="select" hap="select" highlight={look().down} scale={1} onPress={() => {
            const next = field.options.map((o) => o.value as string).filter((v) => (v === one ? !on : had.includes(v)));
            onChange(next.length ? next : undefined);
          }}>
            <View style={{ paddingVertical: 12, minHeight: 48, borderTopWidth: 1, borderColor: C.hair, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: on ? look().fill : look().quiet, backgroundColor: on ? look().fill : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                {on ? <Svg width={14} height={14} viewBox="0 0 16 16" aria-hidden><Path d="M3 8.5l3.2 3L13 4.5" stroke={look().onFill} strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg> : null}
              </View>
              <Say style={[type(16, 22, 600), { flex: 1 }]}>{label}</Say>
            </View>
          </Tap>
        );
      })}
    </View>
  );
}

const hintOf = (field: Field) => [field.optional ? F.ask.optional : null, field.help].filter(Boolean).join(' ') || undefined;

/** A question with a box of its own under it, in the look of the ones above (../benefits/parts.tsx). */
function Asked({ field, children }: { field: Field; children: ReactNode }) {
  const hint = hintOf(field);
  return (
    <Card>
      <View style={{ padding: 16, gap: 12 }}>
        <View style={{ gap: 4 }}>
          <Say accessibilityRole="header" aria-level={2} style={type(17, 23, 700)}>{field.ask}</Say>
          {hint ? <Say style={type(14, 19, 400, C.ink2)}>{hint}</Say> : null}
        </View>
        {children}
      </View>
    </Card>
  );
}

/** What is already answered: by Login.gov, or by a sum. It is shown and can't be changed here. */
export function Facts({ rows }: { rows: { key: string; label: string; value: string; note?: string }[] }) {
  return rows.length ? (
    <Card>
      {rows.map(({ key, label, value, note }, index) => (
        <View key={key} accessible accessibilityLabel={`${label}: ${value}${note ? `. ${note}` : ''}`} style={{ marginLeft: 16, paddingRight: 16, paddingVertical: 11, borderTopWidth: index ? 1 : 0, borderColor: C.hair, gap: 2 }}>
          <Say style={type(14, 19, 400, C.ink2)}>{label}</Say>
          <Say style={type(17, 23, 600)}>{value}</Say>
          {note ? <Say style={type(14, 19, 400, C.ink2)}>{note}</Say> : null}
        </View>
      ))}
    </Card>
  ) : null;
}

type Change = (answers: Answers) => Answers;
type Props = {
  form: Form;
  answers: Answers;
  /** The words in each box, as they were typed. */
  texts: Answers;
  known: Known;
  agency: string;
  /** Say what is missing, once someone has tried to go on. */
  strict: boolean;
  change: (answers: Change, texts?: Change) => void;
};

const set = (field: Field, value: Value | undefined): Change => ({ [field.path]: _, ...rest }) => (value === undefined ? rest : { ...rest, [field.path]: value });

/** The whole form, as far as it applies to the answers so far. */
export function Questions({ form, answers: given, texts, known, agency, strict, change }: Props) {
  const answers = workedOut(form, given);
  const put = (field: Field) => (value: Value | undefined) => change(set(field, value));
  const settled = (f: Field) => (f.compute ? answers[f.path] !== undefined && answers[f.path] !== null : f.kind === 'fact' && held(f, known) !== undefined);
  const today = { year: 2200, month: 1, day: 1 };
  return sections(outline(form.fields, answers)).map(({ key, title, item, fields }) => (
    <View key={key} style={{ gap: 16 }}>
      {title ? <Group title={title} /> : null}
      <Facts rows={fields.filter((f) => settled(f) && !f.optional).map((f) => factRow(f, answers, known, agency))} />
      {fields.map((f) => {
        if (f.compute || (settled(f) && !f.optional)) return null;
        const value = answers[f.path];
        const missing = strict && !f.optional && f.kind !== 'list' && value === undefined;
        // A fact that may be left out is offered as a choice: give it, or don't.
        const fact = f.kind === 'fact' ? held(f, known) : undefined;
        if (f.kind === 'yesno' || f.kind === 'one' || fact !== undefined) {
          const options = f.kind === 'yesno' || f.kind === 'one' ? f.options : [{ label: shown(f, fact), value: fact! }];
          const at = options.findIndex((o) => o.value === value);
          return (
            <View key={f.path} style={{ gap: 6 }}>
              <Ask question={{ key: f.path, legend: f.ask, hint: hintOf(f), type: 'choice', options: options.map((o) => o.label) }} value={at < 0 ? undefined : at} passport={null} today={today} strict={strict} onWrong={() => {}} onChange={(index) => put(f)(typeof index === 'number' ? options[index].value : undefined)} />
              {missing ? <Told>{F.ask.missing}</Told> : null}
            </View>
          );
        }
        if (f.kind === 'list') {
          const n = howMany(f, answers);
          return (
            <View key={f.path} style={{ gap: 6 }}>
              {n < f.max ? <Button outline label={fills(F.ask.add, f.each)} onPress={() => change((a) => addItem(f, a))} /> : null}
              {strict && n < f.min ? <Told>{fills(F.ask.few, f.min)}</Told> : null}
            </View>
          );
        }
        return (
          <Asked key={f.path} field={f}>
            {f.kind === 'many' ? <Ticks field={f} value={value} onChange={put(f)} /> : <Typed field={f} text={textOf(f, answers, texts)} strict={strict} onType={(text) => change(set(f, understood(f, text)), (t) => ({ ...t, [f.path]: text }))} />}
            {f.kind === 'many' && missing ? <Told>{F.ask.missing}</Told> : null}
          </Asked>
        );
      })}
      {item ? (
        <Tap accessibilityRole="button" accessibilityLabel={fills(F.ask.remove, title ?? '')} hitSlop={8} onPress={() => change((a) => dropItem(item.list, a, item.i), (t) => dropItem(item.list, t, item.i))} style={{ alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }}>
          <Say style={[type(16, 22, 600, look().title), { textDecorationLine: 'underline' }]}>{fills(F.ask.remove, title ?? '')}</Say>
        </Tap>
      ) : null}
    </View>
  ));
}
