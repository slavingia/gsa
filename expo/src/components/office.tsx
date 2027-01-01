import { useMemo, useState, type ReactNode } from 'react';
import { Platform, TextInput, View } from 'react-native';

import { openApp } from '../apps/phone';
import { useShort } from '../frame';
import { publish, putAway, useOffice } from '../hosted/office';
import { AGENCIES, type AgencyId } from '../hosted/typed';
import { readForm, toSchema } from '../hosted/schema';
import { bare, every, feeOf, LANGUAGES, outline, sections, shown, TypeProblem, type Field, type Form } from '../hosted/types';
import { type } from '../theme';
import { Chip } from './controls';
import { Action, Body, edge, gray, green, ink, Page, Title } from './portal/daylight';
import { Icon, Txt } from './ui';

const harness = Platform.OS === 'web' ? 'Browser harness' : 'Demo';
const sheet = { borderWidth: 1, borderColor: edge, borderRadius: 10, backgroundColor: '#FFFFFF' };
const mono = { fontFamily: Platform.select({ web: 'ui-monospace, Menlo, Consolas, monospace', ios: 'Menlo', default: 'monospace' }), fontSize: 13, lineHeight: 19, color: ink };

const schemaOf = (source: string) => {
  const form = readForm(source);
  return form.facts ? null : JSON.stringify(toSchema(form), null, 2);
};

type Read = { form: Form } | { problem: string; line: number };
function reading(source: string): Read {
  try {
    return { form: readForm(source) };
  } catch (e) {
    return e instanceof TypeProblem ? { problem: e.message, line: e.line } : { problem: 'This type can’t be read.', line: 1 };
  }
}

/**
 * The agency's side of a form that is only a type: staff paste the type, and there is nothing else to build. Drawn at
 * a phone's width so one demo shows both sides. What comes back is opened with the agency's key and checked against
 * the type it published.
 */
