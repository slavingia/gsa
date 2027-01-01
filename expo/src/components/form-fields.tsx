// One question of a form made from a type, whatever kind it is. The chat and the whole form both draw these.
import * as DocumentPicker from 'expo-document-picker';
import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { useState } from 'react';
import { Platform, TextInput, View } from 'react-native';

import type { Files as Picked } from '../hosted/state';
import { hex, MAX_BYTES } from '../hosted/typed';
import { useSay } from '../hosted/say';
import { asTyped, FACTS, GUARDED, sampleFor, shown, understood, type DocRef, type Field, type Value } from '../hosted/types';
import { b64u } from '../notify/envelope';
import { fromRecord } from '../notify/submit';
import { isRecordId, type RecordId } from '../records/files';
import { useWallet } from '../store';
import { type } from '../theme';
import { Chip } from './controls';
import { Body, box, gray, ink, Link } from './portal/page';
import { Txt } from './ui';

const HINT = { text: 'Type a sample answer', long: 'Type a sample answer', email: 'name@example.com', phone: '801-555-0142', date: 'MM/DD/YYYY', month: 'MM/YYYY', year: 'YYYY', dollars: 'Amount in dollars', number: 'A number', time: '8:30 AM', ein: '00-0000000' };
const WRONG = { text: 'That’s too long, or too short.', long: 'That’s too long, or too short.', email: 'That isn’t an email address yet.', phone: 'That isn’t a phone number yet.', date: 'Use a real date, as MM/DD/YYYY.', month: 'Use a month and year, as MM/YYYY.', year: 'Use a year, as YYYY.', dollars: 'Use an amount in dollars, within what the form takes.', number: 'Use a number the form takes.', time: 'Use a time, as 8:30 AM.', ein: 'Use nine digits, as 00-0000000.' };
const isOf = (field: Field): keyof typeof HINT => {
  const is = field.kind === 'typed' ? field.is : field.kind === 'fact' ? FACTS[field.fact].is : 'text';
  return is === 'identity' || is === 'ssn' || is === 'bank' ? 'text' : is;
};
const sampleOf = (field: Field) => (field.kind === 'typed' ? sampleFor(field) : isOf(field) === 'date' ? '06/01/2020' : 'Morgan Lee');

/**
 * Something typed. The box owns its text, and only what the type accepts goes into the form. Nothing real belongs in
 * this prototype, so a sample can be put in for it. In the chat it is handed over with a button.
 */
