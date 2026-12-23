import { requireOptionalNativeModule } from 'expo-modules-core';

import type { LiveCapture } from './handoff';

type Native = { faceLivenessSupported?: boolean; faceLiveness?(sessionId: string, region: string, accessKeyId: string, secretAccessKey: string, sessionToken: string, expiresAt: string): Promise<string> };

export type LiveEnd = 'finished' | 'cancelled' | 'camera' | 'failed';

const native = requireOptionalNativeModule<Native>('LoginDevice');

export const actedLive = false;

export const liveCheck: ((capture: LiveCapture) => Promise<LiveEnd>) | null =
  native?.faceLivenessSupported && native.faceLiveness
    ? async (capture) => {
        try {
          const end = await native.faceLiveness!(capture.sessionId, capture.region, capture.credentials.accessKeyId, capture.credentials.secretAccessKey, capture.credentials.sessionToken, capture.credentials.expiresAt);
          return end === 'finished' || end === 'cancelled' || end === 'camera' ? end : 'failed';
        } catch {
          return 'failed';
        }
      }
    : null;
