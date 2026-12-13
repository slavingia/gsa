import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { endAll, endShare, type Ended } from '../store';
import { C, type } from '../theme';
import { Rise, Tap } from './motion';
import { Status, Txt } from './ui';

function UndoNotice({ text, undo }: Ended) {
  return (
    <Rise from={10} style={{
      flexDirection: 'row', alignItems: 'center', marginHorizontal: 20, marginBottom: 10, paddingLeft: 16,
      paddingRight: 4, minHeight: 52, backgroundColor: '#0B1328', borderRadius: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)',
    }}>
      <Txt accessibilityLiveRegion="polite" style={[type(15, 20, 500, '#FFFFFF'), { flex: 1 }]}>{text}</Txt>
      <Tap accessibilityRole="button" accessibilityLabel="Undo" sound="select" hap="success" onPress={undo}
        style={{ minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' }}>
        <Txt style={type(15, 20, 700, '#9CC7FF')}>Undo</Txt>
      </Tap>
    </Rise>
  );
}

export function useEnding<T>(rows: T[]) {
  const [folding, setFolding] = useState<{ id: string; rows: T[] } | null>(null);
  const [ended, setEnded] = useState<Ended>();
  const onGone = useCallback(() => setFolding(null), []);
  const clear = useCallback(() => {
    onGone();
    setEnded(undefined);
  }, [onGone]);
  useFocusEffect(useCallback(() => clear, [clear]));
  const end = (id: string) => {
    const change = endShare(id);
    if (!change) return;
    setFolding({ id, rows });
    setEnded(change);
  };
  const all = () => {
    onGone();
    setEnded(endAll());
  };
  const undo = () => {
    ended?.undo();
    clear();
  };
  const notice = ended ? <UndoNotice text={ended.text} undo={undo} /> : null;
  return { rows: folding?.rows ?? rows, leaving: folding?.id, end, all, onGone, notice };
}

export function EndShare({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Tap accessibilityRole="button" accessibilityLabel={label} sound="end" hap="warning" onPress={onPress}
      style={{ width: 44, height: 44, marginVertical: -10, marginRight: -10, alignItems: 'center', justifyContent: 'center' }}>
      <Status color={C.red}>End</Status>
    </Tap>
  );
}
