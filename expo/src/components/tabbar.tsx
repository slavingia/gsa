// The tab bar: a glass bar on brushed steel, with a selection that slides between tabs.
import { LinearGradient } from 'expo-linear-gradient';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { feel, SPRING } from '../feel';
import { onDenim, type } from '../theme';
import { Glass } from './glass';
import { STEEL } from './screen';
import { Texture } from './texture';
import { Icon, Txt, type IconName } from './ui';

const ICON: Record<string, IconName> = { index: 'wallet', share: 'share', activity: 'activity' };

function Item({ label, icon, focused, onPress }: { label: string; icon: IconName; focused: boolean; onPress: () => void }) {
  const bounce = useSharedValue(1);
  useEffect(() => {
    if (focused) bounce.set(withSequence(withTiming(0.84, { duration: 90 }), withSpring(1, SPRING.pop)));
  }, [bounce, focused]);
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: bounce.value }] }));
  return (
    <Pressable accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: focused }} onPress={onPress} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 }}>
      <Animated.View style={pop}>
        <Icon name={icon} color={focused ? '#FFFFFF' : 'rgba(255,255,255,0.9)'} />
      </Animated.View>
      <Txt style={[type(11, 14, focused ? 600 : 500, focused ? '#FFFFFF' : 'rgba(255,255,255,0.9)'), onDenim]}>{label}</Txt>
    </Pressable>
  );
}

export function WalletTabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const [width, setWidth] = useState(0);
  const pos = useSharedValue(state.index);
  useEffect(() => {
    pos.set(withSpring(state.index, SPRING.slide));
  }, [pos, state.index]);
  const seg = width / state.routes.length;
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: pos.value * seg }] }));
  return (
    <Texture source={STEEL} style={[styles.steel, { paddingBottom: Math.max(insets.bottom, 14) }]}>
      <LinearGradient colors={['rgba(255,255,255,0.10)', 'rgba(3,10,30,0.20)']} style={StyleSheet.absoluteFill} />
      <Glass radius={31} style={{ height: 62, padding: 4 }}>
        <View accessibilityRole="tablist" onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ flex: 1, flexDirection: 'row' }}>
          {width > 0 ? <Animated.View style={[styles.pill, { width: seg }, pill]} /> : null}
          {state.routes.map((route, i) => {
            const focused = state.index === i;
            const label = String(descriptors[route.key]?.options.title ?? route.name);
            return (
              <Item
                key={route.key}
                label={label}
                icon={ICON[route.name] ?? 'wallet'}
                focused={focused}
                onPress={() => {
                  const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                  if (focused || event.defaultPrevented) return;
                  feel('select', 'select');
                  navigateToTab(route.key);
                }}
              />
            );
          })}
        </View>
      </Glass>
    </Texture>
  );
}

const styles = StyleSheet.create({
  steel: { backgroundColor: '#424C63', paddingTop: 16, paddingHorizontal: 20, borderTopWidth: 1, borderColor: 'rgba(214,226,250,0.30)' },
  pill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 27, backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)' },
});
