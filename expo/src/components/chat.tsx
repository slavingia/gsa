import { useRef, useState, type ReactNode } from 'react';
import { Linking, TextInput, View } from 'react-native';

import { C, type } from '../theme';
import { Tap } from './motion';
import { Icon, Txt } from './ui';

export function AskBox({ label, placeholder, send, onSend }: { label: string; placeholder: string; send: string; onSend: (text: string) => void }) {
  const [box, setBox] = useState(0);
  const [ready, setReady] = useState(false);
  const typed = useRef('');
  const go = () => {
    const text = typed.current.trim();
    if (!text) return;
    typed.current = '';
    setReady(false);
    setBox((n) => n + 1);
    onSend(text);
  };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFFFFF', borderRadius: 27, paddingLeft: 18, paddingRight: 6, minHeight: 54, borderWidth: 1, borderColor: 'rgba(20,33,61,0.12)' }}>
      <TextInput
        key={box}
        accessibilityLabel={label}
        placeholder={placeholder}
        placeholderTextColor="#5B6472"
        onChangeText={(v) => {
          typed.current = v;
          setReady(v.trim().length > 0);
        }}
        onSubmitEditing={go}
        returnKeyType="send"
        maxLength={1000}
        maxFontSizeMultiplier={1.3}
        style={[type(16, 22, 400), { flex: 1, paddingVertical: 12, outlineStyle: 'none' } as object]}
      />
      <Tap accessibilityRole="button" accessibilityLabel={send} accessibilityState={{ disabled: !ready }} onPress={go} sound={ready ? 'send' : null} hap={ready ? 'medium' : null} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: ready ? C.navy : '#9AA5B8', alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="up" size={20} sw={2.6} color="#FFFFFF" />
      </Tap>
    </View>
  );
}

export function Said({ text, status }: { text: string; status?: string }) {
  return (
    <View style={{ alignItems: 'flex-end', marginHorizontal: 16, marginTop: 10, gap: 3 }}>
      <View style={{ maxWidth: '84%', backgroundColor: C.blue, borderRadius: 20, borderBottomRightRadius: 6, paddingHorizontal: 14, paddingVertical: 10 }}>
        <Txt accessibilityLabel={`You said: ${text}`} style={type(16, 22, 400, '#FFFFFF')}>{text}</Txt>
      </View>
      {status ? <Txt accessibilityLiveRegion="polite" style={type(12.5, 16, 500, '#DCE6F7')}>{status}</Txt> : null}
    </View>
  );
}

export function Heard({ children }: { children: ReactNode }) {
  return (
    <View style={{ marginLeft: 16, marginRight: 40, marginTop: 10, backgroundColor: '#FFFFFF', borderRadius: 20, borderBottomLeftRadius: 6, paddingHorizontal: 16, paddingVertical: 14, gap: 8 }}>
      {children}
    </View>
  );
}

export function TextLink({ label, says, onPress }: { label: string; says?: string; onPress: () => void }) {
  return (
    <Tap accessibilityRole="link" accessibilityLabel={says ?? label} onPress={onPress} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
      <Txt style={type(15, 20, 600, C.blue)}>{label}</Txt>
    </Tap>
  );
}

export const visit = (url: string) => Linking.openURL(url);
