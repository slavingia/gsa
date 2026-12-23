import { router } from 'expo-router';
import { Linking } from 'react-native';

import { finder } from './answers';
import { opens } from './finder';

export function leave() {
  const { origin } = finder();
  if (router.canDismiss()) router.dismissTo(origin);
  else router.replace(origin);
}

export const back = () => (router.canGoBack() ? router.back() : router.replace('/benefits'));

export async function visit(link: string): Promise<boolean> {
  if (!opens(link)) return false;
  try {
    await Linking.openURL(link);
    return true;
  } catch {
    return false;
  }
}
