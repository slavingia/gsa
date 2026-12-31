import { useState } from 'react';
import Svg, { Path, Rect } from 'react-native-svg';
import { KeyboardAvoidingView, Linking, Platform, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Tap } from '../components/motion';
import { Txt } from '../components/ui';
import { C, look, type } from '../theme';
import { code128c, runs } from './code128';
import { Card, Go } from './benefits/parts';
import { fold, initial, masked, shown, tick, type Block, type Field, type Form, type Link, SIGN_OUT, type Found, type Option, type Page, type Submit, type Typed } from './pages';
import { Alert, Button, Ground } from './ui';

const NUMERIC = new Set(['ssn', 'code', 'zip', 'date', 'month', 'day', 'year']);

const CONTENT: Record<string, 'oneTimeCode' | 'username' | 'emailAddress' | 'password' | 'newPassword' | 'telephoneNumber' | 'postalCode' | 'fullStreetAddress' | 'addressCity' | 'addressState' | 'givenName' | 'familyName'> = {
  'one-time-code': 'oneTimeCode',
  username: 'username',
  email: 'emailAddress',
  'current-password': 'password',
  'new-password': 'newPassword',
  tel: 'telephoneNumber',
  'postal-code': 'postalCode',
  'street-address': 'fullStreetAddress',
  'address-level2': 'addressCity',
  'address-level1': 'addressState',
  'given-name': 'givenName',
  'family-name': 'familyName',
};

function keyboard(field: Field) {
  if ((field.mask && NUMERIC.has(field.mask)) || field.input_mode === 'numeric') return 'number-pad' as const;
  if (field.type === 'email') return 'email-address' as const;
  if (field.type === 'tel' || field.mask === 'phone') return 'phone-pad' as const;
  if (field.type === 'number') return 'number-pad' as const;
  return 'default' as const;
}

function Box({ field, value, first, focus, onChange }: { field: Field; value: string; first: boolean; focus?: boolean; onChange: (text: string) => void }) {
  const label = field.label ?? field.name;
  const long = (field.hint?.length ?? 0) > 28;
  return (
    <View style={{ marginLeft: 16, paddingRight: 16, paddingVertical: 10, borderTopWidth: first ? 0 : 1, borderColor: C.hair, gap: 2 }}>
      <Txt style={type(13.5, 18, 400, C.ink2)}>{label}</Txt>
      {long ? <Txt style={type(13.5, 18, 400, C.ink2)}>{field.hint}</Txt> : null}
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={field.hint}
        autoFocus={focus}
        maxFontSizeMultiplier={1.3}
        {...(field.mask ? { value } : { defaultValue: value })}
        onChangeText={(text) => onChange(masked(field.mask, text))}
        placeholder={long ? undefined : field.hint}
        placeholderTextColor={look().quiet}
        secureTextEntry={field.type === 'password'}
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        autoComplete={(field.autocomplete ?? 'off') as 'off'}
        textContentType={CONTENT[field.autocomplete ?? ''] ?? 'none'}
        passwordRules={field.autocomplete === 'new-password' ? 'minlength: 12;' : undefined}
        enterKeyHint="done"
        keyboardType={keyboard(field)}
        maxLength={field.max_length}
        multiline={field.type === 'textarea'}
        style={[type(17, 22, 600), { paddingVertical: 2 }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null]}
      />
      {field.error ? <Txt accessibilityRole="alert" style={type(13.5, 18, 600, C.red)}>{field.error}</Txt> : null}
    </View>
  );
}

