import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';
import { encodeQR } from 'qr';

import { Tap } from '../../components/motion';
import { Txt } from '../../components/ui';
import { look, type } from '../../theme';
import { Alert, useScene } from '../ui';
import { W } from '../words';

/** The consent link as a QR code, drawn from its modules. The link holds only the eight-letter code. */
export function Code({ link, size }: { link: string; size: number }) {
  const rows = link.length <= 300 ? (encodeQR(link, 'raw', { ecc: 'medium', border: 4 }) as boolean[][]) : [];
  const n = rows.length || 1;
  const path = rows.map((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : '')).join('')).join('');
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="QR code" style={{ width: size, height: size, borderRadius: 18, overflow: 'hidden', backgroundColor: '#FFFFFF' }}>
      <Svg width={size} height={size} viewBox={`0 0 ${n} ${n}`}>
        <Rect width={n} height={n} fill="#FFFFFF" />
        <Path d={path} fill="#0D1424" />
      </Svg>
    </View>
  );
}

/** The code in letters, spaced in two fours so it can be read across a desk. */
export const spaced = (code: string) => `${code.slice(0, 4)} ${code.slice(4)}`;

/** Browser harness only: an invented face, drawn, where the sample chip holds no photo. */
export function StandIn({ size }: { size: number }) {
  return (
    <Svg width={size} height={size * 1.25} viewBox="0 0 100 125" aria-hidden>
      <Rect width={100} height={125} fill="#C9D3E4" />
      <Path d="M10 125c0-26 18-38 40-38s40 12 40 38z" fill="#5B6F94" />
      <Ellipse cx={50} cy={56} rx={23} ry={29} fill="#E8C9A8" />
      <Path d="M27 52c0-21 10-29 23-29s23 8 23 29c-5-12-13-15-23-15s-18 3-23 15z" fill="#4A3A2C" />
      <Circle cx={41} cy={56} r={2.4} fill="#2A2A2A" />
      <Circle cx={59} cy={56} r={2.4} fill="#2A2A2A" />
      <Path d="M43 70q7 4 14 0" stroke="#8A4B3C" strokeWidth={1.8} fill="none" strokeLinecap="round" />
    </Svg>
  );
}

/** Whether this phone can draw the chip's photo. JPEG 2000 draws on an iPhone only. */
export const drawable = (face: { uri: string; kind: string } | null) => !!face && (face.kind === 'JPEG' || Platform.OS === 'ios');

/** The chip's photo as large as the screen allows, or the harness's stand-in. Never saved and never sent anywhere. */
export function Portrait({ face, standIn, width }: { face: { uri: string; kind: string } | null; standIn: boolean; width: number }) {
  const height = width * 1.25;
  return (
    <View style={{ width, height, borderRadius: 16, overflow: 'hidden', backgroundColor: look().tile }}>
      {drawable(face) ? <Image accessibilityIgnoresInvertColors source={{ uri: face!.uri }} resizeMode="cover" style={{ width, height }} /> : standIn ? <StandIn size={width} /> : null}
    </View>
  );
}

/** A box to tick, with its words beside it. It is never disabled. */
export function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  const l = useScene();
  return (
    <Tap accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked }} aria-checked={checked} scale={1} onPress={() => onChange(!checked)} style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start', paddingVertical: 8 }}>
      <View style={{ width: 28, height: 28, borderRadius: 8, borderWidth: 2, borderColor: l.fill, backgroundColor: checked ? l.fill : 'transparent', alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
        {checked ? (
          <Svg width={16} height={16} viewBox="0 0 16 16" aria-hidden>
            <Path d="M3 8.5l3.2 3L13 4.5" stroke={l.onFill} strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        ) : null}
      </View>
      <Txt style={[type(16, 22, 600, l.title), { flex: 1 }]}>{label}</Txt>
    </Tap>
  );
}

/** One choice among a few, as a row with a ring. A group of these is a radiogroup. */
export function Choice({ label, chosen, onPress }: { label: string; chosen: boolean; onPress: () => void }) {
  const l = useScene();
  return (
    <Tap accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: chosen }} aria-checked={chosen} scale={1} onPress={onPress} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', minHeight: 48 }}>
      <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: l.fill, alignItems: 'center', justifyContent: 'center' }}>
        {chosen ? <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: l.fill }} /> : null}
      </View>
      <Txt style={[type(16, 22, 600, l.title), { flex: 1 }]}>{label}</Txt>
    </Tap>
  );
}

/** A quiet button in words, for a second way out. */
export function Quiet({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Tap accessibilityRole="button" accessibilityLabel={label} hitSlop={8} onPress={onPress} style={{ alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }}>
      <Txt style={[type(16, 22, 600, useScene().title), { textDecorationLine: 'underline', textAlign: 'center' }]}>{label}</Txt>
    </Tap>
  );
}

