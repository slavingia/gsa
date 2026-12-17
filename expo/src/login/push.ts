import { Platform } from 'react-native';

import { NATIVE_PUSH } from '../notify/native';
import { localQuiet } from './local';

export const pushOn = NATIVE_PUSH;

const LOCAL = process.env.EXPO_PUBLIC_LOGIN_ALLOW_LOCAL === '1';

export async function pushToken(): Promise<{ kind: 'apns' | 'fcm'; token: string } | null> {
  if (!pushOn) return null;
  const Notifications = await import('expo-notifications');
  Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) });
  const quiet = localQuiet();
  const asked = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false, allowProvisional: quiet } });
  if (!asked.granted && !(quiet && asked.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL)) return null;
  const kind = Platform.OS === 'ios' ? 'apns' : 'fcm';
  const given = await Promise.race([Notifications.getDevicePushTokenAsync().then((token) => String(token.data), () => null), new Promise<null>((done) => setTimeout(() => done(null), 4000))]);
  return given ? { kind, token: given } : LOCAL ? { kind, token: 'simulator' } : null;
}

export async function onPushOpened(open: (id: string) => void) {
  if (!pushOn) return () => {};
  const Notifications = await import('expo-notifications');
  const read = (response: { notification: { request: { content: { data?: Record<string, unknown> }; trigger?: unknown } } } | null) => {
    const content = response?.notification.request.content.data;
    const payload = (response?.notification.request.trigger as { payload?: Record<string, unknown> } | undefined)?.payload;
    const id = content?.id ?? payload?.id;
    if (typeof id === 'string') open(id);
  };
  read(Notifications.getLastNotificationResponse());
  const heard = Notifications.addNotificationResponseReceivedListener(read);
  return () => heard.remove();
}

export async function faceCheck() {
  if (!pushOn) return true;
  const Local = await import('expo-local-authentication');
  if ((await Local.getEnrolledLevelAsync()) === Local.SecurityLevel.NONE) return true;
  const result = await Local.authenticateAsync({ promptMessage: 'Open your messages', cancelLabel: 'Not now' });
  return result.success;
}
