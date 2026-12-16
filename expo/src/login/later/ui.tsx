import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Tap } from '../../components/motion';
import { Icon, Txt } from '../../components/ui';
import { Waiting } from '../../components/controls';
import { C, type } from '../../theme';

type PageProps = { title: string; back?: boolean | (() => void); actions?: ReactNode; children?: ReactNode };

export function Page({ title, back, actions, children }: PageProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: C.navy }}>
      <View style={{ paddingTop: Math.max(insets.top, 10), paddingHorizontal: 12, minHeight: 44 + Math.max(insets.top, 10), flexDirection: 'row', alignItems: 'center' }}>
        {back ? (
          <Tap accessibilityRole="button" accessibilityLabel="Back" onPress={typeof back === 'function' ? back : () => (router.canGoBack() ? router.back() : router.replace('/'))} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="back" size={22} color="#FFFFFF" />
          </Tap>
        ) : null}
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        <Txt accessibilityRole="header" aria-level={1} style={[type(30, 36, 700, '#FFFFFF'), { marginHorizontal: 24, marginTop: 4, marginBottom: 6 }]}>
          {title}
        </Txt>
        {children}
      </ScrollView>
      {actions ? <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: Math.max(insets.bottom, 14), gap: 10 }}>{actions}</View> : null}
    </View>
  );
}

type ButtonProps = { label: string; onPress: () => void; primary?: boolean; busy?: boolean; disabled?: boolean };

export function Button({ label, onPress, primary, busy, disabled }: ButtonProps) {
  const off = disabled || busy;
  return (
    <Tap
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      disabled={off}
      onPress={onPress}
      style={{ minHeight: 52, borderRadius: 26, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: primary ? '#FFFFFF' : 'transparent', borderWidth: primary ? 0 : 1.5, borderColor: 'rgba(255,255,255,0.55)', opacity: disabled ? 0.5 : 1 }}>
      {busy ? <Waiting color={primary ? C.ink : '#FFFFFF'} /> : <Txt style={type(17, 22, 600, primary ? C.ink : '#FFFFFF')}>{label}</Txt>}
    </Tap>
  );
}

export function Words({ children }: { children: ReactNode }) {
  return <Txt style={[type(15, 21, 400, C.ink), { paddingHorizontal: 16, paddingVertical: 12 }]}>{children}</Txt>;
}
