import type { ReactNode } from 'react';
import { Platform, ScrollView, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useShort } from '../../frame';
import { look, NAVY, title as titled } from '../../look';
import { useFeature, useSender } from '../../store';
import { type } from '../../theme';
import { AmericaMark } from '../america/mark';
import { FocusRegion } from '../focus';
import { Waiting } from '../controls';
import { Mark, PrintedMark } from '../marks';
import { Tap, useArrival } from '../motion';
import { Icon, Txt } from '../ui';

// America’s own pages are paper, with one navy for what can be pressed. The IRS stand-in’s are a web page’s white
// and blue. An app says which it is before any screen loads, so these are settled by the time one is drawn.
const paper = look().paper;
export const blue = paper ? NAVY : '#005EA8';
export const ink = paper ? '#0D1424' : '#1B1B1B';
export const gray = paper ? '#5A6170' : '#454545';
export const green = '#216E46';
/** The edge of a box on one of these pages. */
export const edge = paper ? 'rgba(13,20,36,0.12)' : '#B6C3D0';
/** A box on one of these pages: a sheet on paper, a ruled box on a web page. */
export const box = paper
  ? ({ backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: edge, borderRadius: 18 } as const)
  : ({ borderWidth: 1, borderColor: edge, borderRadius: 7 } as const);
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

export function Page({ title, header, background = paper ? look().page : '#FFFFFF', bar, children, enter = true, scrollLabel, systemPrompt }: PageProps) {
  const safe = useSafeAreaInsets();
  const statusColor = bar ?? (paper ? background : Platform.OS === 'web' ? '#F0F0F0' : systemPrompt ? '#56789E' : '#16273D');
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
      <View style={{ flex: 1, backgroundColor: paper ? look().page : '#16273D' }}>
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

/**
 * The top of one of America’s pages for checking who someone is and signing them in: the flag and the name, and
 * beside them whoever sent the person here.
 */
export function Masthead({ right, partner = true }: { right?: ReactNode; partner?: boolean }) {
  const short = useShort();
  const sender = useSender();
  return (
    <View style={{ minHeight: short ? 56 : 68, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 14, borderBottomWidth: 1, borderColor: edge }}>
      <View accessible accessibilityRole="image" accessibilityLabel="America">
        <AmericaMark size={21} />
      </View>
      {partner && sender ? <>
        <View style={{ height: 28, width: 1, backgroundColor: edge }} />
        {sender === 'accounts' ? (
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
  const america = useFeature('americaFont');
  const face = paper ? titled(short ? 27 : 31, short ? 33 : 38, america) : { ...type(short ? 26 : 30, short ? 32 : 37, 700, ink), letterSpacing: -0.65 };
  return <Txt accessibilityRole="header" aria-level={1} style={[face, { textAlign: center ? 'center' : 'left' }]}>{children}</Txt>;
}

export function Body({ children, small, center }: { children: ReactNode; small?: boolean; center?: boolean }) {
  return <Txt style={[type(small ? 14 : 16, small ? 20 : 23, 400, small ? gray : ink), { textAlign: center ? 'center' : 'left' }]}>{children}</Txt>;
}

export function Action({ label, onPress, disabled, outline, danger, busy }: { label: string; onPress: () => void; disabled?: boolean; outline?: boolean; danger?: boolean; busy?: boolean }) {
  const color = danger ? '#B50909' : disabled ? '#63676B' : blue;
  const text = outline ? color : '#FFFFFF';
  // On paper a button is a pill, and the second one is white with a fine edge. On a web page both are ruled boxes.
  const shape = paper
    ? { minHeight: 54, borderRadius: 27, borderWidth: outline ? 1 : 0, borderColor: danger ? 'rgba(181,9,9,0.4)' : 'rgba(0,38,100,0.26)', paddingHorizontal: 18 }
    : { minHeight: 50, borderRadius: 5, borderWidth: 2, borderColor: color, paddingHorizontal: 12 };
  // A busy button keeps its place and its colour, shows that work is under way and ignores presses.
  return (
    <Tap accessibilityRole="button" accessibilityLabel={label} accessibilityState={busy ? { busy: true } : undefined} onPress={onPress} disabled={disabled} scale={busy ? 1 : 0.986} highlight="#00000022"
      style={{ backgroundColor: outline ? '#FFFFFF' : color, paddingVertical: 10, flexDirection: 'row', gap: 10, justifyContent: 'center', alignItems: 'center', overflow: 'hidden', ...shape }}>
      {busy ? <Waiting color={text} /> : null}
      <Txt style={[type(17, 22, paper ? 600 : 700, text), { textAlign: 'center', flexShrink: 1 }]}>{label}</Txt>
    </Tap>
  );
}

export function Link({ label, onPress, center, color = blue }: { label: string; onPress: () => void; center?: boolean | 'notification'; color?: string }) {
  return (
    <Tap accessibilityRole="button" accessibilityLabel={label} onPress={onPress} scale={0.99}
      style={{ ...linkTarget, minHeight: 44, paddingVertical: 8, alignSelf: center ? 'center' : 'flex-start', justifyContent: 'center' }}>
      <Txt style={[type(16, 22, paper ? 600 : 500, color), { textDecorationLine: paper ? 'none' : 'underline', textAlign: center ? 'center' : 'left' }]}>{label}</Txt>
    </Tap>
  );
}