function Choice({ label, hint, checked, round, first, onPress }: { label: string; hint?: string; checked: boolean; round: boolean; first: boolean; onPress: () => void }) {
  return (
    <Tap accessibilityRole={round ? 'radio' : 'checkbox'} accessibilityLabel={label} accessibilityHint={hint} accessibilityState={{ checked }} onPress={onPress}>
      <View style={{ marginLeft: 16, paddingRight: 16, paddingVertical: 14, minHeight: 56, borderTopWidth: first ? 0 : 1, borderColor: C.hair, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 24, height: 24, borderRadius: round ? 12 : 6, borderWidth: 2, borderColor: checked ? C.blue : look().quiet, backgroundColor: checked ? C.blue : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
          {checked ? <View style={{ width: 8, height: 8, borderRadius: round ? 4 : 2, backgroundColor: look().onFill }} /> : null}
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt style={type(17, 22, 600)}>{label}</Txt>
          {hint ? <Txt style={type(13.5, 18, 400, C.ink2)}>{hint}</Txt> : null}
        </View>
      </View>
    </Tap>
  );
}

function Blocks({ body, rows, onOpen }: { body: Block[]; rows: Map<object, Link>; onOpen: (link: Link) => void }) {
  const prose = body.some((block) => block.type === 'heading');
  return (
    <>
      {body.map((block, index) => {
        if (block.type === 'code')
          return (
            <View key={index} style={{ borderRadius: 12, backgroundColor: look().wash, paddingHorizontal: 14, paddingVertical: 12, gap: 4 }}>
              {(block.items ?? [block.text ?? '']).map((line, at) => (
                <Txt key={at} selectable style={[type(18, 26, 700, look().title), { letterSpacing: 1, textAlign: 'center', fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }) }]}>
                  {line}
                </Txt>
              ))}
            </View>
          );
        if (block.type === 'heading')
          return (
            <Txt key={index} accessibilityRole="header" aria-level={2} style={type(19, 25, 700, look().title)}>
              {block.text}
            </Txt>
          );
        if (block.type === 'barcode') {
          const modules = !block.format || block.format === 'code128' ? code128c(block.value ?? '') : null;
          if (!modules) return null;
          return (
            <View key={index} accessible accessibilityRole="image" accessibilityLabel={`Barcode ${block.value}`} style={{ borderRadius: 18, backgroundColor: '#FFFFFF', padding: 18, alignItems: 'center', gap: 8 }}>
              <Svg width="100%" height={84} viewBox={`0 0 ${modules.length} 10`} preserveAspectRatio="none">
                {runs(modules).map((bar) => (
                  <Rect key={bar.at} x={bar.at} y={0} width={bar.width} height={10} fill="#000000" />
                ))}
              </Svg>
              <Txt selectable style={[type(17, 22, 700, '#0D1424'), { letterSpacing: 2 }]}>{block.text ?? block.value}</Txt>
            </View>
          );
        }
        if (block.type === 'facts')
          return (
            <View key={index} style={{ borderRadius: 18, backgroundColor: look().sheet, boxShadow: `0px 0px 0px 1px ${look().rim}, ${look().lift}` }}>
              {(block.facts ?? []).map((fact, at) => {
                const link = rows.get(fact);
                const row = { marginLeft: 16, paddingRight: 16, paddingVertical: 10, borderTopWidth: at ? 1 : 0, borderColor: C.hair, gap: 2 };
                const words = (
                  <>
                    <Txt style={type(13.5, 18, 400, C.ink2)}>{fact.label}</Txt>
                    <Txt style={type(17, 22, 600)}>{fact.value}</Txt>
                  </>
                );
                return link ? (
                  <Tap key={at} accessibilityRole="link" accessibilityLabel={link.label ?? fact.value} onPress={() => onOpen(link)} style={[row, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
                    <View style={{ flex: 1, gap: 2 }}>{words}</View>
                    <Svg width={9} height={16} viewBox="0 0 9 16">
                      <Path d="M1.5 1.5 8 8l-6.5 6.5" stroke={C.ink2} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
                    </Svg>
                  </Tap>
                ) : (
                  <View key={at} style={row}>{words}</View>
                );
              })}
            </View>
          );
        if (block.type === 'list')
          return (
            <View key={index} style={{ gap: 6 }}>
              {(block.items ?? []).map((item, at) => (
                <Txt key={at} style={type(16, 22, 500, look().text)}>{`• ${item}`}</Txt>
              ))}
            </View>
          );
        return (
          <Txt key={index} style={[type(16, 22, 500, look().text), { textAlign: prose ? 'left' : 'center' }]}>
            {block.text}
          </Txt>
        );
      })}
    </>
  );
}

function Select({ field, value, first, onPick }: { field: Field; value: string; first: boolean; onPick: (value: string) => void }) {
  const options = field.options ?? [];
  const [open, setOpen] = useState(false);
  const chosen = options.find((option) => option.value === value);
  if (options.length <= 5) {
    return (
      <>
        {options.map((option, at) => (
          <Choice key={option.value} round first={first && at === 0} label={option.label} checked={value === option.value} onPress={() => onPick(option.value)} />
        ))}
      </>
    );
  }
  return (
    <>
      <Tap accessibilityRole="button" accessibilityLabel={`${field.label ?? field.name}, ${chosen?.label ?? 'not chosen'}`} accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)}>
        <View style={{ marginLeft: 16, paddingRight: 16, paddingVertical: 10, minHeight: 56, borderTopWidth: first ? 0 : 1, borderColor: C.hair, gap: 2 }}>
          <Txt style={type(13.5, 18, 400, C.ink2)}>{field.label ?? field.name}</Txt>
          <Txt style={type(17, 22, 600, chosen ? C.ink : look().quiet)}>{chosen?.label ?? 'Choose'}</Txt>
        </View>
      </Tap>
      {open
        ? options.map((option) => (
            <Choice
              key={option.value}
              round
              first={false}
              label={option.label}
              checked={value === option.value}
              onPress={() => {
                onPick(option.value);
                setOpen(false);
              }}
            />
          ))
        : null}
    </>
  );
}

