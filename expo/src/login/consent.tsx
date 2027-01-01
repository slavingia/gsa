import { useEffect, useState } from 'react';
import { BackHandler, Linking, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Tap } from '../components/motion';
import { Txt } from '../components/ui';
import { feel } from '../feel';
import { C, look, type } from '../theme';
import { Button } from './ui';
import { W } from './words';

/** The page the website's consent links to. */
export const PRIVACY_URL = 'https://login.gov/policy/';

/**
 * Asked before an ID is looked at, with the website's own words and checkbox. The server makes no session without the
 * answer. The button is never disabled: pressed with the box empty, it says what is missing.
 */
export function Consent({ onAgree, onBack }: { onAgree: () => void; onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const [checked, setChecked] = useState(false);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => back.remove();
  }, [onBack]);

  const go = () => {
    if (checked) return onAgree();
    setMissing(true);
    feel('nope');
  };
  const edge = missing ? C.red : checked ? C.blue : look().quiet;
  return (
    <View testID="consent" style={{ flex: 1, backgroundColor: look().page }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingTop: Math.max(insets.top, 10) + 34, paddingBottom: Math.max(insets.bottom, 14) + 14, paddingHorizontal: 28, gap: 16 }}>
        <View accessible accessibilityRole="header" aria-level={1}>
          <Txt style={[type(28, 34, 700, look().title), { textAlign: 'center' }]}>{W.consent.title}</Txt>
        </View>
        <Txt style={[type(16, 22, 500, look().text), { textAlign: 'center' }]}>{W.consent.line}</Txt>
        <View style={{ gap: 8, marginTop: 8 }}>
          {missing ? <Txt nativeID="consent-error" accessibilityRole="alert" style={type(15, 20, 700, C.red)}>{W.consent.missing}</Txt> : null}
          <Tap
            testID="consent-box"
            accessibilityRole="checkbox"
            accessibilityLabel={W.consent.agree}
            accessibilityState={{ checked }}
            aria-invalid={missing}
            aria-describedby={missing ? 'consent-error' : undefined}
            onPress={() => {
              setChecked((was) => !was);
              setMissing(false);
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, borderRadius: 18, borderWidth: missing ? 2 : 1.5, borderColor: missing ? C.red : look().line, backgroundColor: look().sheet, padding: 16 }}>
              <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: edge, backgroundColor: checked ? C.blue : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                {checked ? <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: look().onFill }} /> : null}
              </View>
              <Txt style={[type(16, 22, 500, look().title), { flex: 1 }]}>{W.consent.agree}</Txt>
            </View>
          </Tap>
        </View>
        <Tap accessibilityRole="link" accessibilityLabel={W.consent.privacy} hitSlop={8} onPress={() => Linking.openURL(PRIVACY_URL)} style={{ alignSelf: 'center', minHeight: 44, justifyContent: 'center' }}>
          <Txt style={[type(16, 22, 600, look().title), { textDecorationLine: 'underline', textAlign: 'center' }]}>{W.consent.privacy}</Txt>
        </Tap>
        <View style={{ flex: 1 }} />
        <Button label={W.consent.submit} onPress={go} />
        <Tap accessibilityRole="button" accessibilityLabel={W.consent.back} hitSlop={8} onPress={onBack} style={{ alignSelf: 'center', minHeight: 44, justifyContent: 'center' }}>
          <Txt style={[type(16, 22, 600, look().title), { textDecorationLine: 'underline' }]}>{W.consent.back}</Txt>
        </Tap>
      </ScrollView>
    </View>
  );
}
