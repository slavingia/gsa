import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Tap } from '../components/motion';
import { Texture } from '../components/texture';
import { Txt } from '../components/ui';
import { type } from '../theme';
import { W as words } from './words';

const DENIM = require('../../assets/tex/denim.jpg');
const BLUE = '#0A6FC2';

export function Denim({ children }: { children?: ReactNode }) {
  return (
    <Texture source={DENIM} style={{ flex: 1 }}>
      <LinearGradient colors={['rgba(5,12,34,0.42)', 'rgba(5,12,34,0.58)']} style={StyleSheet.absoluteFill} />
      {children}
    </Texture>
  );
}

type ScreenProps = { title: string; line?: string; alert?: string | null; action?: ReactNode; harness?: boolean; ground?: ReactNode; art?: ReactNode; children?: ReactNode };

export function Screen({ title, line, alert, action, harness, ground, art, children }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const heading = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    if (Platform.OS === 'web' && heading.current instanceof HTMLElement) heading.current.focus({ preventScroll: true });
  }, [title]);
  return (
    <Denim>
      {ground}
      {art ? <View style={{ paddingTop: Math.max(insets.top, 10) + 12 }}>{art}</View> : null}
      <View style={{ flex: 1, paddingTop: art ? 4 : Math.max(insets.top, 10) + 34, paddingHorizontal: 28 }}>
        <View ref={heading} accessible accessibilityRole="header" aria-level={1} tabIndex={Platform.OS === 'web' ? -1 : undefined}>
          <Txt style={[type(28, 34, 700, '#FFFFFF'), { textAlign: 'center' }]}>{title}</Txt>
        </View>
        {alert ? <Alert>{alert}</Alert> : line ? <Txt accessibilityLiveRegion="polite" style={[type(16, 22, 500, '#DCE5F6'), { textAlign: 'center', marginTop: 8 }]}>{line}</Txt> : null}
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>{children}</View>
      </View>
      <View style={{ paddingHorizontal: 28, paddingBottom: Math.max(insets.bottom, 14) + 14, minHeight: (harness ? 86 : 60) + Math.max(insets.bottom, 14) + 14 }}>
        {harness ? <Txt style={[type(13, 18, 600, '#DCE5F6'), { textAlign: 'center', marginBottom: 8 }]}>{words.done.harness}</Txt> : null}
        {action}
      </View>
    </Denim>
  );
}

export function Alert({ title, children }: { title?: string; children: string }) {
  return (
    <View accessibilityRole="alert" accessibilityLiveRegion="assertive" style={{ marginTop: 10, borderRadius: 12, backgroundColor: '#FDECEA', borderLeftWidth: 4, borderColor: '#B3261E', paddingHorizontal: 14, paddingVertical: 10 }}>
      {title ? <Txt accessibilityRole="header" aria-level={2} style={type(16, 22, 700, '#7A1712')}>{title}</Txt> : null}
      <Txt style={type(15, 20, 600, '#7A1712')}>{children}</Txt>
    </View>
  );
}

type ButtonProps = { label: string; description?: { id: string; text: string }; onPress: () => void; outline?: boolean; disabled?: boolean };

export function Button({ label, description, onPress, outline, disabled }: ButtonProps) {
  return (
    <Tap accessibilityRole="button" accessibilityLabel={label} accessibilityHint={description?.text} aria-describedby={description?.id} accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress} style={{ opacity: disabled ? 0.55 : 1 }}>
      <View style={{ minHeight: 60, borderRadius: 18, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: outline ? 'transparent' : BLUE, borderWidth: outline ? 1.5 : 0, borderColor: BLUE }}>
        <Txt style={[type(20, 26, 700, '#FFFFFF'), { textAlign: 'center' }]}>{label}</Txt>
      </View>
    </Tap>
  );
}

export function Pick({ label, checked, onPress }: { label: string; checked: boolean; onPress: () => void }) {
  return (
    <Tap accessibilityRole="radio" accessibilityLabel={`Browser harness: ${label}`} accessibilityState={{ checked }} tabIndex={checked ? 0 : -1} onPress={onPress} style={{ minHeight: 28, paddingHorizontal: 6, justifyContent: 'center' }}>
      <Txt style={[type(12, 16, 700, checked ? '#FFFFFF' : 'rgba(255,255,255,0.6)'), { textDecorationLine: checked ? 'underline' : 'none' }]}>{label}</Txt>
    </Tap>
  );
}
