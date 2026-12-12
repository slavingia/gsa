import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

export type Haptic = 'light' | 'soft' | 'medium' | 'rigid' | 'select' | 'success' | 'warning' | 'error';

const IMPACT = {
  light: Haptics.ImpactFeedbackStyle.Light,
  soft: Haptics.ImpactFeedbackStyle.Soft,
  medium: Haptics.ImpactFeedbackStyle.Medium,
  rigid: Haptics.ImpactFeedbackStyle.Rigid,
} as const;

const NOTICE = {
  success: Haptics.NotificationFeedbackType.Success,
  warning: Haptics.NotificationFeedbackType.Warning,
  error: Haptics.NotificationFeedbackType.Error,
} as const;

// In a browser only iPhones get a clean tick. The vibration motor other phones expose to web pages is too coarse for taps.
const usable = Platform.OS !== 'web' || (typeof navigator !== 'undefined' && /iP(hone|ad|od)/.test(navigator.userAgent));

export function playHaptic(kind: Haptic) {
  if (!usable) return;
  try {
    const done = kind === 'select' ? Haptics.selectionAsync() : kind in NOTICE ? Haptics.notificationAsync(NOTICE[kind as keyof typeof NOTICE]) : Haptics.impactAsync(IMPACT[kind as keyof typeof IMPACT]);
    done.catch(() => {});
  } catch {
    // Haptics are a nicety. Never let one break an interaction.
  }
}
