import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { clearToast, endShare } from '../store';
import { C } from '../theme';
import { Tap } from './motion';
import { Status } from './ui';

export function useEnding<T>(rows: T[]) {
  const [folding, setFolding] = useState<{ id: string; rows: T[] } | null>(null);
  useFocusEffect(useCallback(() => () => clearToast(), []));
  const end = (id: string) => {
    if (folding) return;
    setFolding({ id, rows });
    endShare(id);
  };
  return { rows: folding?.rows ?? rows, leaving: folding?.id, end, onGone: () => setFolding(null) };
}

export function EndShare({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Tap accessibilityRole="button" accessibilityLabel={label} sound="end" hap="warning" onPress={onPress}
      style={{ width: 44, height: 44, marginVertical: -10, marginRight: -10, alignItems: 'center', justifyContent: 'center' }}>
      <Status color={C.red}>End</Status>
    </Tap>
  );
}
