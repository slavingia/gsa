import * as LocalAuthentication from 'expo-local-authentication';
import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';

import { askPhone, type Outcome } from '../biometric';

/**
 * Asks the phone's own check once, as soon as the app is in front, and hands back how it ended. The system draws the
 * prompt and takes it away, so nothing is left over the screen after a no. Change `again` to ask once more.
 */
export function usePhoneCheck(reason: string, done: (outcome: Outcome) => void, again?: unknown) {
  const latest = useRef(done);
  useEffect(() => {
    latest.current = done;
  });
  useEffect(() => {
    let live = true;
    let started = false;
    let ended = false;
    const check = async () => {
      // A prompt raised while the app is still coming forward is cancelled by the system, so wait until it is in front.
      if (started || AppState.currentState !== 'active') return;
      started = true;
      const outcome = await askPhone(LocalAuthentication, Platform.OS, reason);
      ended = true;
      if (live) latest.current(outcome);
    };
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check();
    });
    void check();
    return () => {
      live = false;
      listener.remove();
      // Leaving the screen takes Android's prompt down with it. An iPhone's goes when the app is no longer asking.
      if (started && !ended && Platform.OS === 'android') LocalAuthentication.cancelAuthenticate().catch(() => {});
    };
  }, [reason, again]);
}
