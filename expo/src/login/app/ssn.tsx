import { router } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Tap } from '../../components/motion';
import { Txt } from '../../components/ui';
import { feel } from '../../feel';
import { look, type } from '../../theme';
import { leaveFor } from '../account';
import { masked } from '../pages';
import { finishing, server } from '../session';
import { Alert, Button } from '../ui';
import { ServerError } from '../wire';
import { W } from '../words';

/**
 * After a digital ID opened cold, when the server asks for it: the person types their Social Security number, which goes
 * once to the server and is then forgotten. The server checks it with the name and date of birth the ID gave, and the
 * phone step comes next. The number lives only in this screen's state, and is cleared on send, on leaving and on failure.
 */
export default function Ssn() {
  const insets = useSafeAreaInsets();
  const [finished] = useState(finishing);
  const [typed, setTyped] = useState('');
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const field = useRef<ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (!finished?.outcome.verified || !finished.cold) router.replace('/');
    return () => setTyped('');
  }, [finished]);
  if (!finished?.outcome.verified || !finished.cold) return null;

  const submit = async () => {
    if (busy) return;
    const digits = typed.replace(/\D/g, '');
    if (digits.length !== 9) {
      setError(W.ssn.short);
      feel('nope');
      field.current?.focus();
      return;
    }
    if (!server) return setError(W.welcome.noServer);
    setBusy(true);
    setError(null);
    try {
      const answer = await server.ssn(finished.uuid, digits);
      setTyped('');
      if (answer.result === 'failed') {
        setError(answer.error);
        feel('nope');
        setBusy(false);
        return;
      }
      feel('success', 'success');
      leaveFor(answer.next);
      router.replace('/page');
    } catch (problem) {
      setTyped('');
      setError(problem instanceof ServerError ? problem.message : W.welcome.tryAgain);
      setBusy(false);
    }
  };

  const later = () => {
    setTyped('');
    router.replace('/done');
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: look().page }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, paddingTop: Math.max(insets.top, 10) + 34, paddingBottom: Math.max(insets.bottom, 14) + 14, paddingHorizontal: 28, gap: 16 }}>
        <View accessible accessibilityRole="header" aria-level={1}>
          <Txt style={[type(28, 34, 700, look().title), { textAlign: 'center' }]}>{W.ssn.title}</Txt>
        </View>
        <Txt style={[type(16, 22, 500, look().text), { textAlign: 'center' }]}>{W.ssn.line}</Txt>
        {error ? <Alert>{error}</Alert> : null}
        <View style={{ gap: 6 }}>
          <Txt nativeID="ssn-label" style={type(15, 20, 600, look().title)}>{W.ssn.label}</Txt>
          <Txt nativeID="ssn-hint" style={type(14, 19, 500, look().quiet)}>{W.ssn.hint}</Txt>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, borderRadius: 14, borderWidth: 1.5, borderColor: error ? look().title : look().line, backgroundColor: look().sheet, paddingHorizontal: 14, overflow: 'hidden' }}>
            <TextInput
              ref={field}
              testID="ssn-input"
              accessibilityLabel={W.ssn.label}
              accessibilityHint={W.ssn.hint}
              aria-labelledby="ssn-label"
              aria-describedby="ssn-hint"
              aria-invalid={!!error}
              value={typed}
              onChangeText={(text) => {
                setTyped(masked('ssn', text));
                if (error) setError(null);
              }}
              onSubmitEditing={submit}
              secureTextEntry={!shown}
              keyboardType="number-pad"
              inputMode="numeric"
              maxLength={11}
              autoComplete="off"
              textContentType="none"
              autoCorrect={false}
              spellCheck={false}
              importantForAutofill="no"
              contextMenuHidden={!shown}
              enterKeyHint="done"
              maxFontSizeMultiplier={1.6}
              style={[{ flex: 1, minWidth: 0, paddingVertical: 12 }, type(20, 26, 600, look().title), Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null]}
            />
            <Tap testID="ssn-show" accessibilityRole="switch" accessibilityLabel={W.ssn.showLabel} accessibilityState={{ checked: shown }} hitSlop={8} onPress={() => setShown((was) => !was)} style={{ minHeight: 44, flexShrink: 0, justifyContent: 'center' }}>
              <Txt numberOfLines={1} style={[type(15, 20, 600, look().title), { textDecorationLine: 'underline' }]}>{shown ? W.ssn.hide : W.ssn.show}</Txt>
            </Tap>
          </View>
        </View>
        <Txt style={type(14, 19, 500, look().text)}>{W.ssn.why}</Txt>
        <View style={{ flex: 1 }} />
        <Button label={busy ? W.ssn.sending : W.ssn.submit} onPress={submit} />
        <Tap accessibilityRole="button" accessibilityLabel={W.ssn.later} hitSlop={8} onPress={later} style={{ alignSelf: 'center', paddingVertical: 6 }}>
          <Txt style={[type(16, 22, 600, look().title), { textDecorationLine: 'underline' }]}>{W.ssn.later}</Txt>
        </Tap>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
