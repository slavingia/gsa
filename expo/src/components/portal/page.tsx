import type { ReactNode } from 'react';
import { Platform, ScrollView, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useShort } from '../../frame';
import { useSender } from '../../store';
import { type } from '../../theme';
import { AmericaTile } from '../america/mark';
import { FocusRegion } from '../focus';
import { Waiting } from '../controls';
import { Mark, PrintedMark } from '../marks';
import { Tap, useArrival } from '../motion';
import { Icon, Txt } from '../ui';

export const blue = '#005EA8';
export const ink = '#1B1B1B';
export const gray = '#454545';
export const green = '#216E46';
export const linkTarget = { marginHorizontal: -9, paddingHorizontal: 9 };

type PageProps = {
  title: string;
  header?: ReactNode;
  background?: string;
  /** The strip under the phone's clock, for a page whose own colour should run to the top. */
  bar?: string;
  children: ReactNode;
  enter?: boolean | 'notification';
  scrollLabel?: string;
  systemPrompt?: boolean;
};

export function Page({ title, header, background = '#FFFFFF', bar, children, enter = true, scrollLabel, systemPrompt }: PageProps) {
  const safe = useSafeAreaInsets();
  const statusColor = bar ?? (Platform.OS === 'web' ? '#F0F0F0' : systemPrompt ? '#56789E' : '#16273D');
  const arrival = useArrival('rise', 0);
  const style = useAnimatedStyle(() => {
    const remaining = Math.max(0, 1 - arrival.value);
    return {
      transform: [{ translateY: (enter === 'notification' ? -30 : 40) * remaining }, { scale: 1 - 0.15 * remaining }],
      borderRadius: 28 * remaining,
    };
  });
  return (
    <FocusRegion title={title}>
      <View style={{ flex: 1, backgroundColor: '#16273D' }}>
        <View style={{ alignItems: 'center', paddingTop: Math.max(8, safe.top), paddingBottom: 8, backgroundColor: statusColor }}>
          <View style={{ height: 24 }} />
        </View>
        <Animated.View style={[{ flex: 1, backgroundColor: background, overflow: 'hidden' }, enter && style]}>
          {header}
          <ScrollView
            {...(Platform.OS === 'web' ? { role: 'group' as const, tabIndex: 0 as const, accessibilityLabel: scrollLabel ?? title } : {})}
            contentContainerStyle={{ flexGrow: 1, paddingBottom: safe.bottom }}
            showsVerticalScrollIndicator={false}>
            {children}
          </ScrollView>
        </Animated.View>
      </View>
    </FocusRegion>
  );
}

export function LoginHeader({ right, partner = true }: { right?: ReactNode; partner?: boolean }) {
  const short = useShort();
  // The partner beside the wordmark is whoever sent the person here.
  const sender = useSender();
  return (
    <View style={{ minHeight: short ? 60 : 74, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderColor: '#D6D7D9' }}>
      <View accessible accessibilityRole="image" accessibilityLabel="Login.gov">
        <PrintedMark name="wordmark" width={134} height={20} />
      </View>
      {partner && sender ? <>
        <View style={{ height: 28, width: 1, backgroundColor: '#B3B6BC' }} />
        {sender === 'america' ? (
          <View accessible accessibilityRole="image" accessibilityLabel="America" style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
            <AmericaTile size={28} />
            <Txt style={type(15, 19, 800, ink)}>America</Txt>
          </View>
        ) : sender === 'accounts' ? (
          <View accessible accessibilityRole="image" accessibilityLabel="Trump Accounts" style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
            <Mark name="accounts" size={28} />
            <Txt style={type(12, 14, 700, ink)}>{'Trump\nAccounts'}</Txt>
          </View>
        ) : <View accessible accessibilityRole="image" accessibilityLabel="IRS"><PrintedMark name="irsBlue" width={64} height={24} /></View>}
      </> : null}
      <View style={{ flex: 1 }} />
      {right}
    </View>
  );
}

export function Close({ onPress }: { onPress: () => void }) {
  return (
    <Tap accessibilityRole="button" accessibilityLabel="Close" sound="back" onPress={onPress} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -8 }}>
      <Icon name="close" color={blue} size={27} />
    </Tap>
  );
}

export function Title({ children, center }: { children: string; center?: boolean }) {
  const short = useShort();
  return <Txt accessibilityRole="header" aria-level={1} style={[type(short ? 26 : 30, short ? 32 : 37, 700, ink), { letterSpacing: -0.65, textAlign: center ? 'center' : 'left' }]}>{children}</Txt>;
}

export function Body({ children, small, center }: { children: ReactNode; small?: boolean; center?: boolean }) {
  return <Txt style={[type(small ? 14 : 16, small ? 20 : 23, 400, small ? gray : ink), { textAlign: center ? 'center' : 'left' }]}>{children}</Txt>;
}

export function Action({ label, onPress, disabled, outline, danger, busy }: { label: string; onPress: () => void; disabled?: boolean; outline?: boolean; danger?: boolean; busy?: boolean }) {
  const color = danger ? '#B50909' : disabled ? '#63676B' : blue;
  const text = outline ? color : '#FFFFFF';
  // A busy button keeps its place and its colour, shows that work is under way and ignores presses.
  return (
    <Tap accessibilityRole="button" accessibilityLabel={label} accessibilityState={busy ? { busy: true } : undefined} onPress={onPress} disabled={disabled} scale={busy ? 1 : 0.986} highlight="#00000022"
      style={{ backgroundColor: outline ? '#FFFFFF' : color, borderColor: color, borderWidth: 2, minHeight: 50, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 5, flexDirection: 'row', gap: 10, justifyContent: 'center', alignItems: 'center', overflow: 'hidden' }}>
      {busy ? <Waiting color={text} /> : null}
      <Txt style={[type(17, 22, 700, text), { textAlign: 'center', flexShrink: 1 }]}>{label}</Txt>
    </Tap>
  );
}

export function Link({ label, onPress, center, color = blue }: { label: string; onPress: () => void; center?: boolean | 'notification'; color?: string }) {
  return (
    <Tap accessibilityRole="button" accessibilityLabel={label} onPress={onPress} scale={0.99}
      style={{ ...linkTarget, minHeight: 44, paddingVertical: 8, alignSelf: center ? 'center' : 'flex-start', justifyContent: 'center' }}>
      <Txt style={[type(16, 22, 500, color), { textDecorationLine: 'underline', textAlign: center ? 'center' : 'left' }]}>{label}</Txt>
    </Tap>
  );
}
