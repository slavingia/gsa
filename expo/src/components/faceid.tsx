import * as FaceID from 'expo-local-authentication';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

import { advanceHandoff, changeHandoff, finishHandoff, senderNow, type Handoff } from '../store';

export function FaceId({ handoff }: { handoff: Handoff }) {
  useEffect(() => {
    let live = true;
    let started = false;
    const check = async () => {
      if (started || AppState.currentState !== 'active') return;
      started = true;
      try {
        // An iPhone is asked for Face ID, which the screens name. An Android phone is asked for whichever strong
        // biometric it has set up, a fingerprint or a face unlock that counts as strong (Class 3), because most
        // have no face unlock at all and the screens there name both.
        const usable = Platform.OS === 'android'
          ? (await FaceID.getEnrolledLevelAsync()) === FaceID.SecurityLevel.BIOMETRIC_STRONG
          : (await FaceID.supportedAuthenticationTypesAsync()).includes(FaceID.AuthenticationType.FACIAL_RECOGNITION);
        if (!live) return;
        if (!usable) {
          changeHandoff(handoff, 'retry');
          return;
        }
        const result = await FaceID.authenticateAsync({
          promptMessage: senderNow() === 'accounts' ? 'Add your account to Login.gov' : 'Sign in to the IRS with Login.gov',
          disableDeviceFallback: true, fallbackLabel: '', cancelLabel: 'Cancel',
          biometricsSecurityLevel: 'strong',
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
