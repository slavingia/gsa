import { useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Tap } from '../components/motion';
import { Txt } from '../components/ui';
import { C, type } from '../theme';
import { initial, masked, shown, tick, type Block, type Field, type Form, type Link, type Page, type Submit, type Typed } from './pages';
import { Alert, Button, Denim } from './ui';

const SOFT = '#DCE5F6';
const NUMERIC = new Set(['ssn', 'code', 'zip', 'date']);

function keyboard(field: Field) {
  if (field.mask && NUMERIC.has(field.mask)) return 'number-pad' as const;
  if (field.type === 'email') return 'email-address' as const;
  if (field.type === 'tel' || field.mask === 'phone') return 'phone-pad' as const;
  if (field.type === 'number') return 'number-pad' as const;
  return 'default' as const;
}

function Box({ field, value, first, onChange }: { field: Field; value: string; first: boolean; onChange: (text: string) => void }) {
  const label = field.label ?? field.name;
  return (
    <View style={{ marginLeft: 16, paddingRight: 16, paddingVertical: 10, borderTopWidth: first ? 0 : 1, borderColor: C.hair, gap: 2 }}>
      <Txt style={type(13.5, 18, 400, C.ink2)}>{label}</Txt>
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={field.hint}
        {...(field.mask ? { value } : { defaultValue: value })}
        onChangeText={(text) => onChange(masked(field.mask, text))}
        placeholder={field.hint}
        placeholderTextColor="#A7AFBD"
        secureTextEntry={field.type === 'password'}
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        autoComplete={(field.autocomplete ?? 'off') as 'off'}
        keyboardType={keyboard(field)}
        maxLength={field.max_length}
        multiline={field.type === 'textarea'}
        style={[type(17, 22, 600), { paddingVertical: 2 }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null]}
      />
      {field.error ? <Txt accessibilityRole="alert" style={type(13.5, 18, 600, '#B3261E')}>{field.error}</Txt> : null}
    </View>
  );
}