export function Office({ agency, published, first = 0, full = false, header }: { agency: AgencyId; published: { label: string; source: string }[]; first?: number; /** Starts on the types with their rules, for a form that needs them. */ full?: boolean; header: ReactNode }) {
  const { got, failed } = useOffice();
  const short = useShort();
  const [which, setWhich] = useState(first);
  const worded = published[which].source;
  // The same form as data, which can be sent in place of the types.
  const asSchema = useMemo(() => schemaOf(worded), [worded]);
  // A form that asks the Fact Graph is only itself with its rules: version 1 of the schema has no word for it, and its
  // types alone would make a tax return that looks as if it can be sent.
  const plain = asSchema ? bare(worded) : worded;
  const [source, setSource] = useState(full ? worded : plain);
  // The box owns its text, so text from a button starts it afresh.
  const [box, setBox] = useState(0);
  const put = (text: string) => { setSource(text); setBox((n) => n + 1); };
  const read = useMemo(() => reading(source), [source]);
  const form = 'form' in read ? read.form : null;
  return (
    <Page key={got?.id ?? 'types'} title={got ? 'A form came in' : 'Publish a form'} header={header} enter={false} background="#F4F6FA">
      <View style={{ padding: 18, gap: short ? 12 : 16 }}>
        {got ? <>
          <View style={{ gap: 4 }}>
            <Title>{got.form.name}</Title>
            <Body>{`Sent ${new Date(got.at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}. Opened with ${AGENCIES[agency].short}’s key.`}</Body>
          </View>
          <View style={{ flexDirection: 'row', gap: 9, alignItems: 'center' }}>
            <Icon name="check" size={20} sw={2.6} color={green} />
            <Txt style={[type(16, 22, 600, green), { flex: 1 }]}>It fits the type you published</Txt>
          </View>
          {sections(outline(got.form.fields, got.answers)).map(({ key, title, fields }) => (
            <View key={key} style={{ gap: 8 }}>
              {title ? <Txt accessibilityRole="header" aria-level={2} style={type(17, 22, 600, ink)}>{title}</Txt> : null}
              {fields.length ? <View style={{ ...sheet, paddingHorizontal: 16 }}>
                {fields.map((f, i) => (
                  <View key={f.path} accessible accessibilityLabel={`${named(f)}: ${shown(f, got.answers[f.path])}`} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', minHeight: 44, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderColor: edge }}>
                    <Txt style={[type(15.5, 21, 400, gray), { flex: 1 }]}>{named(f)}</Txt>
                    <Txt style={[type(16, 22, 600, ink), { flex: 1.3, textAlign: 'right' }]}>{shown(f, got.answers[f.path])}</Txt>
                  </View>
                ))}
              </View> : null}
            </View>
          ))}
          <Txt accessibilityRole="header" aria-level={2} style={type(17, 22, 600, ink)}>The record your system gets</Txt>
          <View style={{ ...sheet, padding: 14 }}><Txt style={mono}>{JSON.stringify(got.record, null, 2)}</Txt></View>
          <Body small>{`Signed${got.signed.language ? ` in ${LANGUAGES[got.signed.language]}` : ''} with the words “${got.signed.words}”${got.signed.also.map((s) => `. ${s.name} (${s.who.toLowerCase()}) signed too`).join('')}`}</Body>
          {got.form.fee && feeOf(got.form, got.answers) !== null ? <Body small>{`Fee to collect: $${feeOf(got.form, got.answers)}`}</Body> : null}
          <Action outline label="Back to the type" onPress={putAway} />
        </> : <>
          <View style={{ gap: 4 }}>
            <Title>Publish a form</Title>
            <Body>Give us the type. America makes the form.</Body>
          </View>
          {failed ? <Txt accessibilityRole="alert" style={type(15.5, 21, 600, '#B50909')}>What came in doesn’t fit this type, so it wasn’t taken.</Txt> : null}
          {published.length > 1 ? <View accessibilityRole="radiogroup" accessibilityLabel="Which form" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {published.map(({ label, source: text }, i) => <Chip key={label} role="radio" label={label} selected={which === i} onPress={() => { setWhich(i); put(source === asSchema ? schemaOf(text) ?? text : source === worded || !schemaOf(text) ? text : bare(text)); }} />)}
          </View> : null}
          {asSchema ? <View accessibilityRole="radiogroup" accessibilityLabel="What you give" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip role="radio" label="Only types" selected={source === plain} onPress={() => put(plain)} />
            <Chip role="radio" label="With rules" selected={source === worded} onPress={() => put(worded)} />
            <Chip role="radio" label="Schema" selected={source === asSchema} onPress={() => put(asSchema)} />
          </View> : null}
          <TextInput
            key={box}
            accessibilityLabel="The form’s type"
            multiline
            defaultValue={source}
            onChangeText={setSource}
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            style={[sheet, mono, { padding: 14, height: short ? 250 : 380, textAlignVertical: 'top' }]}
          />
          <View accessibilityLiveRegion="polite" style={{ gap: 4 }}>
            {'problem' in read ? <Txt style={type(15.5, 21, 600, '#B50909')}>{`Line ${read.line}: ${read.problem}`}</Txt> : <>
              <Txt style={type(15.5, 21, 600, green)}>{count(read.form)}</Txt>
              {read.form.sign ? null : <Body small>No words to sign, so this can’t be a sworn statement.</Body>}
            </>}
          </View>
          <Action label={`${harness}: see Jordan’s side`} disabled={!form} onPress={() => { publish(source); openApp('america', 'form', { types: source }); }} />
        </>}
      </View>
    </Page>
  );
}

/** A row's name. In a list of plain answers the field is only called “value”, so its question names it. */
const named = (f: Field) => (f.worded && f.path.endsWith('.value') ? f.ask : f.short);

function count(form: Form) {
  const all = every(form.fields);
  const facts = all.filter((f) => f.kind === 'fact').length;
  const ask = all.filter((f) => f.kind !== 'fact' && !f.compute).length;
  return `${ask} ${ask === 1 ? 'question' : 'questions'} at most, and ${facts} ${facts === 1 ? 'fact' : 'facts'} America may hold`;
}
