import type { ReactNode } from 'react';
import { Platform, ScrollView, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useShort } from '../../frame';
import { daylight, look, NAVY, title as titled } from '../../look';
import { useFeature, useSender } from '../../store';
import { type } from '../../theme';
import { AmericaMark, beforeAmerica, ThenAmerica } from '../america/mark';
import { FocusRegion } from '../focus';
import { Waiting } from '../controls';
import { Mark, PrintedMark } from '../marks';
import { Tap, useArrival } from '../motion';
import { Icon, Txt } from '../ui';

// America’s own pages are paper, with one navy for what can be pressed. The IRS stand-in’s are a web page’s white
// and blue. An app says which it is before any screen loads, so these are settled by the time one is drawn.
//
// America also has a night, and its own pages follow it: a navy page, ivory words and an ivory button. A page that
// stands in for someone else’s (an agency’s app, a state’s website, an office’s desk) does not. It is theirs, so it
// keeps its daylight whatever the hour, as the IRS stand-in does. Such a page takes these same parts from
// `./daylight`, and everything else takes them from here.
const paper = look().paper;

type Palette = {
  /** What can be pressed: a link, the close mark, the words of the second button. */
  blue: string;
  ink: string;
  gray: string;
  green: string;
  /** The edge of a box on one of these pages. */
  edge: string;
  /** A box on one of these pages: a sheet on paper, a ruled box on a web page. */
  box: { backgroundColor?: string; borderWidth: number; borderColor: string; borderRadius: number };
  /** What the page is made of. */
  page: string;
  /** The main button and the words on it, the second button and its edge, and a button that cannot be pressed. */
  fill: string;
  onFill: string;
  second: string;
  secondEdge: string;
  secondInk: string;
  off: string;
  onOff: string;
  danger: string;
  dangerEdge: string;
  /** What a button shows under a finger. */
  down: string;
  /** The page is dark, so a mark printed in one colour is printed in white. */
  dark: boolean;
};

function byDay(): Palette {
  const blue = paper ? NAVY : '#005EA8';
  const edge = paper ? 'rgba(13,20,36,0.12)' : '#B6C3D0';
  return {
    blue,
    ink: paper ? '#0D1424' : '#1B1B1B',
    gray: paper ? '#5A6170' : '#454545',
    green: '#216E46',
    edge,
    box: paper ? { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: edge, borderRadius: 18 } : { borderWidth: 1, borderColor: edge, borderRadius: 7 },
    page: paper ? daylight().page : '#FFFFFF',
    fill: blue,
    onFill: '#FFFFFF',
    second: '#FFFFFF',
    secondEdge: 'rgba(0,38,100,0.26)',
    secondInk: blue,
    off: '#63676B',
    onOff: '#FFFFFF',
    danger: '#B50909',
    dangerEdge: 'rgba(181,9,9,0.4)',
    down: '#00000022',
    dark: false,
  };
}

function byNight(): Palette {
  const l = look();
  return {
    blue: l.link,
    ink: l.title,
    gray: '#A7AEC2',
    green: '#6FD39A',
    edge: l.line,
    box: { backgroundColor: l.sheet, borderWidth: 1, borderColor: l.line, borderRadius: 18 },
    page: l.page,
    fill: l.fill,
    onFill: l.onFill,
    second: l.sheet,
    secondEdge: l.line,
    secondInk: l.control,
    off: 'rgba(255,255,255,0.10)',
    onOff: l.quiet,
    danger: '#FF9A8F',
    dangerEdge: 'rgba(255,154,143,0.42)',
    down: '#FFFFFF1F',
    dark: true,
  };
}

export const linkTarget = { marginHorizontal: -9, paddingHorizontal: 9 };
/** A rule one of America’s own pages draws in a grey of its own by day. At night every rule is the night’s hairline. */
export const rule = (byDay: string) => (look().night ? look().line : byDay);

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

