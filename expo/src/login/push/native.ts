import * as Notifications from 'expo-notifications';
import { AndroidImportance, AndroidNotificationVisibility, IosAuthorizationStatus } from 'expo-notifications';
import { Linking, Platform } from 'react-native';

import { P } from '../words';
import type { Device, Permission } from './registry';

export const acted = false;

function read(status: Notifications.NotificationPermissionsStatus): Permission {
  const ios = status.ios?.status;
  if (ios !== undefined) {
    if (ios === IosAuthorizationStatus.NOT_DETERMINED) return 'unasked';
    return ios === IosAuthorizationStatus.DENIED ? 'denied' : 'granted';
  }
  if (status.granted) return 'granted';
  return status.canAskAgain ? 'unasked' : 'denied';
}

let prepared: Promise<void> | null = null;

export function prepare() {
  prepared ??= (async () => {
    Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: true }) });
    if (Platform.OS !== 'android') return;
    const shared = { lockscreenVisibility: AndroidNotificationVisibility.PUBLIC, showBadge: true };
    await Notifications.setNotificationChannelAsync('security', { ...shared, name: P.channels.security[0], description: P.channels.security[1], importance: AndroidImportance.HIGH });
    await Notifications.setNotificationChannelAsync('account', { ...shared, name: P.channels.account[0], description: P.channels.account[1], importance: AndroidImportance.DEFAULT });
  })().catch(() => {});
  return prepared;
}

export async function permission(): Promise<Permission> {
  try {
    return read(await Notifications.getPermissionsAsync());
  } catch {
    return 'denied';
  }
}

export async function ask(): Promise<Permission> {
  try {
    await prepare();
    return read(await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowBadge: true, allowSound: true } }));
  } catch {
    return 'denied';
  }
}

export const answer = (_value: 'granted' | 'denied') => {};

const deviceOf = (token: Notifications.DevicePushToken): Device | null =>
  (token.type === 'ios' || token.type === 'android') && typeof token.data === 'string' && token.data ? { platform: token.type, token: token.data, environment: __DEV__ ? 'development' : 'production' } : null;

export async function device(): Promise<Device | null> {
  try {
    await prepare();
    return deviceOf(await Notifications.getDevicePushTokenAsync());
  } catch {
    return null;
  }
}

export function watchTokens(heard: (device: Device) => void) {
  const watching = Notifications.addPushTokenListener((token) => {
    const next = deviceOf(token);
    if (next) heard(next);
  });
  return () => watching.remove();
}

function payloadOf(response: Notifications.NotificationResponse): unknown {
  const request = response.notification.request;
  const trigger = request.trigger as { type?: string; payload?: unknown; remoteMessage?: { data?: unknown } | null } | null;
  if (trigger?.type === 'push') return trigger.payload ?? trigger.remoteMessage?.data ?? request.content.data;
  return request.content.data;
}

export function watchTaps(tapped: (payload: unknown) => void) {
  const seen = new Set<string>();
  const hand = (response: Notifications.NotificationResponse | null) => {
    if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const id = response.notification.request.identifier;
    if (seen.has(id)) return;
    seen.add(id);
    tapped(payloadOf(response));
  };
  Notifications.getLastNotificationResponseAsync()
    .then((last) => {
      hand(last);
      if (last) return Notifications.clearLastNotificationResponseAsync();
    })
    .catch(() => {});
  const watching = Notifications.addNotificationResponseReceivedListener(hand);
  return () => watching.remove();
}

export const watchArrivals = (_arrived: (payload: unknown) => void) => () => {};

export async function clear() {
  try {
    await Notifications.setBadgeCountAsync(0);
    await Notifications.dismissAllNotificationsAsync();
  } catch {
    return;
  }
}

export const openSettings = () => Linking.openSettings().catch(() => {});
