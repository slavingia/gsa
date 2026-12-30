// The tab bar: a capsule of Liquid Glass that floats over the screen. What lies behind it shows through, and the
// selection flows from tab to tab like a drop. On iOS 26 the capsule is the system's own glass. Everywhere else it
// is drawn to match: a blur of what is behind, under a bright rim.
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';

import { SPRING } from '../feel';
import { useUnread } from '../notify/inbox';
import { look, NAVY } from '../look';
import { onDenim, type } from '../theme';
import { LinearGradient } from './gradient';
import { Tap } from './motion';
import { barBottom, TAB_BAR } from './tab-room';
import { Icon, Txt, type IconName } from './ui';
import { Count } from './unread';

const LIQUID = Platform.OS === 'ios' && isLiquidGlassAvailable();
const ICON: Record<string, IconName> = { index: 'home', wallet: 'wallet', benefits: 'heart', inbox: 'inbox' };
/** The space between the capsule's edge and the selection inside it. */
const INSET = 4;

type ItemProps = { label: string; icon: IconName; focused: boolean; unread: number; standing: boolean; onPress: () => void; onTouch: (down: boolean) => void };

function Item({ label, icon, focused, unread, standing, onPress, onTouch }: ItemProps) {
  const bounce = useSharedValue(1);
  // The icon answers when its tab is chosen. A bar that has just been drawn with a tab already lit says nothing.
  const was = useRef(focused);
  useEffect(() => {
    if (focused && !was.current) bounce.set(withSequence(withTiming(0.84, { duration: 90 }), withSpring(1, SPRING.pop)));
    was.current = focused;
  }, [bounce, focused]);
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: bounce.value }] }));
  const l = look();
  const ink = l.night ? (focused ? '#FFFFFF' : 'rgba(255,255,255,0.74)') : l.paper ? (focused ? NAVY : 'rgba(13,20,36,0.74)') : focused ? '#FFFFFF' : 'rgba(255,255,255,0.84)';
  return (
    <Tap
      // Over a pushed screen the bar is the way back to a tab: buttons, with the tab the person came from marked.
      {...(standing
        ? { accessibilityRole: 'button' as const, 'aria-current': focused ? ('page' as const) : undefined, sound: 'select' as const, hap: 'select' as const }
        : { accessibilityRole: 'tab' as const, nativeID: `tab-${label}`, controls: `panel-${label}`, accessibilityState: { selected: focused }, tabIndex: focused ? (0 as const) : (-1 as const), sound: focused ? null : ('select' as const), hap: focused ? null : ('select' as const) })}
      accessibilityLabel={unread ? `${label}, ${unread} unread ${unread === 1 ? 'message' : 'messages'}` : label}
      scale={1}
      onPress={onPress}
      onPressIn={() => onTouch(true)}
      onPressOut={() => onTouch(false)}
      style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 }}>
      <Animated.View style={pop}>
        <Icon name={icon} color={ink} sw={focused ? 2.1 : 1.9} />
        {unread ? <View style={styles.count}><Count n={unread} /></View> : null}
      </Animated.View>
      <Txt style={[type(11, 14, focused ? 600 : 500, ink), l.paper ? null : onDenim]}>{label}</Txt>
    </Tap>
  );
}

/** The selection: a drop of glass under the chosen tab. It stretches as it travels and swells under a finger. */
function Drop({ pos, to, lens, seg }: { pos: SharedValue<number>; to: SharedValue<number>; lens: SharedValue<number>; seg: number }) {
  const l = look();
  const flow = useAnimatedStyle(() => {
    const stretch = Math.min(0.16, Math.abs(to.value - pos.value) * 0.3);
    return { transform: [{ translateX: pos.value * seg }, { scaleX: 1 + stretch + lens.value * 0.035 }, { scaleY: 1 - stretch * 0.4 + lens.value * 0.05 }] };
  });
  const shine = useAnimatedStyle(() => ({ opacity: lens.value }));
  return (
    <Animated.View style={[styles.drop, l.night ? styles.dropNight : l.paper ? styles.dropPaper : styles.dropDenim, { width: seg }, flow]}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.lens, l.paper && !l.night ? styles.lensPaper : styles.lensDenim, shine]} />
    </Animated.View>
  );
}

