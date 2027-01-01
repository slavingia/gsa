import 'tsx/cjs';
import type { ConfigContext, ExpoConfig } from 'expo/config';

import { profileOf } from './src/flags';
import { checkRelease } from './src/release';
import { PROFILES } from './src/profiles';

type Plugin = NonNullable<ExpoConfig['plugins']>[number];

const PLACEHOLDER_ID = 'com.sahillavingia.login.proposal';

const PRIVACY = {
  NSPrivacyTracking: false,
  NSPrivacyTrackingDomains: [],
  NSPrivacyCollectedDataTypes: [
    { NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeName', NSPrivacyCollectedDataTypeLinked: true, NSPrivacyCollectedDataTypeTracking: false, NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'] },
    { NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeUserID', NSPrivacyCollectedDataTypeLinked: true, NSPrivacyCollectedDataTypeTracking: false, NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'] },
    { NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeEmailAddress', NSPrivacyCollectedDataTypeLinked: true, NSPrivacyCollectedDataTypeTracking: false, NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'] },
    { NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypePhoneNumber', NSPrivacyCollectedDataTypeLinked: true, NSPrivacyCollectedDataTypeTracking: false, NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'] },
    { NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeSensitiveInfo', NSPrivacyCollectedDataTypeLinked: true, NSPrivacyCollectedDataTypeTracking: false, NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'] },
    { NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypePhotosorVideos', NSPrivacyCollectedDataTypeLinked: true, NSPrivacyCollectedDataTypeTracking: false, NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'] },
    { NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeOtherDataTypes', NSPrivacyCollectedDataTypeLinked: true, NSPrivacyCollectedDataTypeTracking: false, NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'] },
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
  if ((process.env.LOGIN_TRIAL === '1') !== (process.env.EXPO_PUBLIC_LOGIN_TRIAL === '1')) throw new Error('Set LOGIN_TRIAL and EXPO_PUBLIC_LOGIN_TRIAL together.');
  if ((process.env.LOGIN_PUSH === '1') !== (process.env.EXPO_PUBLIC_LOGIN_PUSH === '1')) throw new Error('Set LOGIN_PUSH and EXPO_PUBLIC_LOGIN_PUSH together.');
  if ((process.env.LOGIN_FACE_LIVENESS ?? '') !== (process.env.EXPO_PUBLIC_LOGIN_FACE_LIVENESS ?? '')) throw new Error('Set LOGIN_FACE_LIVENESS and EXPO_PUBLIC_LOGIN_FACE_LIVENESS together.');
  const base = config as ExpoConfig;
  if (profile === 'concept') {
    checkRelease(process.env, PLACEHOLDER_ID);
    return base;
  }

  const { name, routes } = PROFILES.production;
  // A store build (scripts/release-ios.sh, release-android.sh) names its own identifiers and server: never the personal placeholder.
  checkRelease(process.env, PLACEHOLDER_ID);
  const pushed = process.env.LOGIN_PUSH === '1';
  const keep = new Set(['expo-font', 'expo-splash-screen', 'react-native-nfc-manager']);
  const linked = process.env.LOGIN_LINK_DOMAIN;
  const plugins: Plugin[] = (base.plugins ?? []).filter((plugin) => keep.has(String(named(plugin)))).map((plugin) => {
    if (named(plugin) === 'react-native-nfc-manager') {
      return ['react-native-nfc-manager', { nfcPermission: 'Reads the chip in your passport to prove who you are.', selectIdentifiers: ['A0000002471001'], includeNdefEntitlement: false }];
    }
    // The launch image follows the phone's appearance: America's paper and ink in light mode, its night in dark mode. The
    // pages and marks are `LIGHT` and `DARK` in src/login/appearance.ts and `#boot` in public/index.html, which must agree.
    if (named(plugin) === 'expo-splash-screen') return ['expo-splash-screen', { backgroundColor: '#FAF8F3', image: './assets/marks/america-ink.png', dark: { backgroundColor: '#0A0F26', image: './assets/marks/america-white.png' }, imageWidth: 240, resizeMode: 'contain' }];
    return plugin;
  });
  plugins.push(['expo-local-authentication', { faceIDPermission: process.env.EXPO_PUBLIC_LOGIN_HOSTED_FORMS === '1' ? 'Login with America uses Face ID before it shows your account activity, sends a form or opens what an agency wrote.' : 'Login with America uses Face ID before it shows your account activity.' }]);
  plugins.push(['expo-notifications', { enableRemoteNotifications: pushed, enableBackgroundRemoteNotifications: false, defaultChannel: 'security', color: '#002664' }]);
  return {
    ...base,
    name,
    slug: 'america',
    scheme: undefined,
    description: 'Proves who you are with the chip in your passport or the ID in your phone’s wallet. A design concept, not an official Login.gov or GSA product.',
    // America's icon is the flag, corner to corner (`scripts/make_flag.py`), as the concept's is.
    icon: './america/assets/icon.png',
    userInterfaceStyle: 'automatic',
    backgroundColor: '#FAF8F3',
    version: process.env.LOGIN_VERSION ?? '2027.1.0',
    ios: {
      ...base.ios,
      bundleIdentifier: process.env.LOGIN_BUNDLE_ID ?? PLACEHOLDER_ID,
      buildNumber: process.env.LOGIN_BUILD ?? '1',
      supportsTablet: false,
      config: { usesNonExemptEncryption: true },
      infoPlist: {
        // The label under the icon is shorter than the name: iOS squeezes 18 characters until the spaces vanish ("LoginwithAmerica" on the simulator).
        CFBundleDisplayName: 'America',
        NSIdentityUsageDescription: 'Login with America asks for the ID in your wallet to prove who you are to Login.gov.',
        NSCameraUsageDescription: 'Login with America reads the two lines on your passport’s photo page, and takes one picture of your face to compare with the passport photo. No picture is saved on this phone.',
      },
      associatedDomains: linked ? [`applinks:${linked}`, `webcredentials:${linked}`] : undefined,
      privacyManifests: PRIVACY,
    },
    android: {
      ...base.android,
      adaptiveIcon: { backgroundColor: '#FFFFFF', foregroundImage: './america/assets/android-icon-foreground.png' },
      package: process.env.LOGIN_ANDROID_PACKAGE ?? PLACEHOLDER_ID,
      versionCode: Number(process.env.LOGIN_BUILD ?? 1),
      permissions: ['android.permission.NFC', 'android.permission.CAMERA', 'android.permission.POST_NOTIFICATIONS'],
      googleServicesFile: process.env.LOGIN_GOOGLE_SERVICES || undefined,
      blockedPermissions: ['android.permission.RECORD_AUDIO', 'android.permission.READ_EXTERNAL_STORAGE', 'android.permission.WRITE_EXTERNAL_STORAGE', 'android.permission.SYSTEM_ALERT_WINDOW', 'android.permission.VIBRATE', 'android.permission.RECEIVE_BOOT_COMPLETED'],
      allowBackup: false,
      intentFilters: linked ? [{ action: 'VIEW', autoVerify: true, data: [{ scheme: 'https', host: linked, pathPrefix: '/verify/passport_chip' }, { scheme: 'https', host: linked, pathPrefix: '/verify/digital_id' }, { scheme: 'https', host: linked, path: '/add/email/confirm' }, ...(process.env.EXPO_PUBLIC_LOGIN_VERIFIER_AGENT === '1' ? [{ scheme: 'https', host: linked, pathPrefix: '/verify/agent/' }] : []), ...(process.env.EXPO_PUBLIC_LOGIN_HOSTED_FORMS === '1' ? [{ scheme: 'https', host: linked, pathPrefix: '/forms/' }] : [])], category: ['BROWSABLE', 'DEFAULT'] }] : undefined,
    },
    plugins: [['expo-router', { root: routes, asyncRoutes: false }], ...plugins, './plugins/with-login-device', './plugins/with-login-only'],
    experiments: { ...base.experiments, baseUrl: process.env.LOGIN_BASE_URL ?? '' },
    extra: { ...base.extra, profile },
  };
};
