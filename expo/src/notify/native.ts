import { Platform } from 'react-native';

export const NATIVE_PUSH = process.env.EXPO_PUBLIC_NOTIFY_NATIVE === '1' && Platform.OS !== 'web';

/**
 * The token Apple or Google gives this install, for the service to push to. Off unless the app is built with
 * EXPO_PUBLIC_NOTIFY_NATIVE=1 and NOTIFY_NATIVE=1. It has never run on a phone.
 */
export async function nativePush(): Promise<{ kind: 'apns' | 'fcm'; token: string } | null> {
  if (!NATIVE_PUSH) return null;
  const Notifications = await import('expo-notifications');
  Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) });
  const asked = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } });
  if (!asked.granted) return null;
  const { data } = await Notifications.getDevicePushTokenAsync();
  return { kind: Platform.OS === 'ios' ? 'apns' : 'fcm', token: String(data) };
}

/** Open the notice a person tapped on the lock screen. The push carries its id and nothing they would read. */
export async function onNativeOpen(open: (id: string) => void) {
  if (!NATIVE_PUSH) return () => {};
  const Notifications = await import('expo-notifications');
  const heard = Notifications.addNotificationResponseReceivedListener((response) => {
    const id = response.notification.request.content.data?.id;
    if (typeof id === 'string') open(id);
  });
  return () => heard.remove();
}
