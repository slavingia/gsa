import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View, type TextProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Tap } from '../../components/motion';
import { C, look, type } from '../../theme';
import { Ground } from '../ui';
import { B, fills } from '../words';
import { isDay, realDay, type Answer, type Day, type Question } from './finder';


export function Say({ cap = 0, ...props }: TextProps & { cap?: number }) {
  const marked = Platform.OS === 'web' ? ({ dataSet: { cap: String(cap) } } as object) : null;
  return <Text maxFontSizeMultiplier={cap} {...marked} {...props} />;
}

type FrameProps = { title: string; line?: string; step?: { at: number; of: number }; onBack: () => void; back?: string; onDone?: () => void; action?: ReactNode; turn?: number; children?: ReactNode };

export function Frame({ title, line, step, onBack, back = B.back, onDone, action, turn = 0, children }: FrameProps) {
  const insets = useSafeAreaInsets();
  const heading = useRef<ComponentRef<typeof View>>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
    if (Platform.OS === 'web' && heading.current instanceof HTMLElement) heading.current.focus({ preventScroll: true });
  }, [title, turn]);
  return (
    <Ground>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: Math.max(insets.top, 10) + 8, paddingHorizontal: 28, paddingBottom: 44, gap: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, gap: 12 }}>
            <Tap accessibilityRole="button" accessibilityLabel={back} hitSlop={12} onPress={onBack} style={{ minHeight: 44, justifyContent: 'center' }}>
              <Say cap={1.5} style={type(15, 20, 600, look().quiet)}>{back}</Say>
            </Tap>
            {step ? (
              <Say cap={1.5} accessibilityLabel={fills(B.stepSaid, step.at, step.of)} style={type(13, 18, 600, look().quiet)}>
                {fills(B.step, step.at, step.of)}
              </Say>
            ) : null}
            {onDone ? (
              <Tap accessibilityRole="button" accessibilityLabel={B.done} hitSlop={12} onPress={onDone} style={{ minHeight: 44, justifyContent: 'center' }}>
                <Say cap={1.5} style={type(15, 20, 600, look().quiet)}>{B.done}</Say>
              </Tap>
            ) : (
              <View style={{ width: 40 }} />
            )}
          </View>
          <View ref={heading} accessible accessibilityRole="header" aria-level={1} tabIndex={Platform.OS === 'web' ? -1 : undefined}>
            <Say cap={1.5} style={[type(28, 34, 700, look().title), { textAlign: 'center' }]}>{title}</Say>
          </View>
          {line ? <Say style={[type(16, 22, 500, look().text), { textAlign: 'center', marginTop: -8 }]}>{line}</Say> : null}
          {children}
        </ScrollView>
        {action ? <View style={{ paddingHorizontal: 28, paddingTop: 8, paddingBottom: Math.max(insets.bottom, 14) + 14 }}>{action}</View> : null}
      </KeyboardAvoidingView>
    </Ground>
  );
}

export function Card({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <View accessibilityLabel={label} style={{ borderRadius: 18, backgroundColor: look().sheet, boxShadow: `0px 0px 0px 1px ${look().rim}, ${look().lift}`, overflow: 'hidden' }}>
      {children}
    </View>
  );
}

export function Group({ title, count }: { title: string; count?: number }) {
  return (
    <Say cap={1.5} accessibilityRole="header" aria-level={2} accessibilityLabel={count === undefined ? title : `${title}, ${count}`} style={[type(19, 25, 700, look().title), { marginTop: 8 }]}>
      {count === undefined ? title : `${title} · ${count}`}
    </Say>
  );
}

export function Note({ children, center }: { children: string; center?: boolean }) {
  return <Say style={[type(14, 20, 500, look().text), center ? { textAlign: 'center' } : null]}>{children}</Say>;
}