export function Typing({ field, value, onChange, onSend }: { field: Field; value?: Value; onChange?: (value: Value | undefined) => void; onSend?: (value: Value) => void }) {
  const [text, setText] = useState(() => asTyped(field, value));
  const [left, setLeft] = useState(false);
  const { say } = useSay();
  const is = isOf(field);
  const now = understood(field, text);
  const put = (words: string) => { setText(words); onChange?.(understood(field, words)); };
  const wrong = left && !!text.trim() && now === undefined;
  return (
    <View style={{ gap: 6 }}>
      <TextInput
        accessibilityLabel={field.ask}
        value={text}
        onChangeText={put}
        onBlur={() => setLeft(true)}
        onSubmitEditing={() => { setLeft(true); if (now !== undefined) onSend?.(now); }}
        placeholder={say(HINT[is])}
        placeholderTextColor={gray}
        multiline={is === 'long'}
        autoComplete="off"
        autoCorrect={false}
        autoCapitalize={is === 'email' ? 'none' : 'sentences'}
        inputMode={is === 'email' ? 'email' : is === 'phone' ? 'tel' : is === 'year' ? 'numeric' : is === 'dollars' ? 'decimal' : 'text'}
        style={[type(17, 23, 400, ink), box, { borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11, minHeight: is === 'long' ? 96 : 48, textAlignVertical: is === 'long' ? 'top' : 'center' }]}
      />
      {wrong ? <Txt accessibilityRole="alert" style={type(14.5, 20, 600, ink)}>{say(WRONG[is])}</Txt> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {onSend ? <Chip label={say('Answer')} selected={now !== undefined} disabled={now === undefined} onPress={() => { if (now !== undefined) onSend(now); }} /> : null}
        {text ? null : <Chip label={say('Use a sample')} name={`${say('Use a sample')}: ${field.short}`} selected={false} onPress={() => { const sample = understood(field, sampleOf(field)); if (onSend && sample !== undefined) onSend(sample); else put(sampleOf(field)); }} />}
      </View>
    </View>
  );
}

/** Another person's Social Security number, or a bank account. There is no box for one in this prototype: only a made-up sample can go in, and it stays masked. */
export const guarded = (field: Field) => field.kind === 'typed' && GUARDED.includes(field.is);
export function Guarded({ field, value, who, onChange }: { field: Field; value?: Value; who: string; onChange: (value: Value) => void }) {
  const { say } = useSay();
  return (
    <View style={{ gap: 8 }}>
      <Body small>{say('Only {who} can read this number, and nobody types it here.', { who })}</Body>
      {value ? <Txt style={type(17, 23, 600, ink)}>{shown(field, value)}</Txt> : <View style={{ flexDirection: 'row' }}><Chip label={say('Use a sample number')} name={`${say('Use a sample number')}: ${field.short}`} selected={false} onPress={() => onChange(understood(field, sampleOf(field))!)} /></View>}
    </View>
  );
}

/** More choices than fit as buttons, such as the states: typing narrows them to a few. */
export const MANY = 12;
export function Find({ ask, options, onPick }: { ask: string; options: { label: string; value: Value }[]; onPick: (value: Value) => void }) {
  const { say } = useSay();
  const [text, setText] = useState('');
  const words = text.trim().toLowerCase();
  const found = options.filter((o) => o.label.toLowerCase().includes(words)).sort((a, b) => Number(b.label.toLowerCase().startsWith(words)) - Number(a.label.toLowerCase().startsWith(words)));
  const shownNow = words ? found.slice(0, 6) : options.slice(0, 0);
  return (
    <View style={{ gap: 8 }}>
      <TextInput accessibilityLabel={`${ask} ${say('Find your answer')}`} value={text} onChangeText={setText} onSubmitEditing={() => { if (found.length && words) onPick(found[0].value); }} placeholder={say('Find your answer')} placeholderTextColor={gray} autoComplete="off" autoCorrect={false}
        style={[type(17, 23, 400, ink), box, { borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11, minHeight: 48 }]} />
      <View role="group" accessibilityLabel={ask} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {shownNow.map((o) => <Chip key={o.label} label={o.label} selected={false} onPress={() => onPick(o.value)} />)}
      </View>
    </View>
  );
}

/** A document: a record the wallet holds, or a file the person picks. It is hashed here and travels inside the seal. */
export function Attach({ field, value, held, onChange }: { field: Extract<Field, { kind: 'document' }>; value?: Value; held: Picked; onChange: (value: DocRef, file: Picked[string]) => void }) {
  const { files } = useWallet();
  const [note, setNote] = useState<string | null>(null);
  const chosen = value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  const ids = field.photo ? [] : (field.record ? [field.record] : Object.keys(files).slice(0, 5)).filter((id): id is RecordId => isRecordId(id) && !!files[id]);
  const keep = (name: string, kind: string, bytes: Uint8Array) => {
    const others = Object.entries(held).filter(([sha]) => sha !== chosen?.sha256).reduce((n, [, f]) => n + f.data.length * 0.75, 0);
    if (!bytes.length || bytes.length + others > MAX_BYTES) return setNote('That’s too big. Everything you attach has to fit in 10 MB.');
    setNote(null);
    onChange({ name: name.slice(0, 200), sha256: hex(bytes) }, { type: kind, data: b64u(bytes) });
  };
  const record = async (id: RecordId) => {
    const doc = await fromRecord({ id: field.path, label: field.short }, id, files[id]!);
    keep(doc.name, doc.type, doc.bytes);
  };
  const pick = async () => {
    const picked = await DocumentPicker.getDocumentAsync({ type: field.photo ? ['image/*'] : ['application/pdf', 'image/*'], copyToCacheDirectory: true, base64: Platform.OS === 'web' });
    const asset = picked.canceled ? null : picked.assets[0];
    if (!asset) return;
    const bytes = new Uint8Array(Platform.OS === 'web' ? await (await fetch(asset.uri)).arrayBuffer() : await new File(asset.uri).arrayBuffer());
    if (field.photo && !asset.mimeType?.startsWith('image/')) return setNote('That isn’t a picture.');
    keep(asset.name, asset.mimeType ?? 'application/octet-stream', bytes);
  };
  // The sample person's drawn portrait, so nobody has to use their own face to try a form.
  const sample = async () => {
    const { uri } = Asset.fromModule(require('../../assets/portraits/jordan.jpg') as number);
    keep('sample-photo.jpg', 'image/jpeg', new Uint8Array(await (await fetch(uri)).arrayBuffer()));
  };
  const failed = () => setNote('That didn’t open. Try another one.');
  return (
    <View style={{ gap: 6 }}>
      {chosen ? <Body>{`Attached: ${chosen.name}`}</Body> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {ids.map((id) => <Chip key={id} label={files[id]!.fields.Document ?? files[id]!.title} name={`${files[id]!.title} from ${files[id]!.agency}, in your wallet`} selected={false} onPress={() => void record(id).catch(failed)} />)}
        {field.photo ? <Chip label="Use a sample photo" selected={false} onPress={() => void sample().catch(failed)} /> : null}
        <Chip label={field.photo ? 'Choose a photo' : 'Choose a file'} selected={false} onPress={() => void pick().catch(failed)} />
      </View>
      {note ? <Txt accessibilityRole="alert" style={type(14.5, 20, 600, ink)}>{note}</Txt> : null}
    </View>
  );
}

/** Adding another of something, or saying that is all of them. */
export function More({ each, n, max, min, onAdd, onAll }: { each: string; n: number; max: number; min: number; onAdd: () => void; onAll?: () => void }) {
  const { say, locale } = useSay();
  const name = each.toLowerCase();
  const add = n ? say('Add another {each}', { each: name }) : locale === 'en-US' ? `Add a ${name}`.replace(/^Add a (?=[aeiou])/, 'Add an ') : say('Add a {each}', { each: name });
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {n < max ? <Chip label={add} selected={false} onPress={onAdd} /> : null}
      {onAll && n >= min ? <Chip label={say(n ? 'That’s all' : 'None')} selected={false} onPress={onAll} /> : null}
    </View>
  );
}

export function Remove({ what, onPress }: { what: string; onPress: () => void }) {
  const { say } = useSay();
  return <Link label={say('Remove {each}', { each: what })} onPress={onPress} />;
}
