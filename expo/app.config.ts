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
  const keep = new Set(['expo-font', 'expo-splash-screen', 'react-native-nfc-manager']);
  const linked = process.env.LOGIN_LINK_DOMAIN;
  const plugins: Plugin[] = (base.plugins ?? []).filter((plugin) => keep.has(String(named(plugin)))).map((plugin) => {
    if (named(plugin) === 'react-native-nfc-manager') {
      return ['react-native-nfc-manager', { nfcPermission: 'Reads the chip in your passport to prove who you are.', selectIdentifiers: ['A0000002471001'], includeNdefEntitlement: false }];
    }
    if (named(plugin) === 'expo-splash-screen') return ['expo-splash-screen', { backgroundColor: '#1B2A4E', image: './assets/marks/login-white.png', imageWidth: 240, resizeMode: 'contain' }];
    return plugin;
  });
  return {
    ...base,
    name,
    slug: 'login',
    scheme: undefined,
    description: 'Reads the chip in your passport to prove who you are. A design concept, not an official Login.gov or GSA product.',
    ios: { ...base.ios, infoPlist: { CFBundleDisplayName: name, NSIdentityUsageDescription: 'Login uses your ID to check that the passport you scanned is yours.' }, associatedDomains: linked ? [`applinks:${linked}`] : undefined },
    android: {
      ...base.android,
      intentFilters: linked ? [{ action: 'VIEW', autoVerify: true, data: [{ scheme: 'https', host: linked, pathPrefix: '/verify/passport_chip' }], category: ['BROWSABLE', 'DEFAULT'] }] : undefined,
    },
    plugins: [['expo-router', { root: routes, asyncRoutes: false }], ...plugins, './plugins/with-login-device'],
    experiments: { ...base.experiments, baseUrl: process.env.LOGIN_BASE_URL ?? '' },
    extra: { ...base.extra, profile },
  };
};
