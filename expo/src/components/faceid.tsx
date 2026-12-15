import * as FaceID from 'expo-local-authentication';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { advanceHandoff, changeHandoff, finishHandoff, type Handoff } from '../store';

export function FaceId({ handoff }: { handoff: Handoff }) {
  useEffect(() => {
    let live = true;
    let started = false;
    const check = async () => {
      if (started || AppState.currentState !== 'active') return;
      started = true;
      try {
        const types = await FaceID.supportedAuthenticationTypesAsync();
        if (!live) return;
        if (!types.includes(FaceID.AuthenticationType.FACIAL_RECOGNITION)) {
          changeHandoff(handoff, 'retry');
          return;
        }
        const result = await FaceID.authenticateAsync({
          promptMessage: 'Sign in to the IRS with Login.gov',
          disableDeviceFallback: true, fallbackLabel: '', cancelLabel: 'Cancel',
        });
        if (!live) return;
        if (result.success) advanceHandoff(handoff);
        else if (result.error === 'user_cancel') await finishHandoff(handoff);
        else changeHandoff(handoff, 'retry');
      } catch {
        if (live) changeHandoff(handoff, 'retry');
      }
    };
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check();
    });
    void check();
    return () => {
      live = false;
      listener.remove();
    };
  }, [handoff]);
  return null;
}
