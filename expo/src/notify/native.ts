import { Platform } from 'react-native';

export const NATIVE_PUSH = process.env.EXPO_PUBLIC_NOTIFY_NATIVE === '1' && Platform.OS !== 'web';

/**
 * The token Apple or Google gives this install, for the service to push to. Off unless the app is built with
 * EXPO_PUBLIC_NOTIFY_NATIVE=1 and NOTIFY_NATIVE=1. With `ask` false it only looks: the phone's question is raised
 * by Turn on alerts and nothing else. 'denied' when the person said no.
 */
export async function nativePush(ask = true): Promise<{ kind: 'apns' | 'fcm'; token: string } | 'denied' | null> {
  if (!NATIVE_PUSH) return null;
  const Notifications = await import('expo-notifications');
  // While the app is open, its own banner shows a notice; the system's would be a second one.
  Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: false, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }) });
  const now = await Notifications.getPermissionsAsync();
  if (!now.granted && !ask) return now.canAskAgain ? null : 'denied';
  const asked = now.granted ? now : await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } });
  if (!asked.granted) return asked.canAskAgain ? null : 'denied';
  const kind = Platform.OS === 'ios' ? 'apns' : 'fcm';
  // A simulator often never gets a token from Apple. A build made for one (EXPO_PUBLIC_NOTIFY_SIMULATOR=1) stops
  // waiting and names itself, and the service's simulator mode delivers with `xcrun simctl push`, which needs none.
  const wait = process.env.EXPO_PUBLIC_NOTIFY_SIMULATOR === '1' ? new Promise<null>((done) => setTimeout(() => done(null), 8000)) : null;
  const token = Notifications.getDevicePushTokenAsync().then(({ data }) => String(data));
  const got = wait ? await Promise.race([token, wait]) : await token;
  return { kind, token: got ?? 'simulator' };
}

type Delivered = { request: { content: { data?: unknown }; trigger?: unknown } };

/** The notice's id. A remote push keeps its own fields in the trigger's payload, not in `data`. */
const idOf = ({ request }: Delivered) => {
  const payload = (request.trigger as { payload?: { id?: unknown } } | null | undefined)?.payload;
  const id = (request.content.data as { id?: unknown } | undefined)?.id ?? payload?.id;
  return typeof id === 'string' && /^ntf_\w+$/.test(id) ? id : null;
};

/**
 * `open` runs for the notice a person tapped on the lock screen, including the one that started the app, and
 * `arrived` when a push comes in while the app is open. The push carries an id and nothing a person reads.
 */
export async function onNativeOpen(open: (id: string) => void, arrived: () => void) {
  if (!NATIVE_PUSH) return () => {};
  const Notifications = await import('expo-notifications');
  const tapped = (response: { notification: Delivered }) => {
    const id = idOf(response.notification);
    if (id) open(id);
  };
  const last = await Notifications.getLastNotificationResponseAsync().catch(() => null);
  if (last) {
    tapped(last);
    Notifications.clearLastNotificationResponseAsync?.().catch(() => {});
  }
  const heard = Notifications.addNotificationResponseReceivedListener(tapped);
  const came = Notifications.addNotificationReceivedListener(() => arrived());
  return () => {
    heard.remove();
    came.remove();
  };
}