function Lookup({ field, value, first, onPick, onLookup }: { field: Field; value: string; first: boolean; onPick: (value: string) => void; onLookup: (field: Field, query: string) => Promise<Found> }) {
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<Found | null>(null);
  const [busy, setBusy] = useState(false);
  const search = async () => {
    if (!query.trim() || busy) return;
    setBusy(true);
    setFound(await onLookup(field, query.trim()));
    setBusy(false);
  };
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', borderTopWidth: first ? 0 : 1, borderColor: C.hair }}>
        <View style={{ flex: 1 }}>
          <Box field={{ ...field, type: 'text', mask: undefined }} first value={query} onChange={setQuery} />
        </View>
        <Tap accessibilityRole="button" accessibilityLabel="Search" accessibilityState={{ busy }} hitSlop={8} onPress={search} style={{ paddingHorizontal: 16, paddingVertical: 16 }}>
          <Txt style={type(16, 22, 700, C.blue)}>Search</Txt>
        </Tap>
      </View>
      {found && (found.message || !found.results.length) ? (
        <View style={{ marginLeft: 16, paddingRight: 16, paddingVertical: 12, borderTopWidth: 1, borderColor: C.hair }}>
          <Txt accessibilityLiveRegion="polite" style={type(15, 20, 500, C.ink2)}>{found.message ?? 'Nothing found.'}</Txt>
        </View>
      ) : null}
      {(found?.results ?? []).map((option) => (
        <Choice key={option.value} round first={false} label={option.label} hint={(option as Option & { hint?: string }).hint} checked={value === option.value} onPress={() => onPick(option.value)} />
      ))}
    </>
  );
}

