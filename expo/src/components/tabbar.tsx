// The tab bar: a glass bar on brushed steel, with a selection that slides between tabs.
import { LinearGradient } from 'expo-linear-gradient';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { SPRING } from '../feel';
import { useUnread } from '../notify/inbox';
import { useAsks, useRecordRequests, useWallet } from '../store';
import { onDenim, type } from '../theme';
import { Glass } from './glass';
import { Tap } from './motion';
import { STEEL } from './screen';
import { Texture } from './texture';
import { Icon, Txt, type IconName } from './ui';

const ICON: Record<string, IconName> = { index: 'wallet', records: 'folder', share: 'share', activity: 'activity', chat: 'chat' };

function Item({ label, icon, focused, waiting, count, news, onPress }: { label: string; icon: IconName; focused: boolean; waiting: boolean; count: number; news: number; onPress: () => void }) {
  const bounce = useSharedValue(1);
  useEffect(() => {
    if (focused) bounce.set(withSequence(withTiming(0.84, { duration: 90 }), withSpring(1, SPRING.pop)));
  }, [bounce, focused]);
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: bounce.value }] }));
  return (
    <Tap
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityHint={count ? `${count} open requests` : news ? `${news} new` : undefined}
      nativeID={`tab-${label}`}
      controls={`panel-${label}`}
      accessibilityState={{ selected: focused }}
      tabIndex={focused ? 0 : -1}
      sound={focused ? null : 'select'}
      hap={focused ? null : 'select'}
      onPress={onPress}
      style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 }}>
      <Animated.View style={pop}>
        <Icon name={icon} color={focused ? '#FFFFFF' : 'rgba(255,255,255,0.9)'} />
        {waiting ? <View testID={news ? 'news' : 'waiting'} style={{ position: 'absolute', top: -2, right: -7, width: 10, height: 10, borderRadius: 5, backgroundColor: '#FFC53D', borderWidth: 1.5, borderColor: '#33405C' }} /> : null}
      </Animated.View>
      <Txt style={[type(12, 15, focused ? 600 : 500, focused ? '#FFFFFF' : 'rgba(255,255,255,0.9)'), onDenim]}>{label}</Txt>
    </Tap>
  );
}

export function WalletTabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const requests = useAsks().length + useRecordRequests().length;
  const [width, setWidth] = useState(0);
  const { renewal } = useWallet();
  const due = renewal?.status === 'due';
  const unread = useUnread();
  const pos = useSharedValue(state.index);
  useEffect(() => {
    pos.set(withSpring(state.index, SPRING.slide));
  }, [pos, state.index]);
  const seg = width / state.routes.length;
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: pos.value * seg }] }));
  const bar = (
    <Texture source={STEEL} style={[styles.steel, { paddingBottom: Math.max(insets.bottom, 14) }]}>
      <LinearGradient colors={['rgba(3,10,30,0.22)', 'rgba(3,10,30,0.38)']} style={StyleSheet.absoluteFill} />
      <Glass radius={31} style={{ height: 62, padding: 4 }}>
        <View accessibilityRole="tablist" accessibilityLabel="Wallet sections" onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ flex: 1, flexDirection: 'row' }}>
          {width > 0 ? <Animated.View style={[styles.pill, { width: seg }, pill]} /> : null}
          {state.routes.map((route, i) => {
            const focused = state.index === i;
            const label = String(descriptors[route.key]?.options.title ?? route.name);
            return (
              <Item
                key={route.name}
                label={label}
                count={route.name === 'share' ? requests : 0}
                news={route.name === 'chat' ? unread : 0}
                icon={ICON[route.name] ?? 'wallet'}
                focused={focused}
                waiting={(due && route.name === 'share') || (unread > 0 && route.name === 'chat')}
                onPress={() => {
                  const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                  if (focused || event.defaultPrevented) return;
                  navigateToTab(route.key);
                }}
              />
            );
          })}
        </View>
      </Glass>
    </Texture>
  );
  return Platform.OS === 'web' ? <div style={{ order: 1 }}>{bar}</div> : bar;
}

const styles = StyleSheet.create({
  steel: { backgroundColor: '#424C63', paddingTop: 16, paddingHorizontal: 20, borderTopWidth: 1, borderColor: 'rgba(214,226,250,0.30)' },
  pill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 27, backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.72)' },
});