function Choice({ label, hint, checked, round, first, onPress }: { label: string; hint?: string; checked: boolean; round: boolean; first: boolean; onPress: () => void }) {
  return (
    <Tap accessibilityRole={round ? 'radio' : 'checkbox'} accessibilityLabel={label} accessibilityHint={hint} accessibilityState={{ checked }} onPress={onPress}>
      <View style={{ marginLeft: 16, paddingRight: 16, paddingVertical: 14, minHeight: 56, borderTopWidth: first ? 0 : 1, borderColor: C.hair, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 24, height: 24, borderRadius: round ? 12 : 6, borderWidth: 2, borderColor: checked ? C.blue : '#8A93A6', backgroundColor: checked ? C.blue : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
          {checked ? <View style={{ width: 8, height: 8, borderRadius: round ? 4 : 2, backgroundColor: '#FFFFFF' }} /> : null}
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt style={type(17, 22, 600)}>{label}</Txt>
          {hint ? <Txt style={type(13.5, 18, 400, C.ink2)}>{hint}</Txt> : null}
        </View>
      </View>
    </Tap>
  );
}

function Blocks({ body }: { body: Block[] }) {
  return (
    <>
      {body.map((block, index) => {
        if (block.type === 'code')
          return (
            <View key={index} style={{ borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.12)', paddingHorizontal: 14, paddingVertical: 12, gap: 4 }}>
              {(block.items ?? [block.text ?? '']).map((line, at) => (
                <Txt key={at} selectable style={[type(18, 26, 700, '#FFFFFF'), { letterSpacing: 1, textAlign: 'center', fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }) }]}>
                  {line}
                </Txt>
              ))}
            </View>
          );
        if (block.type === 'facts')
          return (
            <View key={index} style={{ borderRadius: 18, backgroundColor: '#FFFFFF' }}>
              {(block.facts ?? []).map((fact, at) => (
                <View key={at} style={{ marginLeft: 16, paddingRight: 16, paddingVertical: 10, borderTopWidth: at ? 1 : 0, borderColor: C.hair, gap: 2 }}>
                  <Txt style={type(13.5, 18, 400, C.ink2)}>{fact.label}</Txt>
                  <Txt style={type(17, 22, 600)}>{fact.value}</Txt>
                </View>
              ))}
            </View>
          );
        if (block.type === 'list')
          return (
            <View key={index} style={{ gap: 6 }}>
              {(block.items ?? []).map((item, at) => (
                <Txt key={at} style={type(16, 22, 500, SOFT)}>{`• ${item}`}</Txt>
              ))}
            </View>
          );
        return (
          <Txt key={index} style={[type(16, 22, 500, SOFT), { textAlign: 'center' }]}>
            {block.text}
          </Txt>
        );
      })}
    </>
  );
}

function Fields({ form, typed, set }: { form: Form; typed: Typed; set: (next: Typed) => void }) {
  const fields = form.fields.filter(shown);
  if (!fields.length) return null;
  return (
    <View accessibilityLabel={form.legend} style={{ borderRadius: 18, backgroundColor: '#FFFFFF', overflow: 'hidden' }}>
      {fields.flatMap((field, index) => {
        const first = index === 0;
        if (field.type === 'checkbox') {
          const key = tick(field);
          return [<Choice key={key} round={false} first={first} label={field.label ?? field.value} hint={field.hint} checked={!!typed.checks[key]} onPress={() => set({ ...typed, checks: { ...typed.checks, [key]: !typed.checks[key] } })} />];
        }
        if (field.type === 'radio') {
          return [<Choice key={tick(field)} round first={first} label={field.label ?? field.value} hint={field.hint} checked={typed.values[field.name] === field.value} onPress={() => set({ ...typed, values: { ...typed.values, [field.name]: field.value } })} />];
        }
        if (field.type === 'select') {
          return (field.options ?? []).map((option, at) => (
            <Choice key={`${field.name}=${option.value}`} round first={first && at === 0} label={option.label} checked={typed.values[field.name] === option.value} onPress={() => set({ ...typed, values: { ...typed.values, [field.name]: option.value } })} />
          ));
        }
        return [<Box key={field.name} field={field} first={first} value={typed.values[field.name] ?? ''} onChange={(text) => set({ ...typed, values: { ...typed.values, [field.name]: text } })} />];
      })}
    </View>
  );
}

type Props = { page: Page; busy: boolean; error: string | null; onSend: (form: Form, typed: Typed, submit: Submit) => void; onOpen: (link: Link) => void; onClose: () => void };

export function Rendered({ page, busy, error, onSend, onOpen, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const [typed, setTyped] = useState(() => initial(page));
  const main = page.forms.find((form) => form.fields.some(shown)) ?? page.forms[0] ?? null;
  const primary = main ? (main.submits.find((s) => s.primary) ?? main.submits[0]) : null;
  const others = page.forms.flatMap((form) => form.submits.filter((submit) => !(form === main && submit === primary)).map((submit) => ({ form, submit })));
  const said = error ?? page.alert ?? (page.forms.some((f) => f.fields.some((x) => x.error)) ? null : (page.errors[0] ?? null));
  return (
    <Denim>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: Math.max(insets.top, 10) + 8, paddingHorizontal: 28, paddingBottom: 20, gap: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 26 }}>
            <Tap accessibilityRole="button" accessibilityLabel="Close" hitSlop={12} onPress={onClose}>
              <Txt style={type(15, 20, 600, 'rgba(255,255,255,0.8)')}>Close</Txt>
            </Tap>
            {page.step ? (
              <Txt accessibilityLabel={`Step ${page.step.current} of ${page.step.total}${page.step.label ? `, ${page.step.label}` : ''}`} style={type(13, 18, 600, 'rgba(255,255,255,0.8)')}>
                {`${page.step.current} of ${page.step.total}`}
              </Txt>
            ) : null}
          </View>
          <Txt accessibilityRole="header" aria-level={1} style={[type(28, 34, 700, '#FFFFFF'), { textAlign: 'center' }]}>
            {page.heading}
          </Txt>
          {said ? <Alert>{said}</Alert> : null}
          <Blocks body={page.body} />
          {page.forms.map((form, index) => (
            <Fields key={index} form={form} typed={typed} set={setTyped} />
          ))}
          {others.map(({ form, submit }, index) => (
            <Button key={index} outline label={submit.label} disabled={busy} onPress={() => onSend(form, typed, submit)} />
          ))}
          {page.links.map((link, index) => (
            <Tap key={index} accessibilityRole="link" accessibilityLabel={link.text} hitSlop={8} onPress={() => (link.external ? Linking.openURL(link.href) : onOpen(link))} style={{ alignSelf: 'center', paddingVertical: 6 }}>
              <Txt style={[type(16, 22, 600, '#FFFFFF'), { textDecorationLine: 'underline' }]}>{link.text}</Txt>
            </Tap>
          ))}
        </ScrollView>
        {main && primary ? (
          <View style={{ paddingHorizontal: 28, paddingTop: 8, paddingBottom: Math.max(insets.bottom, 14) + 14 }}>
            <Button label={primary.label} disabled={busy} onPress={() => onSend(main, typed, primary)} />
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </Denim>
  );
}
