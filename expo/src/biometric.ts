// The phone's own check that it is you: Face ID on an iPhone, a strong fingerprint or face unlock on Android. The
// system draws it, so nothing here draws a face. This file only decides, so it runs under node in the tests: the
// screens pass in expo-local-authentication and the platform (`components/phone-check.ts`).
import type * as LocalAuthentication from 'expo-local-authentication';

type Auth = Pick<typeof LocalAuthentication, 'authenticateAsync' | 'getEnrolledLevelAsync' | 'supportedAuthenticationTypesAsync' | 'AuthenticationType' | 'SecurityLevel'>;

/**
 * How a check ended. `cancelled` is the person saying no. `interrupted` is the system taking the prompt away, a call
 * or the app leaving the screen. `unavailable` is no Face ID, or none set up, or Face ID turned off for this app.
 * `locked` is too many tries, until the phone is unlocked with its passcode.
 */
export type Outcome = 'passed' | 'cancelled' | 'interrupted' | 'unavailable' | 'locked' | 'failed';

/** What a screen hands the face check. Every caller says what happens after a no, so nothing dead-ends. */
export type FaceCheckProps = {
  /** Words under the acted check in the browser, and the prompt's reason on a phone when there is no `reason`. */
  caption?: string;
  /** What the system's prompt says the check is for. */
  reason?: string;
  onPassed: () => void;
  onCancel: (outcome: Exclude<Outcome, 'passed'>) => void;
};

export const DEFAULT_REASON = 'Confirm it’s you';

const ENDED: Partial<Record<LocalAuthentication.LocalAuthenticationError, Outcome>> = {
  user_cancel: 'cancelled',
  // There is no fallback button, but a phone that shows one anyway gets the same answer as Cancel.
  user_fallback: 'cancelled',
  system_cancel: 'interrupted',
  app_cancel: 'interrupted',
  not_enrolled: 'unavailable',
  not_available: 'unavailable',
  passcode_not_set: 'unavailable',
  lockout: 'locked',
};

/**
 * Asks the phone. An iPhone is asked for Face ID, which the screens name. An Android phone is asked for whichever
 * strong biometric it has set up, a fingerprint or a face unlock that counts as strong (Class 3), because most have
 * no face unlock at all and the screens there name both. The phone's passcode never stands in for it.
 */
export async function askPhone(auth: Auth, os: string, reason: string): Promise<Outcome> {
  try {
    const usable = os === 'android'
      ? (await auth.getEnrolledLevelAsync()) === auth.SecurityLevel.BIOMETRIC_STRONG
      : (await auth.supportedAuthenticationTypesAsync()).includes(auth.AuthenticationType.FACIAL_RECOGNITION);
    if (!usable) return 'unavailable';
    const result = await auth.authenticateAsync({
      promptMessage: reason,
      disableDeviceFallback: true,
      fallbackLabel: '',
      cancelLabel: 'Cancel',
      biometricsSecurityLevel: 'strong',
    });
    if (result.success) return 'passed';
    // An iPhone build without a Face ID line in its Info.plist answers this rather than asking.
    if ((result.error as string) === 'missing_usage_description') return 'unavailable';
    return ENDED[result.error] ?? 'failed';
  } catch {
    return 'failed';
  }
}

/** A line a screen can show after a check that did not pass, or null when the button to try again says enough. */
export function trouble(outcome: Outcome, os: string): string | null {
  const android = os === 'android';
  if (outcome === 'unavailable') return android ? 'Set up a fingerprint or face unlock in Settings to use this.' : 'Face ID is off for America or not set up. Turn it on in Settings.';
  if (outcome === 'locked') return android ? 'Too many tries. Unlock your phone, then try again.' : 'Face ID is locked after too many tries. Unlock your phone with its passcode, then try again.';
  if (outcome === 'failed') return 'That didn’t work. Try again.';
  return null;
}
