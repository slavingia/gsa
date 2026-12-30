import { DEFAULT_REASON, type FaceCheckProps } from '../biometric';
import { usePhoneCheck } from './phone-check';

/**
 * The phone's own face check: Face ID on an iPhone, a strong fingerprint or face unlock on Android. The system draws
 * the prompt, so this draws nothing over the screen, and after a no the screen underneath is the one to try again
 * from. `onCancel` says how it ended. The browser build acts it instead (`face-check.web.tsx`).
 */
export function FaceCheck({ caption, reason, onPassed, onCancel }: FaceCheckProps) {
  usePhoneCheck(reason ?? caption ?? DEFAULT_REASON, (outcome) => {
    if (outcome === 'passed') onPassed();
    else onCancel(outcome);
  });
  return null;
}