/** The parts of one of these pages, printed in one set of colours. */
function kit(p: Palette) {
  function Page({ title, header, background = p.page, bar, children, enter = true, scrollLabel, systemPrompt }: PageProps) {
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
  function Masthead({ right, partner = true }: { right?: ReactNode; partner?: boolean }) {
    const short = useShort();
    const sender = useSender();
    return (
      <View style={{ minHeight: short ? 56 : 68, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 14, borderBottomWidth: 1, borderColor: p.edge }}>
        <View accessible accessibilityRole="image" accessibilityLabel="America">
          <AmericaMark size={21} ink={paper ? p.ink : undefined} />
        </View>
        {partner && sender ? <>
          <View style={{ height: 28, width: 1, backgroundColor: p.edge }} />
          {sender === 'accounts' ? (
            <View accessible accessibilityRole="image" accessibilityLabel="Trump Accounts" style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
              <Mark name="accounts" size={28} />
              <Txt style={type(12, 14, 700, p.ink)}>{'Trump\nAccounts'}</Txt>
            </View>
          ) : sender === 'va' || sender === 'utah' ? (
            <View accessible accessibilityRole="image" accessibilityLabel={sender === 'va' ? 'VA' : 'Utah Workforce Services'} style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
              <Mark name={sender === 'va' ? 'va' : 'dws'} size={28} />
              <Txt style={type(12, 14, 700, p.ink)}>{sender === 'va' ? 'Veterans\nAffairs' : 'Workforce\nServices'}</Txt>
            </View>
          ) : <View accessible accessibilityRole="image" accessibilityLabel="IRS"><PrintedMark name="irsBlue" width={64} height={24} tint={p.dark ? '#FFFFFF' : undefined} /></View>}
        </> : null}
        <View style={{ flex: 1 }} />
        {right}
      </View>
    );
  }

  function Close({ onPress }: { onPress: () => void }) {
    return (
      <Tap accessibilityRole="button" accessibilityLabel="Close" sound="back" onPress={onPress} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -8 }}>
        <Icon name="close" color={p.blue} size={27} />
      </Tap>
    );
  }

  function Title({ children, center }: { children: string; center?: boolean }) {
    const short = useShort();
    const america = useFeature('americaFont');
    const face = paper ? titled(short ? 27 : 31, short ? 33 : 38, america, p.ink) : { ...type(short ? 26 : 30, short ? 32 : 37, 700, p.ink), letterSpacing: -0.65 };
    return <Txt accessibilityRole="header" aria-level={1} style={[face, { textAlign: center ? 'center' : 'left' }]}>{children}</Txt>;
  }

  function Body({ children, small, center }: { children: ReactNode; small?: boolean; center?: boolean }) {
    return <Txt style={[type(small ? 14 : 16, small ? 20 : 23, 400, small ? p.gray : p.ink), { textAlign: center ? 'center' : 'left' }]}>{children}</Txt>;
  }

  function Action({ label, onPress, disabled, outline, danger, busy }: { label: string; onPress: () => void; disabled?: boolean; outline?: boolean; danger?: boolean; busy?: boolean }) {
    // The main button is filled and the second one is not. On paper a button is a pill, and the second one is a sheet
    // with a fine edge. On a web page both are ruled boxes.
    const fill = danger ? p.danger : disabled ? p.off : p.fill;
    const text = outline ? (danger ? p.danger : disabled ? p.off : p.secondInk) : danger ? '#FFFFFF' : disabled ? p.onOff : p.onFill;
    const shape = paper
      ? { minHeight: 54, borderRadius: 27, borderWidth: outline ? 1 : 0, borderColor: danger ? p.dangerEdge : p.secondEdge, paddingHorizontal: 18 }
      : { minHeight: 50, borderRadius: 5, borderWidth: 2, borderColor: fill, paddingHorizontal: 12 };
    // A button that ends in the app's name shows the name as its mark.
    const verb = beforeAmerica(label);
    const words = <Txt aria-hidden={verb !== null} style={[type(17, 22, paper ? 600 : 700, text), { textAlign: 'center', flexShrink: 1 }]}>{verb ?? label}</Txt>;
    // A busy button keeps its place and its colour, shows that work is under way and ignores presses.
    return (
      <Tap accessibilityRole="button" accessibilityLabel={label} accessibilityState={busy ? { busy: true } : undefined} onPress={onPress} disabled={disabled} scale={busy ? 1 : 0.986} highlight={p.down}
        style={{ backgroundColor: outline ? p.second : fill, paddingVertical: 10, flexDirection: 'row', gap: 10, justifyContent: 'center', alignItems: 'center', overflow: 'hidden', ...shape }}>
        {busy ? <Waiting color={text} /> : null}
        {verb === null ? words : <ThenAmerica words={words} size={19} ink={text} />}
      </Tap>
    );
  }

  function Link({ label, onPress, center, color = p.blue }: { label: string; onPress: () => void; center?: boolean | 'notification'; color?: string }) {
    return (
      <Tap accessibilityRole="button" accessibilityLabel={label} onPress={onPress} scale={0.99}
        style={{ ...linkTarget, minHeight: 44, paddingVertical: 8, alignSelf: center ? 'center' : 'flex-start', justifyContent: 'center' }}>
        <Txt style={[type(16, 22, paper ? 600 : 500, color), { textDecorationLine: paper ? 'none' : 'underline', textAlign: center ? 'center' : 'left' }]}>{label}</Txt>
      </Tap>
    );
  }

  return { blue: p.blue, ink: p.ink, gray: p.gray, green: p.green, edge: p.edge, box: p.box, Page, Masthead, Close, Title, Body, Action, Link };
}

const day = kit(byDay());
/** The same parts in daylight, whatever the hour: for a page that stands in for someone else’s. See `./daylight`. */
export const daylit = day;
export const { blue, ink, gray, green, edge, box, Page, Masthead, Close, Title, Body, Action, Link } = look().night ? kit(byNight()) : day;