function Fields({ form, typed, set, focus, onLookup }: { form: Form; typed: Typed; set: (next: Typed) => void; focus: boolean; onLookup: (field: Field, query: string) => Promise<Found> }) {
  const fields = form.fields.filter(shown);
  if (!fields.length) return null;
  return (
    <View accessibilityLabel={form.legend} style={{ borderRadius: 18, backgroundColor: look().sheet, boxShadow: `0px 0px 0px 1px ${look().rim}, ${look().lift}`, overflow: 'hidden' }}>
      {fields.flatMap((field, index) => {
        const first = index === 0;
        if (field.type === 'checkbox') {
          const key = tick(field);
          return [<Choice key={key} round={false} first={first} label={field.label ?? field.value} hint={field.hint} checked={!!typed.checks[key]} onPress={() => set({ ...typed, checks: { ...typed.checks, [key]: !typed.checks[key] } })} />];
        }
        if (field.type === 'radio') {
          return [<Choice key={tick(field)} round first={first} label={field.label ?? field.value} hint={field.hint} checked={typed.values[field.name] === field.value} onPress={() => set({ ...typed, values: { ...typed.values, [field.name]: field.value } })} />];
        }
        const pick = (value: string) => set({ ...typed, values: { ...typed.values, [field.name]: value } });
        if (field.type === 'select') return [<Select key={field.name} field={field} first={first} value={typed.values[field.name] ?? ''} onPick={pick} />];
        if (field.type === 'lookup') return [<Lookup key={field.name} field={field} first={first} value={typed.values[field.name] ?? ''} onPick={pick} onLookup={onLookup} />];
        return [<Box key={field.name} field={field} first={first} focus={focus && index === 0} value={typed.values[field.name] ?? ''} onChange={(text) => set({ ...typed, values: { ...typed.values, [field.name]: text } })} />];
      })}
    </View>
  );
}

type Extra = { label: string; sub?: string; onPress: () => void };

const DESTRUCTIVE = /\/delete$/;

function Listed({ more, links, onOpen }: { more: Extra[]; links: Link[]; onOpen: (link: Link) => void }) {
  const inside = links.filter((link) => !link.external);
  const usual = inside.filter((link) => !DESTRUCTIVE.test(link.href));
  const last = inside.filter((link) => DESTRUCTIVE.test(link.href));
  return (
    <>
      {more.length ? (
        <Card>
          {more.map((entry, index) => (
            <Go key={entry.label} first={index === 0} title={entry.label} sub={entry.sub} onPress={entry.onPress} />
          ))}
        </Card>
      ) : null}
      {usual.length ? (
        <Card>
          {usual.map((link, index) => (
            <Go key={link.href} first={index === 0} title={link.label ?? link.text} sub={link.note} onPress={() => onOpen(link)} />
          ))}
        </Card>
      ) : null}
      {last.length ? (
        <View style={{ marginTop: 12 }}>
          <Card>
            {last.map((link, index) => (
              <Go key={link.href} first={index === 0} tone={C.red} title={link.label ?? link.text} sub={link.note} onPress={() => onOpen(link)} />
            ))}
          </Card>
        </View>
      ) : null}
      <Loose more={[]} links={links.filter((link) => link.external)} onOpen={onOpen} />
    </>
  );
}