export function Go({ title, sub, first, tone, onPress }: { title: string; sub?: string; first: boolean; tone?: string; onPress: () => void }) {
  return (
    <Tap accessibilityRole="button" accessibilityLabel={sub ? `${title}, ${sub}` : title} highlight={look().down} scale={1} onPress={onPress}>
      <View style={{ marginLeft: 16, paddingRight: 14, paddingVertical: 14, minHeight: 64, borderTopWidth: first ? 0 : 1, borderColor: C.hair, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1, gap: 3 }}>
          <Say style={type(17, 22, 600, tone)}>{title}</Say>
          {sub ? <Say style={type(14, 19, 400, C.ink2)}>{sub}</Say> : null}
        </View>
        <Svg width={9} height={16} viewBox="0 0 9 16">
          <Path d="M1.5 1.5 8 8l-6.5 6.5" stroke={C.ink2} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </Svg>
      </View>
    </Tap>
  );
}

export function Mark({ state }: { state: boolean | null }) {
  const color = state === true ? C.green : state === false ? C.red : look().quiet;
  const path = state === true ? 'M5 12.5l4.5 4.5L19 7.5' : state === false ? 'M6.5 6.5l11 11M17.5 6.5l-11 11' : 'M6 12h12';
  return (
    <Svg aria-hidden width={22} height={22} viewBox="0 0 24 24">
      <Path d={path} stroke={color} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}

function Pill({ label, checked, focusable, onPress }: { label: string; checked: boolean; focusable: boolean; onPress: () => void }) {
  return (
    <Tap accessibilityRole="radio" accessibilityLabel={label} accessibilityHint={checked ? B.again : undefined} accessibilityState={{ checked }} tabIndex={focusable ? 0 : -1} sound="select" hap="select" onPress={onPress} style={{ flexGrow: 1, flexBasis: '40%' }}>
      <View style={{ minHeight: 48, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: checked ? look().fill : look().quiet, backgroundColor: checked ? look().fill : look().sheet }}>
        <Say style={[type(17, 22, 700, checked ? look().onFill : C.ink), { textAlign: 'center' }]}>{label}</Say>
      </View>
    </Tap>
  );
}

function Line({ label, checked, focusable, onPress }: { label: string; checked: boolean; focusable: boolean; onPress: () => void }) {
  return (
    <Tap accessibilityRole="radio" accessibilityLabel={label} accessibilityHint={checked ? B.again : undefined} accessibilityState={{ checked }} tabIndex={focusable ? 0 : -1} sound="select" hap="select" highlight={look().down} scale={1} onPress={onPress}>
      <View style={{ paddingVertical: 12, minHeight: 48, borderTopWidth: 1, borderColor: C.hair, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: checked ? look().fill : look().quiet, backgroundColor: checked ? look().fill : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
          {checked ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: look().onFill }} /> : null}
        </View>
        <Say style={[type(16, 22, 600), { flex: 1 }]}>{label}</Say>
      </View>
    </Tap>
  );
}

const two = (value: number) => String(value).padStart(2, '0');

type Typed = { month: string; day: string; year: string };

const typedFrom = (value: Answer | undefined): Typed => (isDay(value) ? { month: two(value.month), day: two(value.day), year: String(value.year) } : { month: '', day: '', year: '' });

export const dateState = (typed: Typed, today: Day): { value: Day | undefined; wrong: boolean } => {
  const empty = !typed.month && !typed.day && !typed.year;
  if (empty) return { value: undefined, wrong: false };
  const value = { year: Number(typed.year), month: Number(typed.month), day: Number(typed.day) };
  const whole = typed.year.length === 4 && !!typed.month && !!typed.day;
  return whole && realDay(value, today) ? { value, wrong: false } : { value: undefined, wrong: true };
};

function Dates({ legend, value, today, strict, onChange, onWrong }: { legend: string; value: Answer | undefined; today: Day; strict: boolean; onChange: (value: Day | undefined) => void; onWrong: (wrong: boolean) => void }) {
  const [typed, setTyped] = useState(() => typedFrom(value));
  const day = useRef<ComponentRef<typeof TextInput>>(null);
  const year = useRef<ComponentRef<typeof TextInput>>(null);
  const state = dateState(typed, today);
  const whole = typed.year.length === 4 && !!typed.month && !!typed.day;
  const said = state.wrong && (strict || whole);
  const edit = (part: keyof Typed, text: string) => {
    const next = { ...typed, [part]: text.replace(/\D/g, '') };
    setTyped(next);
    const after = dateState(next, today);
    onChange(after.value);
    onWrong(after.wrong);
    if (part === 'month' && next.month.length === 2) day.current?.focus();
    if (part === 'day' && next.day.length === 2) year.current?.focus();
  };
  const box = (part: keyof Typed, label: string, length: number, hint: string, ref?: typeof day) => (
    <View style={{ flexGrow: part === 'year' ? 2 : 1, flexBasis: part === 'year' ? 96 : 64, gap: 4 }}>
      <Say style={type(14, 19, 500, C.ink2)}>{label}</Say>
      <TextInput
        ref={ref}
        accessibilityLabel={`${legend}, ${label}`}
        value={typed[part]}
        onChangeText={(text) => edit(part, text)}
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={length}
        placeholder={hint}
        placeholderTextColor={look().quiet}
        autoCorrect={false}
        maxFontSizeMultiplier={2}
        {...(Platform.OS === 'web' ? ({ dataSet: { cap: '2' } } as object) : null)}
        style={[type(18, 24, 600, C.ink), { minHeight: 48, borderRadius: 12, borderWidth: 2, borderColor: said ? C.red : look().quiet, paddingHorizontal: 12, paddingVertical: 8 }, Platform.OS === 'web' ? ({ outlineOffset: 2 } as object) : null]}
      />
    </View>
  );
  return (
    <>
      <View role="group" aria-label={legend} accessibilityLabel={legend} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {box('month', B.month, 2, 'MM')}
        {box('day', B.day, 2, 'DD', day)}
        {box('year', B.year, 4, 'YYYY', year)}
      </View>
      {said ? <Say accessibilityRole="alert" accessibilityLiveRegion="polite" style={type(14, 19, 600, C.red)}>{B.badDate}</Say> : null}
    </>
  );
}

type AskProps = { question: Question; value: Answer | undefined; passport: string | null; today: Day; strict: boolean; onChange: (value: Answer | undefined) => void; onWrong: (wrong: boolean) => void };

export function Ask({ question, value, passport, today, strict, onChange, onWrong }: AskProps) {
  const options = question.options ?? [];
  const pick = (index: number) => onChange(value === index ? undefined : index);
  const open = typeof value !== 'number';
  return (
    <Card>
      <View style={{ padding: 16, gap: 12 }}>
        <View style={{ gap: 4 }}>
          <Say accessibilityRole="header" aria-level={2} style={type(17, 23, 700)}>{question.legend}</Say>
          {question.hint ? <Say style={type(14, 19, 400, C.ink2)}>{question.hint}</Say> : null}
          {passport ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Mark state />
              <Say style={[type(14, 19, 600, C.green), { flex: 1 }]}>{passport}</Say>
            </View>
          ) : null}
        </View>
        {question.type === 'date' ? (
          <Dates legend={question.legend} value={value} today={today} strict={strict} onChange={onChange} onWrong={onWrong} />
        ) : options.length <= 3 ? (
          <View accessibilityRole="radiogroup" accessibilityLabel={question.legend} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {options.map((option, index) => (
              <Pill key={option} label={option} checked={value === index} focusable={value === index || (open && index === 0)} onPress={() => pick(index)} />
            ))}
          </View>
        ) : (
          <View accessibilityRole="radiogroup" accessibilityLabel={question.legend} style={{ marginBottom: -8 }}>
            {options.map((option, index) => (
              <Line key={option} label={option} checked={value === index} focusable={value === index || (open && index === 0)} onPress={() => pick(index)} />
            ))}
          </View>
        )}
      </View>
    </Card>
  );
}
