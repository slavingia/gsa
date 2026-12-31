import { useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';

import { look } from '../theme';
import { covers } from './failures';
import { Wordmark } from './marks';

let held = false;

export const holdCover = (value: boolean) => {
  held = value;
};

export function Cover() {
  const [away, setAway] = useState(false);
  useEffect(() => {
    const watching = AppState.addEventListener('change', (state) => setAway(covers(state, held)));
    return () => watching.remove();
  }, []);
  if (!away) return null;
  return (
    <View testID="cover" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, { backgroundColor: look().page, alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }]}>
      <Wordmark width={240} />
    </View>
  );
}
