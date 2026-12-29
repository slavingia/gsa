import { router, useFocusEffect, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { takeLanding, useWallet } from '../store';

/** The first screen of an app plays its opening again when the person changes, a card is added or a replay is asked for, once it is in view. */
export function usePlaying(count: number) {
  const { opening, personaId } = useWallet();
  useEffect(() => {
    const to = takeLanding();
    if (to) router.navigate(to);
  }, [opening]);
  const want = `${personaId}-${opening}-${count}`;
  const [playing, setPlaying] = useState(useIsFocused() ? want : '');
  useFocusEffect(useCallback(() => setPlaying(want), [want]));
  return playing;
}