function Loose({ more, links, onOpen }: { more: Extra[]; links: Link[]; onOpen: (link: Link) => void }) {
  return (
    <>
          {(more ?? []).map((entry) => (
            <Tap key={entry.label} accessibilityRole="link" accessibilityLabel={entry.label} hitSlop={8} onPress={entry.onPress} style={{ alignSelf: 'center', paddingVertical: 6 }}>
              <Txt style={[type(16, 22, 600, look().title), { textDecorationLine: 'underline', textAlign: 'center' }]}>{entry.label}</Txt>
            </Tap>
          ))}
          {links.map((link, index) =>
            link.external && /^https?:/i.test(link.href) ? (
              <View key={index} accessible accessibilityLabel={`${link.text}, at ${link.href.replace(/^https?:\/\//i, '')}`} style={{ alignItems: 'center', gap: 2, paddingVertical: 6 }}>
                <Txt style={type(16, 22, 600, look().title)}>{link.text}</Txt>
                <Txt selectable style={[type(13.5, 18, 500, look().quiet), { textAlign: 'center' }]}>{link.href.replace(/^https?:\/\//i, '')}</Txt>
              </View>
            ) : (
              <Tap key={index} accessibilityRole="link" accessibilityLabel={link.label ?? link.text} hitSlop={8} onPress={() => (link.external ? Linking.openURL(link.href) : onOpen(link))} style={{ alignSelf: 'center', paddingVertical: 6 }}>
                <Txt style={[type(16, 22, 600, look().title), { textDecorationLine: 'underline', textAlign: 'center' }]}>{link.label ?? link.text}</Txt>
              </Tap>
            ),
          )}
    </>
  );
}

type Props = { page: Page; busy: boolean; error: string | null; onSend: (form: Form, typed: Typed, submit: Submit) => void; onOpen: (link: Link) => void; onLookup: (field: Field, query: string) => Promise<Found>; onClose: () => void; more?: { label: string; sub?: string; onPress: () => void }[] };

export function Rendered({ page, busy, error, onSend, onOpen, onLookup, onClose, more }: Props) {
  const insets = useSafeAreaInsets();
  const [typed, setTyped] = useState(() => initial(page));
  const folded = fold(page.body, page.links);
  const leave = page.forms.find((form) => form.id === SIGN_OUT) ?? null;
  const drawn = page.forms.filter((form) => form !== leave);
  const main = drawn.find((form) => form.fields.some(shown)) ?? drawn[0] ?? null;
  const primary = main ? (main.submits.find((s) => s.primary) ?? main.submits.find((s) => s.primary !== false) ?? null) : null;
  const others = drawn.flatMap((form) => form.submits.filter((submit) => !(form === main && submit === primary)).map((submit) => ({ form, submit })));
  const said = error ?? page.alert ?? (page.forms.some((f) => f.fields.some((x) => x.error)) ? null : (page.errors[0] ?? null));
  return (
    <Ground>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: Math.max(insets.top, 10) + 8, paddingHorizontal: 28, paddingBottom: 20, gap: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 26 }}>
            <Tap accessibilityRole="button" accessibilityLabel="Close" hitSlop={12} onPress={onClose}>
              <Txt style={type(15, 20, 600, look().quiet)}>Close</Txt>
            </Tap>
            {page.step ? (
              <Txt accessibilityLabel={`Step ${page.step.current} of ${page.step.total}${page.step.label ? `, ${page.step.label}` : ''}`} style={type(13, 18, 600, look().quiet)}>
                {`${page.step.current} of ${page.step.total}`}
              </Txt>
            ) : null}
            {leave ? (
              <Tap accessibilityRole="button" accessibilityLabel={leave.submits[0].label} hitSlop={12} disabled={busy} onPress={() => onSend(leave, typed, leave.submits[0])}>
                <Txt style={type(15, 20, 600, look().quiet)}>{leave.submits[0].label}</Txt>
              </Tap>
            ) : page.step ? (
              <View style={{ width: 40 }} />
            ) : null}
          </View>
          <Txt accessibilityRole="header" aria-level={1} style={[type(28, 34, 700, look().title), { textAlign: 'center' }]}>
            {page.heading}
          </Txt>
          {said ? <Alert>{said}</Alert> : null}
          <Blocks body={page.body} rows={folded.rows} onOpen={onOpen} />
          {drawn.map((form, index) => (
            <Fields key={index} form={form} typed={typed} set={setTyped} focus={form === main && !said && form.fields.filter(shown).length <= 2} onLookup={onLookup} />
          ))}
          {others.map(({ form, submit }, index) => (
            <Button key={index} outline label={submit.label} disabled={busy} onPress={() => onSend(form, typed, submit)} />
          ))}
          {page.screen === 'account' ? <Listed more={more ?? []} links={folded.rest} onOpen={onOpen} /> : <Loose more={more ?? []} links={folded.rest} onOpen={onOpen} />}
        </ScrollView>
        {main && primary ? (
          <View style={{ paddingHorizontal: 28, paddingTop: 8, paddingBottom: Math.max(insets.bottom, 14) + 14 }}>
            <Button label={primary.label} disabled={busy} onPress={() => onSend(main, typed, primary)} />
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </Ground>
  );
}