type FieldProps = {
  id: string;
  label: string;
  hint?: string;
  value: string;
  onChange: (text: string) => void;
  wrong?: boolean;
  secret?: boolean;
  numeric?: boolean;
  phone?: boolean;
  caps?: boolean;
  max?: number;
  first?: boolean;
};

/**
 * A field the person fills in on their own phone. Nothing here autofills, suggests or remembers what is typed; a secret
 * field (the Social Security number) is masked until the person turns on Show.
 */
export function Field({ id, label, hint, value, onChange, wrong, secret, numeric, phone, caps, max, first }: FieldProps) {
  const [shown, setShown] = useState(false);
  const box = useRef<ComponentRef<typeof TextInput>>(null);
  useEffect(() => {
    if (first && Platform.OS === 'web') box.current?.focus();
  }, [first]);
  const l = look();
  return (
    <View style={{ gap: 6 }}>
      <Txt nativeID={`${id}-label`} style={type(15, 20, 600, l.title)}>{label}</Txt>
      {hint ? <Txt nativeID={`${id}-hint`} style={type(14, 19, 500, l.quiet)}>{hint}</Txt> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, borderRadius: 14, borderWidth: 1.5, borderColor: wrong ? l.title : l.line, backgroundColor: l.sheet, paddingHorizontal: 14, overflow: 'hidden' }}>
        <TextInput
          ref={box}
          testID={`${id}-input`}
          accessibilityLabel={label}
          accessibilityHint={hint}
          aria-labelledby={`${id}-label`}
          aria-describedby={hint ? `${id}-hint` : undefined}
          aria-invalid={!!wrong}
          value={value}
          onChangeText={onChange}
          secureTextEntry={secret && !shown}
          keyboardType={numeric ? 'number-pad' : phone ? 'phone-pad' : 'default'}
          inputMode={numeric ? 'numeric' : phone ? 'tel' : 'text'}
          autoCapitalize={caps ? 'characters' : 'words'}
          maxLength={max}
          autoComplete="off"
          textContentType="none"
          autoCorrect={false}
          spellCheck={false}
          importantForAutofill="no"
          contextMenuHidden={secret && !shown}
          maxFontSizeMultiplier={1.6}
          style={[{ flex: 1, minWidth: 0, paddingVertical: 12 }, type(19, 25, 600, l.title), Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null]}
        />
        {secret ? (
          <Tap testID={`${id}-show`} accessibilityRole="switch" accessibilityLabel={`Show ${label.toLowerCase()}`} accessibilityState={{ checked: shown }} hitSlop={8} onPress={() => setShown((was) => !was)} style={{ minHeight: 44, flexShrink: 0, justifyContent: 'center' }}>
            <Txt numberOfLines={1} style={[type(15, 20, 600, l.title), { textDecorationLine: 'underline' }]}>{shown ? 'Hide' : 'Show'}</Txt>
          </Tap>
        ) : null}
      </View>
    </View>
  );
}

/** Calls `step` every `ms` while the screen stays, and stops when it says so. */
export function usePoll(step: (() => Promise<boolean>) | null, ms = 2000) {
  useEffect(() => {
    if (!step) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const tick = async () => {
      let done = false;
      try {
        done = await step();
      } catch {
        done = false;
      }
      if (live && !done) timer = setTimeout(tick, ms);
    };
    tick();
    return () => {
      live = false;
      if (timer) clearTimeout(timer);
    };
  }, [step, ms]);
}

type LongProps = { title: string; line?: string; alert?: string | null; harness?: boolean; action?: ReactNode; children?: ReactNode };

/** A screen whose content can be taller than the phone: the title, one line, the content, then its buttons. */
export function Long({ title, line, alert, harness, action, children }: LongProps) {
  const insets = useSafeAreaInsets();
  const heading = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    if (Platform.OS === 'web' && heading.current instanceof HTMLElement) heading.current.focus({ preventScroll: true });
  }, [title]);
  const l = look();
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: l.page }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, paddingTop: Math.max(insets.top, 10) + 34, paddingBottom: Math.max(insets.bottom, 14) + 14, paddingHorizontal: 28, gap: 16 }}>
        <View ref={heading} accessible accessibilityRole="header" aria-level={1} tabIndex={Platform.OS === 'web' ? -1 : undefined}>
          <Txt style={[type(28, 34, 700, l.title), { textAlign: 'center' }]}>{title}</Txt>
        </View>
        {line ? <Txt style={[type(16, 22, 500, l.text), { textAlign: 'center' }]}>{line}</Txt> : null}
        {alert ? <Alert>{alert}</Alert> : null}
        {children}
        <View style={{ flex: 1 }} />
        {harness ? <Txt style={[type(13, 18, 600, l.text), { textAlign: 'center' }]}>{W.done.harness}</Txt> : null}
        {action}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
