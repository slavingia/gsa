import 'tsx/cjs';
import type { ConfigContext, ExpoConfig } from 'expo/config';

import { profileOf } from './src/flags';
import { PROFILES } from './src/profiles';

type Plugin = NonNullable<ExpoConfig['plugins']>[number];

const PLACEHOLDER_ID = 'com.sahillavingia.login.proposal';

const PRIVACY = {
  NSPrivacyTracking: false,
  NSPrivacyTrackingDomains: [],
  NSPrivacyCollectedDataTypes: [
    { NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeName', NSPrivacyCollectedDataTypeLinked: true, NSPrivacyCollectedDataTypeTracking: false, NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'] },
    { NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeSensitiveInfo', NSPrivacyCollectedDataTypeLinked: true, NSPrivacyCollectedDataTypeTracking: false, NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'] },
    { NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeOtherUserContent', NSPrivacyCollectedDataTypeLinked: true, NSPrivacyCollectedDataTypeTracking: false, NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'] },
    { NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeDeviceID', NSPrivacyCollectedDataTypeLinked: true, NSPrivacyCollectedDataTypeTracking: false, NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'] },
  ],
  NSPrivacyAccessedAPITypes: [
    { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults', NSPrivacyAccessedAPITypeReasons: ['CA92.1'] },
    { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryFileTimestamp', NSPrivacyAccessedAPITypeReasons: ['C617.1', '0A2A.1', '3B52.1'] },
    { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategorySystemBootTime', NSPrivacyAccessedAPITypeReasons: ['35F9.1'] },
    { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryDiskSpace', NSPrivacyAccessedAPITypeReasons: ['E174.1', '85F4.1'] },
  ],
};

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
    version: process.env.LOGIN_VERSION ?? '1.0.0',
    ios: {
      ...base.ios,
      bundleIdentifier: process.env.LOGIN_BUNDLE_ID ?? PLACEHOLDER_ID,
      buildNumber: process.env.LOGIN_BUILD ?? '1',
      supportsTablet: false,
      config: { usesNonExemptEncryption: true },
      infoPlist: { CFBundleDisplayName: name, NSIdentityUsageDescription: 'Login uses your ID to check that the passport you scanned is yours.' },
      associatedDomains: linked ? [`applinks:${linked}`] : undefined,
      privacyManifests: PRIVACY,
    },
    android: {
      ...base.android,
      package: process.env.LOGIN_ANDROID_PACKAGE ?? PLACEHOLDER_ID,
      versionCode: Number(process.env.LOGIN_BUILD ?? 1),
      permissions: ['android.permission.NFC'],
      blockedPermissions: ['android.permission.RECORD_AUDIO', 'android.permission.CAMERA', 'android.permission.READ_EXTERNAL_STORAGE', 'android.permission.WRITE_EXTERNAL_STORAGE', 'android.permission.SYSTEM_ALERT_WINDOW', 'android.permission.VIBRATE'],
      allowBackup: false,
      intentFilters: linked ? [{ action: 'VIEW', autoVerify: true, data: [{ scheme: 'https', host: linked, pathPrefix: '/verify/passport_chip' }], category: ['BROWSABLE', 'DEFAULT'] }] : undefined,
    },
    plugins: [['expo-router', { root: routes, asyncRoutes: false }], ...plugins, './plugins/with-login-device', './plugins/with-login-only'],
    experiments: { ...base.experiments, baseUrl: process.env.LOGIN_BASE_URL ?? '' },
    extra: { ...base.extra, profile },
  };
};
