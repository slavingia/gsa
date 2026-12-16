import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

const given: string[] = Platform.OS === 'web' ? (typeof location === 'undefined' ? [] : new URLSearchParams(location.search).getAll('arg')) : (requireOptionalNativeModule<{ launchArguments?: string[] }>('LoginDevice')?.launchArguments ?? []);

export const launched = (name: string) => given.includes(`-${name}`);

export function launchValue(name: string) {
  const at = given.indexOf(`-${name}`);
  return at >= 0 && at + 1 < given.length ? given[at + 1] : null;
}
