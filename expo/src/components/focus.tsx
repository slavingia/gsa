import { useIsFocused } from 'expo-router';
import type { ReactNode } from 'react';
import { View } from 'react-native';

type Props = { children: ReactNode; title: string; tabs?: boolean };

export function FocusRegion({ children }: Props) {
  const active = useIsFocused();
  return (
    <View style={{ flex: 1 }} accessibilityElementsHidden={!active} importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}>
      {children}
    </View>
  );
}
