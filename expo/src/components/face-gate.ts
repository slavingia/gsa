import { useState } from 'react';
import { Platform } from 'react-native';

import { trouble, type Outcome } from '../biometric';

/**
 * Whether a screen is asking for the face check now, and how the last one ended. A no from the phone takes its prompt
 * away, so the screen offers the check again with a button of its own and, where it helps, a line saying why.
 */
export function useFaceGate(start = false) {
  const [asking, setAsking] = useState(start);
  const [ended, setEnded] = useState<Outcome | null>(null);
  return {
    asking,
    /** The last check ended without passing, so the screen shows its button to try again. */
    stopped: ended !== null,
    note: ended ? trouble(ended, Platform.OS) : null,
    ask: () => {
      setEnded(null);
      setAsking(true);
    },
    passed: () => {
      setEnded(null);
      setAsking(false);
    },
    cancel: (outcome: Exclude<Outcome, 'passed'>) => {
      setEnded(outcome);
      setAsking(false);
    },
  };
}