// What the web can do of glass: blur and brighten what is behind.
const frost = (blur: number, saturate: number) => (Platform.OS === 'web' ? ({ backdropFilter: `blur(${blur}px) saturate(${saturate}%)` } as ViewStyle) : null);

function Capsule({ children }: { children: React.ReactNode }) {
  const l = look();
  if (LIQUID) {
    return (
      <GlassView glassEffectStyle={l.paper ? 'regular' : 'clear'} colorScheme={l.paper && !l.night ? 'light' : 'dark'} isInteractive style={styles.capsule}>
        {children}
      </GlassView>
    );
  }
  return (
    <View style={[styles.capsule, l.night ? styles.night : l.paper ? styles.paper : styles.denim, l.paper && !l.night ? frost(14, 190) : frost(18, 160)]}>
      <LinearGradient
        colors={l.night ? ['rgba(214,228,255,0.13)', 'rgba(214,228,255,0)'] : l.paper ? ['rgba(255,255,255,0.55)', 'rgba(255,255,255,0)'] : ['rgba(214,228,255,0.20)', 'rgba(214,228,255,0)']}
        locations={[0, 0.6]}
        style={[StyleSheet.absoluteFill, { borderRadius: TAB_BAR / 2 }]}
      />
      {children}
    </View>
  );
}

type Entry = { name: string; label: string };

/** The four tabs, for the bar a pushed screen draws. The navigator’s own bar reads them from its routes. */
const ROUTES: (Entry & { href: '/' | '/wallet' | '/benefits' | '/inbox' })[] = [
  { name: 'index', label: 'Home', href: '/' },
  { name: 'wallet', label: 'Wallet', href: '/wallet' },
  { name: 'benefits', label: 'Benefits', href: '/benefits' },
  { name: 'inbox', label: 'Inbox', href: '/inbox' },
];

/** The tab the person is on. A screen pushed over the tabs keeps the same one lit. */
let lit = 0;
/** How wide the row of tabs was when it was last measured. A bar drawn later has its selection from its first frame. */
let measured = 0;

function Bar({ index, entries, bottom, standing = false, choose }: { index: number; entries: Entry[]; bottom: number; standing?: boolean; choose: (i: number) => void }) {
  const unread = useUnread();
  const [width, setWidth] = useState(measured);
  // Where the drop is, where it is going, and how much a finger is pressing on the bar.
  const pos = useSharedValue(index);
  const to = useSharedValue(index);
  const lens = useSharedValue(0);
  useEffect(() => {
    to.set(index);
    pos.set(withSpring(index, SPRING.slide));
  }, [pos, to, index]);
  const seg = width / entries.length;
  return (
    <View style={[styles.float, { paddingBottom: barBottom(bottom) }]}>
      <Capsule>
        <View accessibilityRole={standing ? 'navigation' : 'tablist'} accessibilityLabel="Sections" onLayout={(e) => {
            // Under a screen that covers it the bar measures nothing. It keeps its selection for when it is seen again.
            if (e.nativeEvent.layout.width <= 0) return;
            measured = e.nativeEvent.layout.width;
            setWidth(measured);
          }}
          style={{ flex: 1, flexDirection: 'row' }}>
          {width > 0 ? <Drop pos={pos} to={to} lens={lens} seg={seg} /> : null}
          {entries.map(({ name, label }, i) => (
            <Item
              key={name}
              label={label}
              unread={name === 'inbox' ? unread : 0}
              icon={ICON[name] ?? 'wallet'}
              focused={index === i}
              standing={standing}
              onTouch={(down) => {
                // The drop goes to the finger as it lands, and back if the finger leaves without choosing.
                lens.set(withSpring(down ? 1 : 0, SPRING.toggle));
                to.set(down ? i : index);
                pos.set(withSpring(down ? i : index, SPRING.slide));
              }}
              onPress={() => choose(i)}
            />
          ))}
        </View>
      </Capsule>
    </View>
  );
}

/** The system's own tab bar on iOS says which tab is chosen, so the bar a pushed screen draws keeps it lit. */
export function markTab(name: string) {
  const i = ROUTES.findIndex((r) => r.name === name);
  if (i >= 0) lit = i;
}

