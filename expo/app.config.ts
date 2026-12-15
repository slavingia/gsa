import 'tsx/cjs';
import type { ConfigContext, ExpoConfig } from 'expo/config';

import { profileOf } from './src/flags';
import { PROFILES } from './src/profiles';

type Plugin = NonNullable<ExpoConfig['plugins']>[number];

const named = (plugin: Plugin) => (Array.isArray(plugin) ? plugin[0] : plugin);

export default ({ config }: ConfigContext): ExpoConfig => {
  const profile = profileOf(process.env.APP_PROFILE);
  if (profile !== profileOf(process.env.EXPO_PUBLIC_APP_PROFILE)) throw new Error('Set APP_PROFILE and EXPO_PUBLIC_APP_PROFILE to the same profile.');
  const base = config as ExpoConfig;
  if (profile === 'concept') return base;

  const { name, routes } = PROFILES.production;
  const keep = new Set(['expo-font', 'expo-splash-screen', 'react-native-nfc-manager', 'expo-local-authentication']);
  const plugins: Plugin[] = (base.plugins ?? []).filter((plugin) => keep.has(String(named(plugin)))).map((plugin) => {
    if (named(plugin) === 'react-native-nfc-manager') {
      return ['react-native-nfc-manager', { nfcPermission: 'Reads the chip in your passport to prove who you are.', selectIdentifiers: ['A0000002471001'], includeNdefEntitlement: false }];
    }
    if (named(plugin) === 'expo-local-authentication') return ['expo-local-authentication', { faceIDPermission: 'Use Face ID to unlock the sign-in key kept on this phone.' }];
    return plugin;
  });
  return {
    ...base,
    name,
    slug: 'login',
    scheme: undefined,
    description: 'Sign in and prove who you are with a passport. A design concept, not an official Login.gov or GSA product.',
    ios: { ...base.ios, infoPlist: { CFBundleDisplayName: name }, associatedDomains: process.env.LOGIN_PASSKEY_DOMAIN ? [`webcredentials:${process.env.LOGIN_PASSKEY_DOMAIN}`] : undefined },
    plugins: [['expo-router', { root: routes, asyncRoutes: false }], ...plugins, './plugins/with-login-device'],
    experiments: { ...base.experiments, baseUrl: process.env.LOGIN_BASE_URL ?? '' },
    extra: { ...base.extra, profile },
  };
};
