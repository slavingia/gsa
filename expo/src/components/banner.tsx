import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { AmericaTile } from './america/mark';
import { Tap, useArrival } from './motion';
import { gray } from './portal/daylight';
import { Icon } from './ui';
import { timeline } from '../feel';
import { useShort } from '../frame';

/** A banner from America, drawn by the app itself while it is open. */
export function Notification({ message, onPress, dismiss, top = 8 }: { message: string; onPress: () => void; dismiss: () => void; top?: number }) {
  const short = useShort();
  const [focused, setFocused] = useState(false);
  const focus = { onFocus: () => setFocused(true), onBlur: () => setFocused(false) };
  useEffect(() => {
    if (!focused) return timeline([[10000, dismiss]]);
  }, [dismiss, focused]);
  const arrival = useArrival('rise', 0);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: -(top + 118) * (1 - arrival.value) }] }));
  return (
    <Animated.View accessibilityLiveRegion="polite" style={[{ position: 'absolute', zIndex: 30, top, left: 9, right: 9, minHeight: short ? 85 : 95, paddingHorizontal: 12, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#F4F6F9', borderWidth: 1, borderColor: '#FFFFFFDD', borderRadius: 24, boxShadow: '0 5px 24px rgba(0,15,35,0.25)' }, slide]}>
      <Tap {...focus} accessibilityRole="button" accessibilityLabel={`America now ${message}`} onPress={onPress} style={{ flex: 1, padding: 9, paddingRight: 14, marginVertical: -9, marginLeft: -9, flexDirection: 'row', gap: 11, alignItems: 'center' }}>
        <AmericaTile size={43} />
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ fontSize: 15.5, lineHeight: 19, fontWeight: '600', color: '#141517' }}>America{' '}</Text>
            <Text style={{ fontSize: 13, lineHeight: 19, color: '#5E6066' }}>now{' '}</Text>
          </View>
          <Text style={{ fontSize: 15, lineHeight: 19, color: '#17181C' }}>{message}</Text>
        </View>
      </Tap>
      <Tap {...focus} accessibilityRole="button" accessibilityLabel="Dismiss notification" onPress={dismiss} style={{ width: 44, height: 44, marginHorizontal: -7, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="close" size={19} color={gray} />
      </Tap>
    </Animated.View>
  );
}