export function WalletTabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  useEffect(() => {
    lit = state.index;
  }, [state.index]);
  const entries = state.routes.map((route) => ({ name: route.name, label: String(descriptors[route.key]?.options.title ?? route.name) }));
  return (
    <Bar
      index={state.index}
      entries={entries}
      bottom={insets.bottom}
      choose={(i) => {
        const route = state.routes[i];
        const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
        if (state.index === i || event.defaultPrevented) return;
        navigateToTab(route.key);
      }}
    />
  );
}

/**
 * The same bar on a screen pushed from a tab, where a phone keeps its tab bar. The tab the person came from stays
 * lit, and any tab, that one included, leaves the pushed screens for it.
 */
export function StandingTabBar() {
  const insets = useSafeAreaInsets();
  return <Bar standing index={lit} entries={ROUTES} bottom={insets.bottom} choose={(i) => router.dismissTo(ROUTES[i].href)} />;
}

const styles = StyleSheet.create({
  // The bar takes no room of its own. A tab screen leaves `tabRoom` at its bottom for it.
  float: { position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 1, paddingHorizontal: 20, pointerEvents: 'box-none' },
  capsule: { height: TAB_BAR, padding: INSET, borderRadius: TAB_BAR / 2, overflow: 'hidden' },
  // A rim that catches the light, a soft glow inside it, and a shadow thrown on what is underneath.
  paper: {
    backgroundColor: 'rgba(255,255,255,0.46)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.85)',
    boxShadow:
      '0px 0px 0px 0.5px rgba(13,20,36,0.10), 0px 2px 5px rgba(13,20,36,0.05), 0px 12px 30px rgba(13,20,36,0.13), inset 0px 1px 0px rgba(255,255,255,0.95), inset 0px -1px 1px rgba(13,20,36,0.05), inset 0px 0px 10px rgba(255,255,255,0.55)',
  },
  denim: {
    backgroundColor: 'rgba(132,160,220,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    boxShadow:
      '0px 2px 6px rgba(3,10,30,0.26), 0px 14px 30px rgba(3,10,30,0.38), inset 0px 1px 0px rgba(255,255,255,0.38), inset 0px -1px 1px rgba(3,10,30,0.30), inset 0px 0px 12px rgba(190,212,255,0.16)',
  },
  // At night the capsule is the dark of the page it floats over, with a rim that catches what light there is.
  night: {
    backgroundColor: 'rgba(28,36,78,0.52)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    boxShadow:
      '0px 2px 6px rgba(0,0,0,0.26), 0px 14px 30px rgba(0,0,0,0.36), inset 0px 1px 0px rgba(255,255,255,0.22), inset 0px -1px 1px rgba(0,0,0,0.26), inset 0px 0px 12px rgba(190,212,255,0.10)',
  },
  drop: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: TAB_BAR / 2 - INSET },
  dropNight: { backgroundColor: 'rgba(255,255,255,0.13)', boxShadow: 'inset 0px 1px 0px rgba(255,255,255,0.16), inset 0px 0px 0px 0.5px rgba(255,255,255,0.14)' },
  dropPaper: { backgroundColor: 'rgba(13,30,70,0.07)', boxShadow: 'inset 0px 0px 0px 0.5px rgba(13,30,70,0.05)' },
  dropDenim: { backgroundColor: 'rgba(255,255,255,0.18)', boxShadow: 'inset 0px 1px 0px rgba(255,255,255,0.30), inset 0px 0px 0px 0.5px rgba(255,255,255,0.22)' },
  lens: { borderRadius: TAB_BAR / 2 - INSET, borderWidth: 1 },
  lensPaper: { backgroundColor: 'rgba(255,255,255,0.55)', borderColor: 'rgba(255,255,255,0.95)', boxShadow: '0px 2px 8px rgba(13,20,36,0.14)' },
  lensDenim: { backgroundColor: 'rgba(255,255,255,0.10)', borderColor: 'rgba(255,255,255,0.55)', boxShadow: '0px 2px 10px rgba(3,10,30,0.30)' },
  // Over the icon's top right corner, growing to the right as the number does.
  count: { position: 'absolute', top: -7, left: 14 },
});
